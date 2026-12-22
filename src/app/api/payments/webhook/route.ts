import { NextRequest, NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/backend/supabase';
import { settleRazorpayOrder, validRazorpaySignature } from '@/lib/backend/razorpay';

export const dynamic = 'force-dynamic';

const subscriptionStatuses: Record<string, string> = {
  'subscription.activated': 'ACTIVE',
  'subscription.charged': 'ACTIVE',
  'subscription.resumed': 'ACTIVE',
  'subscription.pending': 'PAST_DUE',
  'subscription.halted': 'PAST_DUE',
  'subscription.paused': 'PAST_DUE',
  'subscription.cancelled': 'CANCELLED',
  'subscription.completed': 'EXPIRED',
  'subscription.expired': 'EXPIRED',
};

export async function POST(request: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || /placeholder/i.test(secret)) {
    return NextResponse.json({ error: 'Webhook is unavailable' }, { status: 503 });
  }

  const rawBody = await request.text();
  if (!validRazorpaySignature(rawBody, request.headers.get('x-razorpay-signature'), secret)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  try {
    const { event, payload } = JSON.parse(rawBody);
    const db = getServiceClient();
    if (event === 'payment.captured' || event === 'payment.failed') {
      const payment = payload?.payment?.entity;
      if (!payment?.id || !payment?.order_id) return NextResponse.json({ success: true });
      const { data: order, error } = await db.from('payments')
        .select('id').eq('razorpay_order_id', payment.order_id).eq('gateway', 'RAZORPAY').maybeSingle();
      if (error) throw error;
      if (!order) return NextResponse.json({ success: true });

      if (event === 'payment.captured') {
        await settleRazorpayOrder(payment);
      } else {
        const { error } = await db.from('payments')
          .update({ status: 'FAILED', updated_at: new Date().toISOString() })
          .eq('id', order.id).in('status', ['PENDING', 'PROCESSING']);
        if (error) throw error;
      }
    } else if (subscriptionStatuses[event] && payload?.subscription?.entity?.id) {
      const subscription = payload.subscription.entity;
      const status = subscriptionStatuses[event];
      let update = db.from('subscriptions')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('razorpay_subscription_id', subscription.id);
      if (status !== 'CANCELLED' && status !== 'EXPIRED') {
        update = update.not('status', 'in', '(CANCELLED,EXPIRED)');
      }
      const { error } = await update;
      if (error) throw error;
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Razorpay webhook failed:', error);
    return NextResponse.json({ error: 'Unable to process webhook' }, { status: 500 });
  }
}
