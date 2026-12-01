BEGIN;

CREATE TABLE IF NOT EXISTS public.income_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  date date NOT NULL,
  legacy_income_id uuid UNIQUE REFERENCES public.incomes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.legacy_income_migrations (
  income_id uuid PRIMARY KEY REFERENCES public.incomes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE
);
INSERT INTO public.legacy_income_migrations(income_id,user_id)
SELECT legacy_income_id,user_id FROM income_entries WHERE legacy_income_id IS NOT NULL ON CONFLICT DO NOTHING;
INSERT INTO public.income_entries(user_id,title,amount,date,legacy_income_id)
SELECT user_id,'Imported monthly income (legacy)',amount,make_date(year,month,1),id
FROM public.incomes i WHERE NOT EXISTS(SELECT 1 FROM legacy_income_migrations m WHERE m.income_id=i.id)
ON CONFLICT (legacy_income_id) DO NOTHING;
INSERT INTO public.legacy_income_migrations(income_id,user_id) SELECT id,user_id FROM incomes ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS income_entries_user_date ON public.income_entries(user_id,date DESC);

CREATE TABLE IF NOT EXISTS public.financial_requests (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  client_entry_id uuid NOT NULL,
  payload jsonb NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,kind,client_entry_id)
);
CREATE TABLE IF NOT EXISTS public.email_import_settings (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  alias text NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT false,
  verification_code text,
  verification_expires_at timestamptz,
  last_received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.email_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider_email_id text NOT NULL UNIQUE,
  message_id text,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','complete','review','failed','ignored')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  error text,
  subject text,
  received_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_import_pending ON public.email_import_jobs(state,next_attempt_at);
CREATE TABLE IF NOT EXISTS public.email_import_cursors (
  id text PRIMARY KEY,
  cursor text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  bank text NOT NULL DEFAULT 'slice',
  account_suffix text NOT NULL CHECK(account_suffix ~ '^\d{4}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,bank,account_suffix)
);
CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  rrn text NOT NULL CHECK(rrn ~ '^\d{12}$'),
  direction text NOT NULL CHECK(direction IN ('credit','debit')),
  amount numeric(14,2) NOT NULL CHECK(amount > 0),
  transaction_date date NOT NULL,
  original_date timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  counterparty text NOT NULL,
  reported_balance numeric(14,2),
  message_id text,
  status text NOT NULL DEFAULT 'posted' CHECK(status IN ('posted','conflict')),
  category text NOT NULL DEFAULT 'unreviewed' CHECK(category IN ('unreviewed','income','expense','borrow','lend','transfer','other','borrow_repayment','lend_repayment')),
  import_job_id uuid REFERENCES public.email_import_jobs(id) ON DELETE SET NULL,
  UNIQUE(account_id,rrn,direction)
);
CREATE INDEX IF NOT EXISTS bank_transactions_user_date ON public.bank_transactions(user_id,transaction_date DESC,original_date DESC);
CREATE TABLE IF NOT EXISTS public.balance_snapshots (
  bank_transaction_id uuid PRIMARY KEY REFERENCES public.bank_transactions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL,
  reported_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.transaction_links (
  bank_transaction_id uuid PRIMARY KEY REFERENCES public.bank_transactions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  record_type text NOT NULL CHECK(record_type IN ('income','expense','borrow','lend','borrow_repayment','lend_repayment')),
  record_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,record_type,record_id)
);
CREATE TABLE IF NOT EXISTS public.mobile_oauth_requests (
  state_hash text PRIMARY KEY,
  challenge text NOT NULL,
  code_hash text UNIQUE,
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- These tables are reached through the authenticated Express API, never via a client service key.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['legacy_income_migrations','income_entries','financial_requests','email_import_settings','email_import_jobs','email_import_cursors','bank_accounts','bank_transactions','balance_snapshots','transaction_links','mobile_oauth_requests'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated',t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.create_financial_entry(p_user uuid,p_kind text,p_payload jsonb,p_key uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE t text; r jsonb; prior financial_requests%ROWTYPE; v_amount numeric; v_date date; v_name text;
BEGIN
  t := CASE p_kind WHEN 'income' THEN 'income_entries' WHEN 'expense' THEN 'expenses' WHEN 'borrow' THEN 'borrows' WHEN 'lend' THEN 'lends' ELSE NULL END;
  IF t IS NULL THEN RAISE EXCEPTION 'Invalid record type' USING ERRCODE='22023'; END IF;
  IF p_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text||p_kind||p_key::text,0));
    SELECT * INTO prior FROM financial_requests WHERE user_id=p_user AND kind=p_kind AND client_entry_id=p_key;
    IF FOUND THEN
      IF prior.payload <> p_payload THEN RAISE EXCEPTION 'Entry ID already used with different data' USING ERRCODE='23505'; END IF;
      RETURN prior.response;
    END IF;
  END IF;
  v_amount := (p_payload->>'amount')::numeric;
  v_date := (p_payload->>'date')::date;
  v_name := trim(COALESCE(p_payload->>CASE WHEN p_kind IN ('borrow','lend') THEN 'personName' ELSE 'title' END,''));
  IF v_amount IS NULL OR v_amount<=0 OR v_amount<>round(v_amount,2) OR v_amount>9999999999.99 OR v_date IS NULL OR length(v_name) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Invalid entry' USING ERRCODE='22023';
  END IF;
  IF p_kind IN ('income','expense') THEN
    EXECUTE format('INSERT INTO %I(user_id,title,amount,date) VALUES($1,$2,$3,$4) RETURNING to_jsonb(%I.*)',t,t)
      INTO r USING p_user,v_name,v_amount,v_date;
  ELSE
    EXECUTE format('INSERT INTO %I(user_id,person_name,amount,date,reason) VALUES($1,$2,$3,$4,$5) RETURNING to_jsonb(%I.*)',t,t)
      INTO r USING p_user,v_name,v_amount,v_date,COALESCE(p_payload->>'reason','');
  END IF;
  IF p_key IS NOT NULL THEN
    INSERT INTO financial_requests(user_id,kind,client_entry_id,payload,response) VALUES(p_user,p_kind,p_key,p_payload,r);
  END IF;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.ingest_bank_payment(p_user uuid,p_job uuid,p_payment jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE a uuid; existing bank_transactions%ROWTYPE; result uuid; bal numeric;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM email_import_jobs WHERE id=p_job AND user_id=p_user) THEN RAISE EXCEPTION 'Import job not found'; END IF;
  IF p_payment->>'messageId' IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text||(p_payment->>'messageId'),0)); END IF;
  UPDATE email_import_jobs SET message_id=p_payment->>'messageId' WHERE id=p_job;
  IF p_payment->>'messageId' IS NOT NULL AND EXISTS (
    SELECT 1 FROM bank_transactions b JOIN bank_accounts a ON a.id=b.account_id
    WHERE b.user_id=p_user AND b.message_id=p_payment->>'messageId' AND
      (b.rrn<>p_payment->>'rrn' OR b.direction<>p_payment->>'direction' OR a.account_suffix<>p_payment->>'accountSuffix')
  ) THEN
    UPDATE email_import_jobs SET state='review',error='Message identifier reused for a different payment',locked_until=NULL,updated_at=now() WHERE id=p_job;
    RETURN NULL;
  END IF;
  INSERT INTO bank_accounts(user_id,account_suffix) VALUES(p_user,p_payment->>'accountSuffix')
    ON CONFLICT(user_id,bank,account_suffix) DO UPDATE SET bank=excluded.bank RETURNING id INTO a;
  -- Serializes import and classification, including duplicate events delivered concurrently.
  PERFORM pg_advisory_xact_lock(hashtextextended(a::text||(p_payment->>'rrn')||(p_payment->>'direction'),0));
  SELECT * INTO existing FROM bank_transactions WHERE account_id=a AND rrn=p_payment->>'rrn' AND direction=p_payment->>'direction' FOR UPDATE;
  bal := (p_payment->>'reportedBalance')::numeric;
  IF FOUND THEN
    IF existing.amount<>(p_payment->>'amount')::numeric OR existing.transaction_date<>(p_payment->>'transactionDate')::date OR
       existing.counterparty<>p_payment->>'counterparty' OR existing.original_date<>(p_payment->>'originalDate')::timestamptz OR existing.reported_balance IS DISTINCT FROM bal THEN
      UPDATE bank_transactions SET status='conflict' WHERE id=existing.id;
      UPDATE email_import_jobs SET state='review',error='Conflicting email for an existing RRN',locked_until=NULL,updated_at=now() WHERE id=p_job;
      RETURN existing.id;
    END IF;
    UPDATE email_import_jobs SET state='complete',locked_until=NULL,error=NULL,updated_at=now() WHERE id=p_job;
    RETURN existing.id;
  END IF;
  INSERT INTO bank_transactions(user_id,account_id,rrn,direction,amount,transaction_date,original_date,counterparty,reported_balance,message_id,import_job_id,received_at)
    VALUES(p_user,a,p_payment->>'rrn',p_payment->>'direction',(p_payment->>'amount')::numeric,(p_payment->>'transactionDate')::date,
      (p_payment->>'originalDate')::timestamptz,p_payment->>'counterparty',bal,p_payment->>'messageId',p_job,(SELECT received_at FROM email_import_jobs WHERE id=p_job)) RETURNING id INTO result;
  IF bal IS NOT NULL THEN
    INSERT INTO balance_snapshots(bank_transaction_id,user_id,account_id,amount,reported_at) VALUES(result,p_user,a,bal,(p_payment->>'originalDate')::timestamptz);
  END IF;
  UPDATE email_import_jobs SET state='complete',locked_until=NULL,error=NULL,updated_at=now() WHERE id=p_job;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.settle_financial_debt(p_user uuid,p_kind text,p_id uuid,p_date date)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE t text; debt jsonb; expense jsonb;
BEGIN
  t := CASE p_kind WHEN 'borrow' THEN 'borrows' WHEN 'lend' THEN 'lends' ELSE NULL END;
  IF t IS NULL THEN RAISE EXCEPTION 'Invalid debt type' USING ERRCODE='22023'; END IF;
  EXECUTE format('SELECT to_jsonb(d) FROM %I d WHERE id=$1 AND user_id=$2 FOR UPDATE',t) INTO debt USING p_id,p_user;
  IF debt IS NULL THEN RAISE EXCEPTION 'Record not found' USING ERRCODE='P0002'; END IF;
  IF (debt->>'is_paid')::boolean THEN RETURN debt; END IF;
  IF p_kind='borrow' THEN
    expense := create_financial_entry(p_user,'expense',jsonb_build_object('title','Borrow repaid: '||(debt->>'person_name'),'amount',debt->'amount','date',p_date),p_id);
  END IF;
  EXECUTE format('UPDATE %I SET is_paid=true,paid_date=$3,updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING to_jsonb(%I.*)',t,t)
    INTO debt USING p_id,p_user,p_date;
  RETURN debt;
END $$;

CREATE OR REPLACE FUNCTION public.classify_bank_payment(p_user uuid,p_id uuid,p_category text,p_record uuid DEFAULT NULL,p_label text DEFAULT NULL,p_confirm_settlement boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b bank_transactions%ROWTYPE; t text; r jsonb; linked uuid; v_kind text;
BEGIN
  SELECT * INTO b FROM bank_transactions WHERE id=p_id AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found' USING ERRCODE='P0002'; END IF;
  IF b.status<>'posted' THEN RAISE EXCEPTION 'Resolve conflicting emails before categorizing' USING ERRCODE='22023'; END IF;
  IF b.category<>'unreviewed' THEN
    IF b.category=p_category AND (p_record IS NULL OR EXISTS(SELECT 1 FROM transaction_links WHERE bank_transaction_id=p_id AND (record_id=p_record OR (p_category='borrow_repayment' AND record_id=(SELECT (response->>'id')::uuid FROM financial_requests WHERE user_id=p_user AND kind='expense' AND client_entry_id=p_record))))) THEN RETURN to_jsonb(b); END IF;
    RAISE EXCEPTION 'Payment is already categorized' USING ERRCODE='23505';
  END IF;
  IF p_category IN ('transfer','other') THEN
    UPDATE bank_transactions SET category=p_category WHERE id=p_id RETURNING * INTO b;
    RETURN to_jsonb(b);
  END IF;
  IF (b.direction='credit' AND p_category NOT IN ('income','borrow','lend_repayment')) OR
     (b.direction='debit' AND p_category NOT IN ('expense','lend','borrow_repayment')) THEN
    RAISE EXCEPTION 'Category does not match payment direction' USING ERRCODE='22023';
  END IF;
  IF p_category IN ('borrow_repayment','lend_repayment') THEN
    IF p_record IS NULL OR NOT p_confirm_settlement THEN RAISE EXCEPTION 'Select a debt and confirm repayment' USING ERRCODE='22023'; END IF;
    v_kind := split_part(p_category,'_',1);
    t := CASE v_kind WHEN 'borrow' THEN 'borrows' ELSE 'lends' END;
  ELSE
    v_kind := p_category;
    t := CASE p_category WHEN 'income' THEN 'income_entries' WHEN 'expense' THEN 'expenses' WHEN 'borrow' THEN 'borrows' WHEN 'lend' THEN 'lends' ELSE NULL END;
  END IF;
  IF t IS NULL THEN RAISE EXCEPTION 'Invalid category' USING ERRCODE='22023'; END IF;
  IF p_record IS NOT NULL THEN
    EXECUTE format('SELECT to_jsonb(d) FROM %I d WHERE id=$1 AND user_id=$2 FOR UPDATE',t) INTO r USING p_record,p_user;
    IF r IS NULL OR (r->>'amount')::numeric<>b.amount THEN RAISE EXCEPTION 'Matching record not found or amount differs' USING ERRCODE='22023'; END IF;
    linked:=p_record;
    IF p_category IN ('borrow_repayment','lend_repayment') THEN
      r:=settle_financial_debt(p_user,v_kind,p_record,b.transaction_date);
      IF v_kind='borrow' THEN
        SELECT (response->>'id')::uuid INTO linked FROM financial_requests WHERE user_id=p_user AND kind='expense' AND client_entry_id=p_record;
        -- Old paid borrows may predate idempotent settlement; match their already-created expense explicitly instead.
        IF linked IS NULL THEN RAISE EXCEPTION 'Link the existing repayment expense instead' USING ERRCODE='22023'; END IF;
      END IF;
    END IF;
  ELSE
    r := create_financial_entry(p_user,p_category,jsonb_build_object(
      CASE WHEN p_category IN ('borrow','lend') THEN 'personName' ELSE 'title' END,COALESCE(NULLIF(trim(p_label),''),b.counterparty),
      'amount',b.amount,'date',b.transaction_date,'reason',''),NULL);
    linked := (r->>'id')::uuid;
  END IF;
  INSERT INTO transaction_links(bank_transaction_id,user_id,record_type,record_id)
    VALUES(p_id,p_user,CASE WHEN p_category='borrow_repayment' THEN 'expense' ELSE p_category END,linked);
  UPDATE bank_transactions SET category=p_category WHERE id=p_id RETURNING * INTO b;
  RETURN to_jsonb(b);
END $$;

-- Unlink deleted manual entries so the original bank payment becomes reviewable again.
CREATE OR REPLACE FUNCTION public.unlink_financial_entry() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE k text; BEGIN
  IF TG_OP='UPDATE' AND NEW.amount IS NOT DISTINCT FROM OLD.amount THEN RETURN NEW; END IF;
  k:=CASE TG_TABLE_NAME WHEN 'income_entries' THEN 'income' WHEN 'expenses' THEN 'expense' WHEN 'borrows' THEN 'borrow' ELSE 'lend' END;
  UPDATE bank_transactions SET category='unreviewed' WHERE id IN
    (SELECT bank_transaction_id FROM transaction_links WHERE user_id=OLD.user_id AND record_id=OLD.id AND record_type IN (k,k||'_repayment'));
  DELETE FROM transaction_links WHERE user_id=OLD.user_id AND record_id=OLD.id AND record_type IN(k,k||'_repayment');
  IF TG_OP='UPDATE' THEN RETURN NEW; ELSE RETURN OLD; END IF;
END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['income_entries','expenses','borrows','lends'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS unlink_financial_entry ON %I',t);
    EXECUTE format('CREATE TRIGGER unlink_financial_entry BEFORE DELETE OR UPDATE OF amount ON %I FOR EACH ROW EXECUTE FUNCTION unlink_financial_entry()',t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.claim_email_import_jobs(p_limit integer DEFAULT 10)
RETURNS SETOF email_import_jobs LANGUAGE sql SET search_path=public AS $$
  WITH exhausted AS (UPDATE email_import_jobs SET state='failed',locked_until=NULL,error='Processing was interrupted; manual retry required'
    WHERE state='processing' AND locked_until<now() AND attempts>=12 RETURNING id)
  UPDATE email_import_jobs SET state='processing',attempts=attempts+1,locked_until=now()+interval '2 minutes',updated_at=now()
  WHERE id IN (SELECT id FROM email_import_jobs WHERE
    ((state IN ('pending','failed') AND next_attempt_at<=now()) OR (state='processing' AND locked_until<now())) AND attempts<12
    ORDER BY received_at FOR UPDATE SKIP LOCKED LIMIT LEAST(p_limit,20)) RETURNING *;
$$;

CREATE OR REPLACE FUNCTION public.consume_mobile_oauth_code(p_hash text,p_challenge text)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE uid uuid; BEGIN
  DELETE FROM mobile_oauth_requests WHERE code_hash=p_hash AND challenge=p_challenge AND expires_at>now() RETURNING user_id INTO uid;
  RETURN uid;
END $$;

CREATE OR REPLACE VIEW public.transaction_history WITH (security_invoker=true) AS
SELECT b.id::text AS id,b.user_id,b.counterparty AS title,b.amount,b.transaction_date AS date,b.original_date AS occurred_at,
  b.direction,b.category AS type,'email'::text AS source,
  CASE WHEN b.status='conflict' THEN 'conflict' WHEN b.category='unreviewed' THEN 'needs_review' ELSE 'reviewed' END AS review_status,
  b.id AS bank_transaction_id,l.record_type,l.record_id,b.rrn,a.account_suffix
FROM bank_transactions b JOIN bank_accounts a ON a.id=b.account_id LEFT JOIN transaction_links l ON l.bank_transaction_id=b.id
UNION ALL
SELECT 'income:'||e.id,e.user_id,e.title,e.amount,e.date::date,e.date::timestamptz,'credit','income',
  CASE WHEN e.legacy_income_id IS NOT NULL THEN 'legacy' ELSE 'manual' END,'reviewed',NULL::uuid,'income',e.id,NULL::text,NULL::text
FROM income_entries e WHERE NOT EXISTS(SELECT 1 FROM transaction_links l WHERE l.user_id=e.user_id AND l.record_type='income' AND l.record_id=e.id)
UNION ALL
SELECT 'expense:'||e.id,e.user_id,e.title,e.amount,e.date::date,e.date::timestamptz,'debit','expense','manual','reviewed',NULL::uuid,'expense',e.id,NULL::text,NULL::text
FROM expenses e WHERE NOT EXISTS(SELECT 1 FROM transaction_links l WHERE l.user_id=e.user_id AND l.record_type='expense' AND l.record_id=e.id)
UNION ALL
SELECT 'borrow:'||e.id,e.user_id,e.person_name,e.amount,e.date::date,e.date::timestamptz,'credit','borrow','manual','reviewed',NULL::uuid,'borrow',e.id,NULL::text,NULL::text
FROM borrows e WHERE NOT EXISTS(SELECT 1 FROM transaction_links l WHERE l.user_id=e.user_id AND l.record_type='borrow' AND l.record_id=e.id)
UNION ALL
SELECT 'lend:'||e.id,e.user_id,e.person_name,e.amount,e.date::date,e.date::timestamptz,'debit','lend','manual','reviewed',NULL::uuid,'lend',e.id,NULL::text,NULL::text
FROM lends e WHERE NOT EXISTS(SELECT 1 FROM transaction_links l WHERE l.user_id=e.user_id AND l.record_type='lend' AND l.record_id=e.id);
REVOKE ALL ON public.transaction_history FROM anon,authenticated;
GRANT SELECT ON public.transaction_history TO service_role;

REVOKE ALL ON FUNCTION public.create_financial_entry(uuid,text,jsonb,uuid),public.ingest_bank_payment(uuid,uuid,jsonb),public.settle_financial_debt(uuid,text,uuid,date),public.classify_bank_payment(uuid,uuid,text,uuid,text,boolean),public.claim_email_import_jobs(integer),public.consume_mobile_oauth_code(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_financial_entry(uuid,text,jsonb,uuid),public.ingest_bank_payment(uuid,uuid,jsonb),public.settle_financial_debt(uuid,text,uuid,date),public.classify_bank_payment(uuid,uuid,text,uuid,text,boolean),public.claim_email_import_jobs(integer),public.consume_mobile_oauth_code(text,text) TO service_role;

COMMIT;
