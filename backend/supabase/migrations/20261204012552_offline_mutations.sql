BEGIN;
CREATE TABLE public.financial_mutations(user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, operation_id uuid NOT NULL, request jsonb NOT NULL, response jsonb NOT NULL, PRIMARY KEY(user_id,operation_id));
ALTER TABLE public.financial_mutations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financial_mutations FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.financial_mutations TO service_role;
CREATE FUNCTION public.bump_financial_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.revision := OLD.revision+1; RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['income_entries','expenses','borrows','lends'] LOOP
EXECUTE format('ALTER TABLE public.%I ADD COLUMN revision bigint NOT NULL DEFAULT 1',t);
EXECUTE format('CREATE TRIGGER financial_revision BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.bump_financial_revision()',t);
END LOOP; END $$;
CREATE FUNCTION public.mutate_financial_entry(p_user uuid,p_kind text,p_id uuid,p_operation uuid,p_revision bigint,p_method text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t text; old jsonb; result jsonb; prior financial_mutations%ROWTYPE; signature jsonb; patch jsonb;
BEGIN
 t:=CASE p_kind WHEN 'income' THEN 'income_entries' WHEN 'expense' THEN 'expenses' WHEN 'borrow' THEN 'borrows' WHEN 'lend' THEN 'lends' END;
 IF t IS NULL OR p_method NOT IN ('put','delete') OR p_operation IS NULL OR p_revision IS NULL THEN RAISE EXCEPTION 'Invalid mutation'; END IF;
 signature:=jsonb_build_object('kind',p_kind,'id',p_id,'revision',p_revision,'method',p_method,'payload',p_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text||p_operation::text,0));
 SELECT * INTO prior FROM financial_mutations WHERE user_id=p_user AND operation_id=p_operation;
 IF FOUND THEN IF prior.request<>signature THEN RAISE EXCEPTION 'Operation ID reused'; END IF; RETURN prior.response; END IF;
 EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id=$1 AND user_id=$2 FOR UPDATE',t) INTO old USING p_id,p_user;
 IF old IS NULL OR (old->>'revision')::bigint<>p_revision THEN RETURN jsonb_build_object('conflict',true,'current',old); END IF;
 IF p_method='delete' THEN
 EXECUTE format('DELETE FROM public.%I WHERE id=$1 AND user_id=$2',t) USING p_id,p_user;
 result:=jsonb_build_object('deleted',true);
 ELSE
 patch:=p_payload;
 EXECUTE format('UPDATE public.%I t SET amount=COALESCE(($3->>''amount'')::numeric,t.amount),date=COALESCE(($3->>''date'')::date,t.date),updated_at=clock_timestamp() WHERE id=$1 AND user_id=$2',t) USING p_id,p_user,patch;
 IF p_kind IN ('income','expense') THEN
 EXECUTE format('UPDATE public.%I t SET title=COALESCE($3->>''title'',t.title),category=COALESCE($3->>''category'',t.category) WHERE id=$1 AND user_id=$2 RETURNING to_jsonb(t)',t) INTO result USING p_id,p_user,patch;
 ELSE
 EXECUTE format('UPDATE public.%I t SET person_name=COALESCE($3->>''personName'',t.person_name),reason=COALESCE($3->>''reason'',t.reason),due_date=CASE WHEN $3 ? ''dueDate'' THEN ($3->>''dueDate'')::date ELSE t.due_date END WHERE id=$1 AND user_id=$2 RETURNING to_jsonb(t)',t) INTO result USING p_id,p_user,patch;
 END IF;
 END IF;
 INSERT INTO financial_mutations VALUES(p_user,p_operation,signature,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.mutate_financial_entry(uuid,text,uuid,uuid,bigint,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_financial_entry(uuid,text,uuid,uuid,bigint,text,jsonb) TO service_role;
COMMIT;
