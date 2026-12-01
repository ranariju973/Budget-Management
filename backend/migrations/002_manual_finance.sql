BEGIN;

-- Freeze old-client monthly writes before copying totals in this transaction.
CREATE OR REPLACE FUNCTION public.reject_monthly_income_write() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Monthly income is read-only. Use individual income entries.' USING ERRCODE='55000';
END $$;
CREATE OR REPLACE TRIGGER monthly_income_read_only BEFORE INSERT OR UPDATE ON public.incomes
  FOR EACH STATEMENT EXECUTE FUNCTION public.reject_monthly_income_write();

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
CREATE TABLE IF NOT EXISTS public.mobile_oauth_requests (
  state_hash text PRIMARY KEY,
  challenge text NOT NULL,
  code_hash text UNIQUE,
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

-- These tables are reached through the authenticated Express API, never via a client service key.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['legacy_income_migrations','income_entries','financial_requests','mobile_oauth_requests'] LOOP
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

-- Earlier previews used the debt ID as the idempotency key for its repayment expense.
DO $$ BEGIN
IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
               AND table_name='expenses' AND column_name='is_borrow_repayment') THEN
ALTER TABLE public.expenses ADD COLUMN is_borrow_repayment boolean NOT NULL DEFAULT false;
UPDATE public.expenses e SET is_borrow_repayment = true
FROM public.financial_requests r JOIN public.borrows b
  ON b.id = r.client_entry_id AND b.user_id = r.user_id
WHERE r.kind = 'expense' AND b.is_paid AND e.user_id = r.user_id
  AND e.id = (r.response->>'id')::uuid AND NOT e.is_borrow_repayment;

-- Original clients created a titled expense without a foreign key. Only label a
-- repayment when the expense and the paid debt identify one another uniquely.
WITH candidates AS (
  SELECT e.id, count(*) OVER (PARTITION BY e.id) AS debt_count,
         count(*) OVER (PARTITION BY b.id) AS expense_count
  FROM public.expenses e JOIN public.borrows b
    ON b.user_id=e.user_id AND b.is_paid AND b.paid_date::date=e.date::date
   AND b.amount=e.amount AND e.title='Borrow repaid: ' || b.person_name
)
UPDATE public.expenses e SET is_borrow_repayment=true FROM candidates c
WHERE e.id=c.id AND c.debt_count=1 AND c.expense_count=1 AND NOT e.is_borrow_repayment;

END IF;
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
    expense := create_financial_entry(p_user,'expense',jsonb_build_object('title',left('Borrow repaid: '||(debt->>'person_name'),200),'amount',debt->'amount','date',p_date));
    UPDATE expenses SET is_borrow_repayment=true WHERE id=(expense->>'id')::uuid;
  END IF;
  EXECUTE format('UPDATE %I SET is_paid=true,paid_date=$3,updated_at=now() WHERE id=$1 AND user_id=$2 RETURNING to_jsonb(%I.*)',t,t)
    INTO debt USING p_id,p_user,p_date;
  RETURN debt;
END $$;

CREATE OR REPLACE FUNCTION public.consume_mobile_oauth_code(p_hash text,p_challenge text)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE uid uuid; BEGIN
  DELETE FROM mobile_oauth_requests WHERE code_hash=p_hash AND challenge=p_challenge AND expires_at>now() RETURNING user_id INTO uid;
  RETURN uid;
END $$;


-- Detach obsolete preview bookkeeping while retaining its archived data.
DROP TRIGGER IF EXISTS unlink_financial_entry ON public.income_entries;
DROP TRIGGER IF EXISTS unlink_financial_entry ON public.expenses;
DROP TRIGGER IF EXISTS unlink_financial_entry ON public.borrows;
DROP TRIGGER IF EXISTS unlink_financial_entry ON public.lends;

CREATE OR REPLACE VIEW public.manual_transaction_history WITH (security_invoker=true) AS
SELECT 'income:' || id AS id, user_id, title, amount, date::date AS date, created_at AS occurred_at,
       'credit'::text AS direction, 'income'::text AS type, 'income'::text AS record_type, id AS record_id,
       CASE WHEN legacy_income_id IS NULL THEN 'manual' ELSE 'legacy' END AS source
FROM public.income_entries
UNION ALL
SELECT 'expense:' || id, user_id, title, amount, date::date, created_at, 'debit',
       CASE WHEN is_borrow_repayment THEN 'borrow_repayment' ELSE 'expense' END, 'expense', id, 'manual'
FROM public.expenses
UNION ALL
SELECT 'borrow:' || id, user_id, person_name, amount, date::date, created_at, 'credit', 'borrow', 'borrow', id, 'manual'
FROM public.borrows
UNION ALL
SELECT 'lend:' || id, user_id, person_name, amount, date::date, created_at, 'debit', 'lend', 'lend', id, 'manual'
FROM public.lends
UNION ALL
SELECT 'lend_repayment:' || id, user_id, person_name, amount, paid_date::date,
       CASE WHEN (updated_at AT TIME ZONE 'Asia/Kolkata')::date = paid_date::date THEN updated_at
            ELSE paid_date::date::timestamp AT TIME ZONE 'Asia/Kolkata' END,
       'credit', 'lend_repayment', 'lend', id, 'manual'
FROM public.lends WHERE is_paid AND paid_date IS NOT NULL;

CREATE OR REPLACE VIEW public.manual_daily_activity WITH (security_invoker=true) AS
SELECT user_id, date, coalesce(sum(amount) FILTER (WHERE direction='credit'),0) AS credits,
       coalesce(sum(amount) FILTER (WHERE direction='debit'),0) AS debits
FROM public.manual_transaction_history GROUP BY user_id, date;

REVOKE ALL ON public.manual_transaction_history, public.manual_daily_activity FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.manual_transaction_history, public.manual_daily_activity TO service_role;
REVOKE ALL ON FUNCTION public.create_financial_entry(uuid,text,jsonb,uuid),public.settle_financial_debt(uuid,text,uuid,date),public.consume_mobile_oauth_code(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_financial_entry(uuid,text,jsonb,uuid),public.settle_financial_debt(uuid,text,uuid,date),public.consume_mobile_oauth_code(text,text) TO service_role;

COMMIT;
