'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, FileCheck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useRealtimeSubscription } from '@/hooks/use-realtime';

interface ReturnSummary {
  id: string;
  itrType: string;
  assessmentYear: string;
  rawStatus: string;
  status: string;
  updatedAt: string;
  grossIncome: number;
  taxableIncome: number;
  taxAmount: number;
  prepaidTaxes: number;
  refundAmount: number;
  reviewNote: string | null;
  clientApprovedAt: string | null;
  acknowledgeNumber: string;
  filingDate: string | null;
}

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export default function ClientReturnDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [filing, setFiling] = useState<ReturnSummary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch(`/api/itr?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.data?.[0]) throw new Error(result.error || 'Return unavailable.');
      setFiling((previous) => {
        const next = result.data[0] as ReturnSummary;
        return previous?.id === next.id && previous.updatedAt > next.updatedAt ? previous : next;
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load the return.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setConfirmed(false); }, [filing?.updatedAt]);
  useRealtimeSubscription('tax_filings', `id=eq.${id}`, undefined, load, load);

  const submit = async (action: 'approve' | 'changes') => {
    if (!filing) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/itr/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, updatedAt: filing.updatedAt, action, ...(action === 'changes' ? { note } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) await load();
        throw new Error(result.error || 'Could not save your decision.');
      }
      setNotice(action === 'approve' ? 'Approval saved. Your CA was notified.' : 'Your requested changes were sent to your CA.');
      setNote('');
      setConfirmed(false);
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save your decision.');
    } finally {
      setSaving(false);
    }
  };

  const pending = filing?.rawStatus === 'CLIENT_APPROVAL_PENDING';

  return (
    <div className="max-w-4xl space-y-6 mx-auto text-white">
      <Link href="/client/tax-returns" className="text-sm text-emerald-400 inline-flex items-center gap-2"><ArrowLeft className="w-4 h-4" /> Tax returns</Link>
      <h1 className="text-2xl font-bold flex items-center gap-2"><FileCheck className="w-6 h-6 text-emerald-400" /> Return review</h1>
      {loading && <p role="status" className="text-sm text-gray-400">Loading return…</p>}
      {error && <div role="alert" className="flex items-center gap-3 text-sm text-red-400">{error}<Button variant="outline" size="sm" onClick={load}><RefreshCw className="w-4 h-4 mr-2" /> Reload</Button></div>}
      {notice && <p role="status" className="text-sm text-emerald-400">{notice}</p>}
      {filing && <>
        <Card className="bg-[#111111] border-white/10 text-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{filing.itrType.replaceAll('_', '-')} · {filing.assessmentYear}</h2>
            <span className="text-xs capitalize rounded-full border border-emerald-500/30 text-emerald-400 px-3 py-1">{filing.status.replaceAll('-', ' ')}</span>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
            {[
              ['Gross income', filing.grossIncome], ['Taxable income', filing.taxableIncome],
              ['Tax amount', filing.taxAmount], ['Prepaid taxes', filing.prepaidTaxes], ['Refund due', filing.refundAmount],
            ].map(([label, value]) => <div key={label}><dt className="text-gray-400">{label}</dt><dd className="font-semibold">{currency.format(Number(value))}</dd></div>)}
          </dl>
          {filing.clientApprovedAt && <p className="text-sm text-emerald-400">Approved {new Date(filing.clientApprovedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>}
          {filing.acknowledgeNumber && <p className="text-sm text-gray-300">Recorded acknowledgement {filing.acknowledgeNumber}{filing.filingDate ? ` · ${filing.filingDate}` : ''}</p>}
          {filing.reviewNote && <p className="text-sm text-gray-300 whitespace-pre-wrap">Requested changes: {filing.reviewNote}</p>}
        </Card>
        {pending && <Card className="bg-[#111111] border-white/10 text-white p-6 space-y-4">
          <p className="text-sm text-gray-300">Approve this calculation for your CA to file through the tax portal, or request changes below.</p>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I reviewed this version of the return.</label>
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" disabled={!confirmed || saving || Boolean(error)} onClick={() => submit('approve')}>Approve Return</Button>
          <div className="space-y-2 border-t border-white/10 pt-4">
            <label htmlFor="review-note" className="text-sm">Changes for your CA</label>
            <textarea id="review-note" value={note} maxLength={2000} rows={3} onChange={(event) => setNote(event.target.value)} className="w-full bg-[#18181b] rounded-lg border border-white/10 p-3 text-sm" />
            <Button variant="outline" disabled={saving || !note.trim() || Boolean(error)} onClick={() => submit('changes')}>Request Changes</Button>
          </div>
        </Card>}
      </>}
    </div>
  );
}
