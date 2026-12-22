import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getSessionUser } from '@/lib/api/server-auth';

export const dynamic = 'force-dynamic';
const amount = 10000;
const purpose = 'taxmate_sandbox_check';
const json = (data: object, status = 200) => NextResponse.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});

async function sandbox(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return json({ error: 'Sign in required' }, 401);
  if (!user.isAdmin) return json({ error: 'Admin access required' }, 403);
  const key = process.env.STRIPE_TEST_SECRET_KEY?.trim();
  if (!key || !/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key)) {
    return json({ error: 'Stripe sandbox is not configured' }, 503);
  }
  return { stripe: new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 }), userId: user.userId };
}

export async function POST(req: NextRequest) {
  const auth = await sandbox(req);
  if (auth instanceof NextResponse) return auth;
  const origin = req.nextUrl.origin;
  if (req.headers.get('origin') !== origin ||
      !['https://taxmateone.vercel.app', 'http://localhost:3000', 'http://127.0.0.1:3000'].includes(origin)) {
    return json({ error: 'Invalid checkout origin' }, 403);
  }
  const back = origin + '/admin/payments';
  try {
    const session = await auth.stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      metadata: { purpose, operator: auth.userId },
      line_items: [{ quantity: 1, price_data: {
        currency: 'inr', unit_amount: amount, product_data: { name: 'TaxMate sandbox test' },
      } }],
      success_url: back + '?stripe_test={CHECKOUT_SESSION_ID}',
      cancel_url: back,
    }, { idempotencyKey: purpose + ':' + auth.userId + ':' + Math.floor(Date.now() / 30000) });
    if (session.livemode || !session.url?.startsWith('https://checkout.stripe.com/')) throw Error();
    return json({ url: session.url });
  } catch {
    return json({ error: 'Stripe sandbox checkout is unavailable' }, 502);
  }
}

export async function GET(req: NextRequest) {
  const auth = await sandbox(req);
  if (auth instanceof NextResponse) return auth;
  const id = req.nextUrl.searchParams.get('id');
  if (!id) return json({ configured: true });
  if (!/^cs_test_[a-zA-Z0-9]{1,200}$/.test(id)) return json({ error: 'Invalid session' }, 400);
  try {
    const s = await auth.stripe.checkout.sessions.retrieve(id);
    if (s.livemode || s.metadata?.purpose !== purpose || s.metadata.operator !== auth.userId ||
        s.currency !== 'inr' || s.amount_total !== amount || s.mode !== 'payment') {
      return json({ error: 'Invalid sandbox checkout' }, 403);
    }
    return json({ paid: s.status === 'complete' && s.payment_status === 'paid' });
  } catch {
    return json({ error: 'Could not verify sandbox session' }, 502);
  }
}
