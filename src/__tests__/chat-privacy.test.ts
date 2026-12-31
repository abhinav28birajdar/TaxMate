import { NextRequest } from 'next/server';
import { POST } from '@/app/api/ai/chat/route';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

jest.mock('@/lib/api/server-auth', () => ({ getSessionUser: jest.fn() }));
jest.mock('@/lib/backend/supabase', () => ({ getServiceClient: jest.fn() }));

test('keeps deadlines, workspace summaries and the API key out of model input', async () => {
  const original = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;
  try {
    process.env.GEMINI_API_KEY = 'synthetic-test-value';
    (getSessionUser as jest.Mock).mockResolvedValue({ role: 'CA', userId: 'user' });
    const query: Record<string, unknown> = {};
    for (const method of ['select','eq','order','limit','insert','single','maybeSingle']) query[method] = () => query;
    query.returns = jest.fn()
      .mockResolvedValueOnce({data:null})
      .mockResolvedValueOnce({data:{source:'gemini', reply:'Test reply'}})
      .mockResolvedValue({data:null});
    (getServiceClient as jest.Mock).mockReturnValue({ from: () => query });
    const send = jest.fn().mockResolvedValue({ ok: true, json: async () => ({
      candidates: [{ content: { parts: [{ text: 'Test reply' }] } }],
    }) });
    global.fetch = send;
    const response = await POST(new NextRequest('https://taxmate.example/api/ai/chat', {
      method: 'POST', body: JSON.stringify({ message: 'Test question',
        history: [{ role: 'assistant', content: 'private summary' }] }),
    }));
    expect((await response.json()).source).toBe('gemini');
    for (const message of ['My PAN is ABCDE1234Z', 'Contact me at sample@example.org', 'Check 1234 5678 9123']) {
      const denied = await POST(new NextRequest('https://taxmate.example/api/ai/chat', {
        method: 'POST', body: JSON.stringify({ message }),
      }));
      expect(denied.status).toBe(400);
    }
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0];
    expect(url).not.toContain('synthetic-test-value');
    expect(options.body).toContain('Test question');
    expect(options.body).not.toMatch(/private deadline|private summary|731|synthetic-test-value/);
  } finally {
    global.fetch = originalFetch;
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});
