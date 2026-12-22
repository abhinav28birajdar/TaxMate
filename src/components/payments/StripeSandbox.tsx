'use client';

import { useEffect, useState } from 'react';

export function StripeSandbox() {
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('Checking configuration…');
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('stripe_test');
    const controller = new AbortController();
    fetch('/api/admin/stripe-test' + (id ? '?id=' + encodeURIComponent(id) : ''), { signal: controller.signal })
      .then(async res => {
        const data = await res.json();
        if (controller.signal.aborted) return;
        setReady(res.ok);
        setMessage(!res.ok ? data.error : !id ? 'Test cards only.' :
          data.paid ? 'Stripe verified the test payment.' : 'Test payment incomplete.');
      }).catch(() => { if (!controller.signal.aborted) setMessage('Sandbox unavailable.'); });
    return () => controller.abort();
  }, []);

  async function checkout() {
    setReady(false);
    try {
      const res = await fetch('/api/admin/stripe-test', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.url) throw Error();
      window.location.assign(data.url);
    } catch {
      setMessage('Unable to open test checkout.');
      setReady(true);
    }
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div>
        <h2 className="font-semibold text-white">Stripe sandbox</h2>
        <p role="status" className="text-sm text-slate-300">{message} No real charges or invoice updates.</p>
      </div>
      <button type="button" disabled={!ready} onClick={checkout}
        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        Test ₹100 checkout
      </button>
    </section>
  );
}
