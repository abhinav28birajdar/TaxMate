import { paymentDisplayOnly } from '@/lib/backend/payment-mode';
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getServiceClient } from '@/lib/backend/supabase';
import { razorpayCredentials } from '@/lib/backend/razorpay';
import { rateLimit } from '@/lib/backend/rate-limit';
import { canAccessClientRecord, getSessionUser } from '@/lib/api/server-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await getSessionUser(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (paymentDisplayOnly()) return NextResponse.json({ error: "Online checkout is unavailable" }, { status: 403 });

    if (!rateLimit(`razorpay-order:${auth.userId}`, 10, 60_000)) {
      return NextResponse.json({ error: 'Try again in a minute' }, { status: 429 });
    }
    const credentials = razorpayCredentials();
    if (!credentials) return NextResponse.json({ error: 'Razorpay is unavailable' }, { status: 503 });

    const supabase = getServiceClient();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid checkout details' }, { status: 400 });
    const { invoiceId, amount, clientName, clientEmail, serviceName, paymentMethod } = body;
    const currency = String(body.currency || 'INR').toUpperCase();
    if (currency !== 'INR' || (body.gateway && body.gateway !== 'razorpay')) {
      return NextResponse.json({ error: 'This checkout supports INR payments through Razorpay' }, { status: 400 });
    }

    let invoiceRecord: any = null;
    let amountInPaise: number;

    if (invoiceId) {
      const { data: inv, error: invError } = await supabase
        .from('invoices')
        .select('*')
        .eq('id', invoiceId)
        .maybeSingle();

      if (invError || !inv) {
        return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      }

      const canPay =
        auth.isAdmin ||
        inv.ca_id === auth.userId ||
        (inv.client_id && (await canAccessClientRecord(auth, inv.client_id)));

      if (!canPay) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      if (!['SENT', 'VIEWED', 'OVERDUE', 'PARTIALLY_PAID'].includes(String(inv.status || '').toUpperCase())) {
        return NextResponse.json({ error: 'This invoice cannot be paid' }, { status: 409 });
      }

      invoiceRecord = inv;
      const invoiceRupees = Number(inv.total_amount || inv.amount || 0) - Number(inv.paid_amount || 0);
      if (!Number.isFinite(invoiceRupees) || invoiceRupees <= 0) {
        return NextResponse.json({ error: 'Invoice has invalid amount' }, { status: 400 });
      }
      // Authoritative amount derived from database invoice (in paise)
      amountInPaise = Math.round(invoiceRupees * 100);

      const { data: pending, error: lookupError } = await supabase.from('payments')
        .select('id, razorpay_order_id, amount')
        .eq('invoice_id', invoiceId).eq('gateway', 'RAZORPAY').in('status', ['PENDING', 'PROCESSING', 'FAILED'])
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (pending?.razorpay_order_id && /^order_[a-zA-Z0-9]+$/.test(pending.razorpay_order_id)
          && Math.round(Number(pending.amount) * 100) === amountInPaise) {
        return NextResponse.json({ id: pending.razorpay_order_id, orderId: pending.razorpay_order_id, amount: amountInPaise, currency, key: credentials.key, paymentId: pending.id });
      }
    } else {
      const parsedPaise = Math.round(Number(amount));
      if (!Number.isFinite(parsedPaise) || parsedPaise < 100) {
        return NextResponse.json(
          { error: 'Valid payment amount (minimum ₹1 / 100 paise) is required' },
          { status: 400 }
        );
      }
      amountInPaise = parsedPaise;
    }

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: credentials.authorization,
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt: `txm_${randomUUID()}`,
        notes: {
          invoiceId: invoiceId || '',
          userId: auth.userId,
          clientName: clientName || '',
          clientEmail: clientEmail || '',
        },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return NextResponse.json({ error: 'Razorpay could not create the order' }, { status: 502 });
    }
    const orderData = await response.json();
    const orderId: string = orderData.id;
    if (!/^order_[a-zA-Z0-9]+$/.test(orderId)) throw new Error('Unexpected Razorpay order response');

    const now = new Date().toISOString();
    const paymentData = {
      invoice_id: invoiceId || null,
      client_id: invoiceRecord?.client_id || auth.userId,
      ca_id: invoiceRecord?.ca_id || null,
      amount: amountInPaise / 100,
      currency,
      gateway_order_id: orderId,
      razorpay_order_id: orderId,
      payment_method: paymentMethod || null,
      notes: serviceName || invoiceRecord?.description || null,
      metadata: {
        serviceName: serviceName || invoiceRecord?.description || null,
        invoiceNumber: invoiceRecord?.invoice_number || null,
      },
      status: 'PENDING',
      created_at: now,
      updated_at: now,
    };

    const { data: paymentRecord, error: insertError } = await supabase
      .from('payments')
      .insert([paymentData])
      .select()
      .maybeSingle();

    if (insertError) {
      throw new Error(`Failed to persist payment order: ${insertError.message}`);
    }

    return NextResponse.json(
      {
        id: orderId,
        orderId,
        amount: amountInPaise,
        currency,
        key: credentials.key,
        paymentId: paymentRecord?.id,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Create order error:', error);
    return NextResponse.json(
      { error: 'Failed to initialize payment order' },
      { status: 500 }
    );
  }
}
