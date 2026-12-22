import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/payments/verify/route';
import { canAccessClientRecord, getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

jest.mock('@/lib/api/server-auth', () => ({
  canAccessClientRecord: jest.fn(),
  getSessionUser: jest.fn(),
}));
jest.mock('@/lib/backend/supabase', () => ({ getServiceClient: jest.fn() }));

const secret = 'verification-test-secret';
const orderId = 'order_Test123';
const paymentId = 'pay_Test123';
const signature = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
const originalFetch = global.fetch;
const originalSecret = process.env.RAZORPAY_KEY_SECRET;
const originalKey = process.env.RAZORPAY_KEY_ID;

function verify(body: object) {
  return POST(new NextRequest('http://localhost/api/payments/verify', {
    method: 'POST',
    body: JSON.stringify({ orderId, paymentId, signature, ...body }),
  }));
}

describe('Razorpay checkout verification', () => {
  const rpc = jest.fn();
  const maybeSingle = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    process.env.RAZORPAY_KEY_ID = 'rzp_test_verification';
    process.env.RAZORPAY_KEY_SECRET = secret;
    const query = { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), maybeSingle };
    jest.mocked(getServiceClient).mockReturnValue({ from: () => query, rpc } as unknown as ReturnType<typeof getServiceClient>);
    jest.mocked(getSessionUser).mockResolvedValue({ userId: 'client', isAdmin: false } as NonNullable<Awaited<ReturnType<typeof getSessionUser>>>);
    jest.mocked(canAccessClientRecord).mockResolvedValue(true);
    maybeSingle.mockResolvedValue({ data: { invoice_id: 'invoice-1', client_id: 'client', status: 'PENDING' }, error: null });
    rpc.mockResolvedValue({ data: true, error: null });
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = originalSecret;
    if (originalKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = originalKey;
  });

  it('rejects a valid signature for a different invoice', async () => {
    expect((await verify({ invoiceId: 'invoice-2' })).status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('does not settle a payment that Razorpay has only authorized', async () => {
    jest.mocked(global.fetch).mockResolvedValue(Response.json({ id: paymentId, order_id: orderId, status: 'authorized' }));
    expect((await verify({ invoiceId: 'invoice-1' })).status).toBe(409);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('settles the amount and currency returned by Razorpay', async () => {
    jest.mocked(global.fetch).mockResolvedValue(Response.json({ id: paymentId, order_id: orderId, status: 'captured', amount: 12345, currency: 'INR' }));
    expect((await verify({ amount: 1 })).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('settle_razorpay_payment', expect.objectContaining({ order_key: orderId, captured_paise: 12345, captured_currency: 'INR' }));
  });
});
