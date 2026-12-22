import { NextRequest, NextResponse } from 'next/server';
import { canAccessClientRecord, getSessionUser } from '@/lib/api/server-auth';
import { razorpayCredentials, settleRazorpayOrder, validRazorpaySignature } from '@/lib/backend/razorpay';
import { getServiceClient } from '@/lib/backend/supabase';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const orderId = body?.razorpay_order_id || body?.razorpayOrderId || body?.orderId;
    const paymentId = body?.razorpay_payment_id || body?.razorpayPaymentId || body?.paymentId;
    const signature = body?.razorpay_signature || body?.razorpaySignature || body?.signature;
    const invoiceId = body?.invoiceId || body?.invoice_id;

    if (typeof orderId !== 'string' || !/^order_[a-zA-Z0-9]+$/.test(orderId)
      || typeof paymentId !== 'string' || !/^pay_[a-zA-Z0-9]+$/.test(paymentId)) {
      return NextResponse.json({ error: 'Invalid Razorpay verification details' }, { status: 400 });
    }

    const credentials = razorpayCredentials();
    if (!credentials) return NextResponse.json({ error: 'Razorpay is unavailable' }, { status: 503 });
    if (!validRazorpaySignature(`${orderId}|${paymentId}`, signature, credentials.secret)) {
      return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 });
    }

    const { data: order, error } = await getServiceClient().from('payments')
      .select('invoice_id, ca_id, client_id, status, razorpay_payment_id')
      .eq('razorpay_order_id', orderId).eq('gateway', 'RAZORPAY').maybeSingle();
    if (error) throw error;
    if (!order) return NextResponse.json({ error: 'Payment order not found' }, { status: 404 });
    if (!(auth.isAdmin || order.ca_id === auth.userId ||
        (order.client_id && await canAccessClientRecord(auth, order.client_id)))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (invoiceId && invoiceId !== order.invoice_id) {
      return NextResponse.json({ error: 'The payment order is linked to another invoice' }, { status: 400 });
    }
    if (['SUCCESS', 'COMPLETED'].includes(order.status) && order.razorpay_payment_id === paymentId) {
      return NextResponse.json({ success: true, paymentId, orderId });
    }

    const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
      headers: { Authorization: credentials.authorization },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return NextResponse.json({ error: 'Unable to confirm payment with Razorpay' }, { status: 502 });
    const payment = await response.json();
    if (payment.id !== paymentId || payment.order_id !== orderId || payment.status !== 'captured') {
      return NextResponse.json({ error: 'Razorpay has not confirmed capture yet. Check your invoice status shortly.' }, { status: 409 });
    }

    await settleRazorpayOrder(payment);
    return NextResponse.json({ success: true, paymentId, orderId });
  } catch (error) {
    console.error('Payment verification failed:', error);
    return NextResponse.json({ error: 'Unable to verify payment' }, { status: 500 });
  }
}
