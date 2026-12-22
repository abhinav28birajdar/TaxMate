import { NextRequest } from 'next/server';
import { GET, POST } from '@/app/api/admin/stripe-test/route';
import { getSessionUser } from '@/lib/api/server-auth';

const mockCreate = jest.fn();
const mockRetrieve = jest.fn();
jest.mock('stripe', () => jest.fn(() => ({ checkout: { sessions: {
  create: mockCreate, retrieve: mockRetrieve,
} } })));
jest.mock('@/lib/api/server-auth', () => ({ getSessionUser: jest.fn() }));
const auth = getSessionUser as jest.Mock;
const origin = 'https://taxmateone.vercel.app';
const request = (source = origin) => new NextRequest(origin + '/api/admin/stripe-test?id=cs_test_example', {
  headers: { origin: source },
});
const previous = process.env.STRIPE_TEST_SECRET_KEY;

beforeEach(() => {
  jest.clearAllMocks();
  process.env.STRIPE_TEST_SECRET_KEY = ['sk','test','example'].join('_');
  auth.mockResolvedValue({ userId: 'admin', isAdmin: true });
});
afterEach(() => {
  if (previous === undefined) delete process.env.STRIPE_TEST_SECRET_KEY;
  else process.env.STRIPE_TEST_SECRET_KEY = previous;
});

test('only administrators can start a sandbox checkout', async () => {
  auth.mockResolvedValueOnce(null).mockResolvedValueOnce({ isAdmin: false });
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request())).status).toBe(403);
  expect((await POST(request('https://other.example'))).status).toBe(403);
  expect(mockCreate).not.toHaveBeenCalled();
});

test('rejects missing and live credentials before contacting Stripe', async () => {
  delete process.env.STRIPE_TEST_SECRET_KEY;
  expect((await POST(request())).status).toBe(503);
  process.env.STRIPE_TEST_SECRET_KEY = ['sk','live','example'].join('_');
  expect((await POST(request())).status).toBe(503);
  expect(mockCreate).not.toHaveBeenCalled();
});

test('creates only a fixed sandbox session and verifies the operator and amount on return', async () => {
  const url = 'https://checkout.stripe.com/c/pay/cs_test_example';
  mockCreate.mockResolvedValueOnce({ livemode: false, url });
  expect(await (await POST(request())).json()).toEqual({ url });
  const args = mockCreate.mock.calls[0][0];
  expect(args.line_items[0].price_data.unit_amount).toBe(10000);
  const session = { metadata: args.metadata, amount_total: 10000, currency: 'inr', mode: 'payment',
    livemode: false, status: 'complete', payment_status: 'paid' };
  mockRetrieve.mockResolvedValueOnce(session)
    .mockResolvedValueOnce({ ...session, metadata: { ...args.metadata, operator: 'someone' } })
    .mockResolvedValueOnce({ ...session, amount_total: 10 })
    .mockResolvedValueOnce({ ...session, livemode: true });
  expect(await (await GET(request())).json()).toEqual({ paid: true });
  for (let i = 0; i < 3; i++) expect((await GET(request())).status).toBe(403);
});
