import { NextRequest } from 'next/server';
import { POST as order } from '@/app/api/payments/create-order/route';
import { POST as subscribe } from '@/app/api/payments/create-subscription/route';
import { POST as saveMethod } from '@/app/api/payments/methods/route';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentMethods } from '@/components/payments/PaymentMethods';

jest.mock('@/lib/api/server-auth', () => ({ getSessionUser: jest.fn() }));
jest.mock('@/lib/backend/supabase', () => ({ getServiceClient: jest.fn() }));

describe('Display-only payments', () => {
  it('shows the options without collecting payment details', () => {
    const html = renderToStaticMarkup(<PaymentMethods />);
    for (const label of ['UPI', 'Credit or debit card', 'Net banking', 'Online payments are unavailable']) {
      expect(html).toContain(label);
    }
    expect(html).not.toMatch(/<(input|button|form|script)\b/);
  });

  it.each([order, subscribe, saveMethod])('blocks billing writes before contacting a provider or database %#', async (post) => {
    const request = new NextRequest('http://localhost/api/payments', { method: 'POST' });
    const network = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Unexpected request'));
    try {
      (getSessionUser as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce({ userId: 'user' });
      expect((await post(request)).status).toBe(401);
      expect((await post(request)).status).toBe(403);
      expect(getServiceClient).not.toHaveBeenCalled();
      expect(network).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });
});
