BEGIN;

-- The checkout callback and webhook can arrive in either order. Lock the
-- recorded order, then settle the payment and its invoice in one transaction.
CREATE OR REPLACE FUNCTION public.settle_razorpay_payment(
  order_key text, payment_key text, captured_paise bigint,
  captured_currency text, captured_method text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  payment public.payments%ROWTYPE;
  invoice public.invoices%ROWTYPE;
  settled_at timestamptz := now();
  invoice_total numeric;
  new_paid_amount numeric;
BEGIN
  SELECT * INTO STRICT payment FROM public.payments
    WHERE razorpay_order_id = order_key AND gateway = 'RAZORPAY'
    FOR UPDATE;

  IF payment.amount * 100 <> captured_paise
     OR upper(payment.currency) IS DISTINCT FROM upper(captured_currency) THEN
    RAISE EXCEPTION 'Captured payment does not match the recorded order';
  END IF;

  IF payment.status IN ('SUCCESS', 'COMPLETED') THEN
    IF payment.razorpay_payment_id IS DISTINCT FROM payment_key THEN
      RAISE EXCEPTION 'Order has already been settled with a different payment';
    END IF;
    RETURN false;
  END IF;

  IF payment.status = 'REFUNDED' THEN
    RAISE EXCEPTION 'Refunded orders cannot be settled';
  END IF;

  UPDATE public.payments SET
    status = 'SUCCESS', gateway_payment_id = payment_key,
    gateway_transaction_id = payment_key, razorpay_payment_id = payment_key,
    payment_method = coalesce(captured_method, payment_method),
    paid_at = settled_at, updated_at = settled_at
  WHERE id = payment.id;

  IF payment.invoice_id IS NOT NULL THEN
    SELECT * INTO STRICT invoice FROM public.invoices WHERE id = payment.invoice_id FOR UPDATE;
    invoice_total := coalesce(nullif(invoice.total_amount, 0), invoice.amount);
    new_paid_amount := coalesce(invoice.paid_amount, 0) + payment.amount;

    UPDATE public.invoices SET
      paid_amount = new_paid_amount,
      balance_due = greatest(invoice_total - new_paid_amount, 0),
      status = CASE
        WHEN invoice.status IN ('CANCELLED', 'REFUNDED') THEN invoice.status
        WHEN new_paid_amount >= invoice_total THEN 'PAID'::public.invoice_status
        ELSE 'PARTIALLY_PAID'::public.invoice_status
      END,
      paid_at = CASE WHEN new_paid_amount >= invoice_total THEN coalesce(invoice.paid_at, settled_at) ELSE invoice.paid_at END,
      updated_at = settled_at
    WHERE id = invoice.id;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, message)
  SELECT DISTINCT u.id, 'PAYMENT_RECEIVED'::public.notification_type, 'Payment confirmed',
    'A Razorpay payment of ' || upper(payment.currency) || ' ' || payment.amount || ' was confirmed.'
  FROM public.users u
  WHERE u.id IN (payment.ca_id, payment.client_id)
     OR u.id = (SELECT portal_user_id FROM public.clients WHERE id = payment.client_id);

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_razorpay_payment(text, text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_razorpay_payment(text, text, bigint, text, text) TO service_role;

DROP POLICY IF EXISTS payments_access ON public.payments;
CREATE POLICY payments_access ON public.payments FOR SELECT
  USING (ca_id = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user());

-- Read access to an invoice must not permit a client to change its amount or status.
DROP POLICY IF EXISTS invoices_access ON public.invoices;
CREATE POLICY invoices_access ON public.invoices FOR SELECT
  USING (ca_id = auth.uid() OR created_by = auth.uid() OR public.is_client_owner_or_ca(client_id) OR public.is_admin_user());
DROP POLICY IF EXISTS invoices_ca_write ON public.invoices;
CREATE POLICY invoices_ca_write ON public.invoices FOR ALL
  USING (ca_id = auth.uid() OR public.is_admin_user())
  WITH CHECK (ca_id = auth.uid() OR public.is_admin_user());

COMMIT;
