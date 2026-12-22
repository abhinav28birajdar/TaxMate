BEGIN;

-- Browser sessions can view their own billing records. Only the server may write them.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.subscriptions, public.payments,
  public.payment_methods FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.subscriptions, public.payments, public.payment_methods TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions, public.payments,
  public.payment_methods TO service_role;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscriptions_access ON public.subscriptions;
CREATE POLICY subscriptions_access ON public.subscriptions FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_user());
DROP POLICY IF EXISTS payment_methods_access ON public.payment_methods;
CREATE POLICY payment_methods_access ON public.payment_methods FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin_user());

COMMIT;
