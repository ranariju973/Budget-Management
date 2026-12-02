BEGIN;

CREATE OR REPLACE VIEW public.manual_monthly_totals
WITH (security_invoker = true) AS
SELECT user_id,
  date_trunc('month', entry_date::timestamp)::date AS month_start,
  COALESCE(sum(amount) FILTER (WHERE kind = 'income'), 0) AS income,
  COALESCE(sum(amount) FILTER (WHERE kind = 'expense'), 0) AS expense,
  COALESCE(sum(amount) FILTER (WHERE kind = 'borrow'), 0) AS borrowed,
  COALESCE(sum(amount) FILTER (WHERE kind = 'lend'), 0) AS lent,
  COALESCE(sum(amount) FILTER (WHERE kind = 'lend' AND is_paid IS NOT TRUE), 0) AS outstanding_lent
FROM (
  SELECT user_id, date::date AS entry_date, amount, 'income' AS kind, false AS is_paid FROM public.income_entries
  UNION ALL
  SELECT user_id, date::date, amount, 'expense', false FROM public.expenses
  UNION ALL
  SELECT user_id, date::date, amount, 'borrow', is_paid FROM public.borrows
  UNION ALL
  SELECT user_id, date::date, amount, 'lend', is_paid FROM public.lends
) entries
GROUP BY user_id, month_start;

REVOKE ALL ON public.manual_monthly_totals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.manual_monthly_totals TO service_role;

COMMIT;
