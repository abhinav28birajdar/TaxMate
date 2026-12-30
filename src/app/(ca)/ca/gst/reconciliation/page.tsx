'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ClipboardCheck, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  csvColumns, maxCsvLength, outcomes, type Outcome, type ReconciliationItem,
  type ReconciliationSummary, type Review,
} from '@/lib/gst/reconciliation-types';
import { indiaDate } from '@/lib/accounting/schema';

const api = '/api/gst/reconciliation';
const outcomeLabels: Record<Outcome, string> = {
  matched: 'Exact match', mismatch: 'Discrepancy', purchase_only: 'Purchase register only',
  gstr2b_only: 'GSTR-2B only', duplicate: 'Possible duplicate',
};
type Client = { id: string; display_name?: string; full_name?: string; gstin?: string };
type RunDetails = { run: ReconciliationSummary & { results: ReconciliationItem[] }; reviews: Review[] };
const selectClass = 'h-10 rounded-md border border-input bg-background px-3';
const primaryClass = 'bg-emerald-600 font-semibold text-slate-950 hover:bg-emerald-500';

async function load<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok || data.success === false) throw new Error(data.error || 'GST reconciliation is unavailable.');
  return data;
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map(row => row.map(value => {
    const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function GSTReconciliationPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [query, setQuery] = useState('');
  const [clientId, setClientId] = useState('');
  const [gstin, setGstin] = useState('');
  const [runs, setRuns] = useState<ReconciliationSummary[]>([]);
  const [runPage, setRunPage] = useState(1);
  const [runCount, setRunCount] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [active, setActive] = useState('');
  const [details, setDetails] = useState<RunDetails | null>(null);
  const [runError, setRunError] = useState('');
  const [clientError, setClientError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [createError, setCreateError] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | Outcome>('all');
  const [page, setPage] = useState(1);
  const requestId = useRef('');

  useEffect(() => {
    const abort = new AbortController();
    setClientError('');
    const params = new URLSearchParams({ take: '100', ...(query ? { search: query } : {}) });
    load<{ clients: Client[] }>('/api/clients?' + params, { signal: abort.signal })
      .then(data => { if (!abort.signal.aborted) setClients(data.clients || []); })
      .catch(error => { if (!abort.signal.aborted) setClientError(error.message); });
    return () => abort.abort();
  }, [query, refresh]);

  useEffect(() => {
    const abort = new AbortController();
    setRunError('');
    load<{ runs: ReconciliationSummary[]; total: number; pageSize: number }>(api + '?page=' + runPage, { signal: abort.signal })
      .then(data => {
        if (!abort.signal.aborted) {
          setRuns(data.runs);
          setRunCount(Math.max(1, Math.ceil(data.total / data.pageSize)));
        }
      })
      .catch(error => { if (!abort.signal.aborted) setRunError(error.message); });
    return () => abort.abort();
  }, [runPage, refresh]);

  useEffect(() => {
    if (!active) return;
    const abort = new AbortController();
    setDetails(null);
    setDetailError('');
    setPage(1);
    load<RunDetails>(api + '?id=' + active, { signal: abort.signal })
      .then(data => { if (!abort.signal.aborted) setDetails(data); })
      .catch(error => { if (!abort.signal.aborted) setDetailError(error.message); });
    return () => abort.abort();
  }, [active, refresh]);

  function resetRequest() {
    requestId.current = '';
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setCreateError('');
    try {
      const purchase = form.get('purchase');
      const gstr2b = form.get('gstr2b');
      if (!(purchase instanceof File) || !(gstr2b instanceof File) || !purchase.size || !gstr2b.size) {
        throw new Error('Select both CSV files.');
      }
      if (purchase.size > maxCsvLength || gstr2b.size > maxCsvLength) throw new Error('Each CSV must be 500 KB or smaller.');
      if (!requestId.current) requestId.current = crypto.randomUUID();
      const result = await load<{ id: string }>(api, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: requestId.current, clientId, recipientGstin: gstin, period: form.get('period'),
          purchase: await purchase.text(), gstr2b: await gstr2b.text(),
        }),
      });
      setRunPage(1);
      setFilter('all');
      setActive(result.id);
      setRefresh(current => current + 1);
    } catch (error) {
      setCreateError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const byItem = useMemo(() => new Map(details?.reviews.map(review => [review.item_index, review])), [details]);
  const filtered = details?.run.results.filter(item => filter === 'all' || item.outcome === filter) ?? [];
  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));

  async function saveReview(itemIndex: number, decision: Review['decision'], note: string) {
    if (!details) return;
    const runId = details.run.id;
    const { review } = await load<{ review: Review }>(api, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, itemIndex, decision, note }),
    });
    setDetails(current => current?.run.id === runId
      ? { ...current, reviews: [...current.reviews.filter(item => item.item_index !== itemIndex), review] }
      : current);
  }

  function exportResults() {
    if (!details) return;
    downloadCsv('gst-reconciliation-' + details.run.period + '.csv', [
      ['Supplier GSTIN', 'Invoice', 'Outcome', 'Different fields', 'Purchase rows', 'GSTR-2B rows', 'Review', 'Review note'],
      ...details.run.results.map(item => [
        item.supplierGstin, item.invoiceNumber, outcomeLabels[item.outcome], item.differences.join(', '),
        String(item.purchase.length), String(item.gstr2b.length),
        byItem.get(item.index)?.decision ?? '', byItem.get(item.index)?.note ?? '',
      ]),
    ]);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="icon"><Link href="/ca/gst" aria-label="Back to GST"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><ClipboardCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" /> GSTR-2B Reconciliation</h1>
          <p className="text-sm text-muted-foreground">Compare a purchase register with a GSTR-2B extract for an assigned client.</p>
        </div>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Import invoice records</h2>
          <Button variant="outline" size="sm" onClick={() => downloadCsv('gst-reconciliation-template.csv', [[...csvColumns]])}>
            <Download className="mr-2 h-4 w-4" /> CSV template
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Use the template for both files, one row per invoice, with dates in YYYY-MM-DD and amounts in INR. Each file supports 1,000 rows.</p>
        <form onSubmit={event => { event.preventDefault(); setQuery(clientSearch.trim()); }} className="flex gap-2 sm:max-w-sm">
          <Input aria-label="Filter assigned clients" placeholder="Filter assigned clients" value={clientSearch} onChange={event => setClientSearch(event.target.value)} />
          <Button type="submit" variant="outline">Search</Button>
        </form>
        {clientError && <p role="alert" className="text-sm text-destructive">{clientError}</p>}
        <form onSubmit={create} onChange={resetRequest} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm">Client
            <select required value={clientId} onChange={event => {
              setClientId(event.target.value);
              setGstin(clients.find(client => client.id === event.target.value)?.gstin || '');
            }} className={selectClass}>
              <option value="">Select a client</option>
              {clients.map(client => <option value={client.id} key={client.id}>{client.display_name || client.full_name || client.id}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Recipient GSTIN
            <Input required maxLength={15} minLength={15} value={gstin} onChange={event => setGstin(event.target.value.toUpperCase())} />
          </label>
          <label className="space-y-1 text-sm">Statement period<Input required name="period" type="month" defaultValue={indiaDate().slice(0, 7)} /></label>
          <label className="space-y-1 text-sm">Purchase register CSV<Input required name="purchase" type="file" accept=".csv,text/csv" /></label>
          <label className="space-y-1 text-sm">GSTR-2B CSV<Input required name="gstr2b" type="file" accept=".csv,text/csv" /></label>
          <Button type="submit" disabled={saving || !clientId} className={primaryClass + ' mt-auto'}>
            {saving ? 'Comparing invoices…' : 'Compare and save'}
          </Button>
          {createError && <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-3">{createError}</p>}
        </form>
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Saved runs</h2>
        {runError && <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-destructive">{runError}</p>
          <Button variant="outline" size="sm" onClick={() => setRefresh(current => current + 1)}>Retry</Button>
        </div>}
        {!runError && !runs.length && <p className="text-sm text-muted-foreground">No saved runs on this page.</p>}
        <div className="flex flex-wrap gap-2">
          {runs.map(run => (
            <Button key={run.id} size="sm" variant={run.id === active ? 'secondary' : 'outline'} onClick={() => setActive(run.id)}>
              {run.period} · {run.recipient_gstin} · {new Date(run.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            </Button>
          ))}
        </div>
        {runCount > 1 && <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" disabled={runPage <= 1} onClick={() => setRunPage(runPage - 1)}>Previous</Button>
          <span className="text-sm">Page {runPage} of {runCount}</span>
          <Button variant="outline" size="sm" disabled={runPage >= runCount} onClick={() => setRunPage(runPage + 1)}>Next</Button>
        </div>}
      </Card>

      {active && !details && !detailError && <p className="text-sm text-muted-foreground">Loading comparison…</p>}
      {detailError && <div className="flex flex-wrap items-center gap-3">
        <p role="alert" className="text-sm text-destructive">{detailError}</p>
        <Button variant="outline" size="sm" onClick={() => setRefresh(current => current + 1)}>Retry</Button>
      </div>}
      {details && <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Comparison for {details.run.period}</h2>
            <p className="text-sm text-muted-foreground">{details.run.recipient_gstin}</p>
          </div>
          <Button variant="outline" onClick={exportResults}><Download className="mr-2 h-4 w-4" /> Export results</Button>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {outcomes.map(outcome => <span key={outcome}>{outcomeLabels[outcome]} <strong>{details.run.counts[outcome]}</strong></span>)}
        </div>
        <label className="flex max-w-xs flex-col gap-1 text-sm">Result filter
          <select className={selectClass} value={filter} onChange={event => { setFilter(event.target.value as typeof filter); setPage(1); }}>
            <option value="all">All results</option>
            {outcomes.map(outcome => <option value={outcome} key={outcome}>{outcomeLabels[outcome]}</option>)}
          </select>
        </label>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Supplier GSTIN</TableHead><TableHead>Invoice</TableHead>
            <TableHead>Result</TableHead><TableHead>Review</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {!filtered.length && <TableRow><TableCell colSpan={4}>No results match the filter.</TableCell></TableRow>}
            {filtered.slice((page - 1) * pageSize, page * pageSize).map(item => (
              <TableRow key={item.index}>
                <TableCell className="font-mono">{item.supplierGstin}</TableCell>
                <TableCell>{item.invoiceNumber}</TableCell>
                <TableCell><ResultDetails item={item} /></TableCell>
                <TableCell>{item.outcome !== 'matched' && (
                  <ReviewForm key={details.run.id + ':' + item.index} review={byItem.get(item.index)} save={(decision, note) => saveReview(item.index, decision, note)} />
                )}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {pages > 1 && <div className="flex items-center justify-end gap-3">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>}
      </Card>}
    </div>
  );
}

function ResultDetails({ item }: { item: ReconciliationItem }) {
  return <details>
    <summary className="cursor-pointer">{outcomeLabels[item.outcome]}</summary>
    {!!item.differences.length && <p className="text-xs text-muted-foreground">Different fields {item.differences.join(', ')}</p>}
    <div className="mt-2 grid gap-3 md:grid-cols-2">
      {(['purchase', 'gstr2b'] as const).map(source => (
        <div key={source}>
          <p className="font-medium">{source === 'purchase' ? 'Purchase register' : 'GSTR-2B'}</p>
          {item[source].slice(0, 5).map((invoice, index) => (
            <p key={index} className="mt-1 text-xs text-muted-foreground">
              {invoice.invoice_date} · Taxable {invoice.taxable_value} · IGST {invoice.igst} · CGST {invoice.cgst} · SGST {invoice.sgst} · Cess {invoice.cess}
            </p>
          ))}
          {item[source].length === 0 && <p className="text-xs text-muted-foreground">No source row</p>}
          {item[source].length > 5 && <p className="text-xs text-muted-foreground">{item[source].length - 5} more duplicate rows</p>}
        </div>
      ))}
    </div>
  </details>;
}

function ReviewForm({ review, save }: { review?: Review; save: (decision: Review['decision'], note: string) => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    setSaved(false);
    try {
      await save(values.get('decision') as Review['decision'], String(values.get('note') || ''));
      setSaved(true);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  return <form onSubmit={submit} className="grid min-w-40 gap-2">
    <select name="decision" aria-label="Review decision" defaultValue={review?.decision ?? 'investigate'} className={selectClass}>
      <option value="investigate">Investigate</option><option value="accepted">Reviewed and accepted</option>
    </select>
    <Input name="note" aria-label="Review note" placeholder="Review note" defaultValue={review?.note} maxLength={1000} />
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" type="submit" variant="outline" disabled={pending}>{pending ? 'Saving…' : 'Save review'}</Button>
      {saved && <span role="status" className="text-xs text-muted-foreground">Saved</span>}
    </div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </form>;
}
