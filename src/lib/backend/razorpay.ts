import { createHmac, timingSafeEqual } from 'node:crypto';
import { getServiceClient } from '@/lib/backend/supabase';

export function validRazorpaySignature(data: string, signature: unknown, secret: string) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = new Uint8Array(createHmac('sha256', secret).update(data).digest());
  return timingSafeEqual(expected, new Uint8Array(Buffer.from(signature, 'hex')));
}

export function razorpayCredentials() {
  const key = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key || !secret || /placeholder/i.test(key) || /placeholder/i.test(secret)) return null;
  return { key, secret, authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}` };
}

export async function settleRazorpayOrder(payment: {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  method?: string;
}) {
  const { error } = await getServiceClient().rpc('settle_razorpay_payment', {
    order_key: payment.order_id,
    payment_key: payment.id,
    captured_paise: payment.amount,
    captured_currency: payment.currency,
    captured_method: payment.method || null,
  });
  if (error) throw error;
}
