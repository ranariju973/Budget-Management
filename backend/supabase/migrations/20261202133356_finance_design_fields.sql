BEGIN;
ALTER TABLE public.income_entries ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE public.borrows ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE public.lends ADD COLUMN IF NOT EXISTS due_date date;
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
    EXECUTE format('INSERT INTO %I(user_id,title,amount,date,category) VALUES($1,$2,$3,$4,$5) RETURNING to_jsonb(%I.*)',t,t)
      INTO r USING p_user,v_name,v_amount,v_date,nullif(p_payload->>'category','');
  ELSE
    EXECUTE format('INSERT INTO %I(user_id,person_name,amount,date,reason,due_date) VALUES($1,$2,$3,$4,$5,$6) RETURNING to_jsonb(%I.*)',t,t)
      INTO r USING p_user,v_name,v_amount,v_date,COALESCE(p_payload->>'reason',''),nullif(p_payload->>'dueDate','')::date;
  END IF;
  IF p_key IS NOT NULL THEN
    INSERT INTO financial_requests(user_id,kind,client_entry_id,payload,response) VALUES(p_user,p_kind,p_key,p_payload,r);
  END IF;
  RETURN r;
END $$;


COMMIT;
