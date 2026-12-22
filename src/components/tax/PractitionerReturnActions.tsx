'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

interface ReturnForReview {
  id: string;
  rawStatus: string;
  updatedAt: string;
  grossIncome: number;
  taxableIncome: number;
  prepaidTaxes: number;
  taxAmount: number;
  refundAmount: number;
  reviewNote?: string | null;
}

const amounts = [
  ['grossIncome', 'Gross income'], ['taxableIncome', 'Taxable income'],
  ['prepaidTaxes', 'Prepaid taxes'], ['taxAmount', 'Tax amount'], ['refundAmount', 'Refund due'],
] as const;

export function PractitionerReturnActions({ filing, refresh }: { filing: ReturnForReview; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const pending = filing.rawStatus === 'CLIENT_APPROVAL_PENDING';
  const approved = filing.rawStatus === 'CLIENT_APPROVED';
  const canRequest = ['IN_PROGRESS', 'UNDER_REVIEW', 'CHANGES_REQUESTED'].includes(filing.rawStatus);
  const canEdit = canRequest || ['DOCUMENT_COLLECTION', 'NOT_STARTED'].includes(filing.rawStatus);
  if (!pending && !approved && !canEdit) return null;

  const save = async (url: string, method: 'POST' | 'PUT', body: object, success: string) => {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: filing.id, updatedAt: filing.updatedAt, ...body }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        if (response.status === 409) await refresh();
        throw new Error(result.error || 'Could not update the return.');
      }
      toast.success(success);
      setEditing(false);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the return.');
    } finally {
      setBusy(false);
    }
  };

  const saveComputation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(amounts.map(([name]) => [name, Number(form.get(name))]));
    void save('/api/itr', 'PUT', { ...values, status: 'under-review' }, 'Return computation saved.');
  };

  const recordFiling = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save('/api/itr', 'PUT', {
      status: 'submitted',
      acknowledgeNumber: String(form.get('acknowledgeNumber') || '').trim(),
      filingDate: form.get('filingDate'),
    }, 'Tax portal acknowledgement recorded.');
  };

  return (
    <div className="space-y-3 text-xs text-slate-300">
      {filing.reviewNote && <p className="whitespace-pre-wrap">Client requested: {filing.reviewNote}</p>}
      {editing ? (
        <form key={filing.updatedAt} onSubmit={saveComputation} className="grid gap-2 sm:grid-cols-2">
          {amounts.map(([key, label]) => <label key={key} className="space-y-1">{label}<Input name={key} type="number" required min={0} step="0.01" defaultValue={filing[key]} /></label>)}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" size="sm" disabled={busy}>Save Computation</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canEdit && <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing(true)}>Edit Computation</Button>}
          {canRequest && <Button size="sm" disabled={busy} onClick={() => save('/api/itr/review', 'POST', { action: 'request' }, 'Approval requested from the client.')}>Request Approval</Button>}
          {(pending || approved) && <Button size="sm" variant="outline" disabled={busy} onClick={() => save('/api/itr/review', 'POST', { action: 'reopen' }, 'Return reopened for revision.')}>Reopen for Revision</Button>}
        </div>
      )}
      {pending && <p>Waiting for the client’s decision.</p>}
      {approved && <form onSubmit={recordFiling} className="space-y-2">
        <p>After filing through the tax portal, enter the acknowledgement issued there.</p>
        <div className="flex flex-wrap gap-2 items-end">
          <label className="space-y-1">Acknowledgement number<Input name="acknowledgeNumber" required inputMode="numeric" minLength={6} maxLength={24} pattern="[0-9]{6,24}" /></label>
          <label className="space-y-1">Filing date<Input name="filingDate" type="date" required /></label>
          <Button size="sm" type="submit" disabled={busy}>Record Filing</Button>
        </div>
      </form>}
    </div>
  );
}
