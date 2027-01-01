import { NextRequest } from 'next/server';
import { POST } from '@/app/api/help/route';
import { guideTopic, privateQuestion } from '@/lib/help-topics';
import { summarizeFilings } from '@/lib/workspace-overview';

const ask = (question: string) => POST(new NextRequest('https://example.org/api/help', {
  method: 'POST', headers: { 'content-type': 'application/json', cookie: 'private-cookie' },
  body: JSON.stringify({ question, history: ['private-history'] }),
}));

test('uses the guide without a provider and classifies only the current question', async () => {
  const original = process.env.GEMINI_API_KEY;
  const previous = global.fetch;
  const send = jest.fn();
  try {
    global.fetch = send;
    delete process.env.GEMINI_API_KEY;
    expect(await (await ask('How do I find a CA?')).json()).toEqual({ topic: 'directory', source: 'guide' });
    process.env.GEMINI_API_KEY = 'synthetic-test-value';
    for (const question of ['My PAN is ABCDE1234Z', 'Contact me at sample@example.org', 'Check 1234 5678 9123', 'password: example', 'x'.repeat(2200)]) {
      expect((await ask(question)).ok).toBe(false);
    }
    expect(send).not.toHaveBeenCalled();
    const answer = (text: string) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
    send.mockResolvedValueOnce(answer('calls')).mockResolvedValueOnce(answer('__proto__')).mockRejectedValueOnce(Error('offline'));
    expect(await (await ask('Can we speak on camera?')).json()).toEqual({ source: 'gemini', topic: 'calls' });
    const [url, options] = send.mock.calls[0];
    expect(url + options.body).not.toMatch(/private-cookie|private-history|synthetic-test-value/);
    expect(options.body).toContain('Can we speak on camera?');
    for (let i = 0; i < 2; i++) {
      expect(await (await ask('How do I upload a PDF?')).json()).toEqual({ source: 'guide', topic: 'vault' });
    }
  } finally {
    global.fetch = previous;
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('recognizes common help topics without blocking password recovery questions', () => {
  expect(privateQuestion('I forgot my password')).toBe(false);
  expect(guideTopic('Email rate limit exceeded')).toBe('email');
  expect(guideTopic('How can I reset my password?')).toBe('password');
  expect(guideTopic('How do I list my practice?')).toBe('listing');
  expect(guideTopic('Where are my invoices?')).toBe('invoices');
});

test('filing summary counts each active return once', () => {
  const statuses = ['DOCUMENT_COLLECTION','IN_PROGRESS','CHANGES_REQUESTED','UNDER_REVIEW','CLIENT_APPROVED','COMPLETED','CANCELLED'];
  expect(summarizeFilings(statuses.map(status => ({status})))).toEqual([1,2,2,1]);
});
