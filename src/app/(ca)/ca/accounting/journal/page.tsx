'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, FileText, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { accountingFetch, useAccountingBalances } from '@/lib/accounting/client';
import { formatInr } from '@/lib/accounting/balances';
import { indiaDate } from '@/lib/accounting/schema';

interface Voucher {
  id: string;
  voucherNumber: string;
  date: string;
  description: string;
  debitAccount: string;
  creditAccount: string;
  amount: string;
  status: 'draft' | 'posted';
}

interface JournalResponse {
  entries: Voucher[];
  entry?: Voucher;
  total: number;
  pageSize: number;
}

export default function CAJournalPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading journal entries…</p>}>
      <Journal />
    </Suspense>
  );
}

function Journal() {
  const accountId = useSearchParams()?.get('account');
  const { accounts, error: accountError, loading: loadingAccounts } = useAccountingBalances();
  const [journal, setJournal] = useState<JournalResponse>({ entries: [], total: 0, pageSize: 100 });
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [pending, setPending] = useState(false);
  const requestId = useRef('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    const search = new URLSearchParams({ page: String(page) });
    if (accountId) search.set('account', accountId);
    setLoadError('');
    setLoading(true);
    accountingFetch<JournalResponse>('/api/accounting/journal?' + search, { signal: abort.signal })
      .then(data => {
        if (abort.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
        if (page > lastPage) setPage(lastPage);
        else setJournal(data);
      })
      .catch(error => { if (!abort.signal.aborted) setLoadError(error.message); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [accountId, page, version]);

  async function createVoucher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (values.debitAccount === values.creditAccount) {
      setFormError('Select different debit and credit accounts.');
      return;
    }
    setPending(true);
    setFormError('');
    try {
      const { entry } = await accountingFetch<JournalResponse>('/api/accounting/journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, requestId: requestId.current }),
      });
      setShowForm(false);
      setPage(1);
      setVersion(current => current + 1);
      toast.success(entry ? 'Created ' + entry.voucherNumber : 'Voucher saved');
    } catch (error) {
      setFormError((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function updateVoucher(id: string, action: 'post' | 'delete') {
    setPending(true);
    try {
      if (action === 'post') {
        await accountingFetch('/api/accounting/journal', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, status: 'posted' }),
        });
      } else {
        await accountingFetch('/api/accounting/journal?id=' + encodeURIComponent(id), { method: 'DELETE' });
      }
      setVersion(current => current + 1);
      toast.success(action === 'post' ? 'Voucher posted' : 'Draft deleted');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  const pageCount = Math.max(1, Math.ceil(journal.total / journal.pageSize));
  const selectedAccount = accounts.find(account => account.id === accountId);
  const canCreate = !accountId && !loadingAccounts && !accountError && accounts.length >= 2;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon">
            <Link href={accountId ? '/ca/accounting/ledger' : '/ca/accounting'} aria-label="Go back"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <FileText className="h-6 w-6 text-emerald-600 dark:text-emerald-400" /> {selectedAccount?.name ?? 'Journal Entries'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {accountId ? 'Posted transactions' : 'Record balanced debit and credit vouchers.'}
            </p>
          </div>
        </div>
        {canCreate && <Button disabled={pending} onClick={() => {
          if (!showForm) {
            requestId.current = crypto.randomUUID();
            setFormError('');
          }
          setShowForm(current => !current);
        }} className="gap-2 bg-emerald-600 font-semibold text-slate-950 hover:bg-emerald-500">
          <Plus className="h-4 w-4" /> {showForm ? 'Close Form' : 'Create Journal Entry'}
        </Button>}
      </div>

      {accountError && <p role="alert" className="text-sm text-destructive">{accountError}</p>}
      {!accountId && !loadingAccounts && !accountError && accounts.length < 2 && (
        <Button asChild variant="outline"><Link href="/ca/accounting/ledger">Add two ledger accounts to create a voucher</Link></Button>
      )}

      {showForm && canCreate && (
        <Card className="p-5">
          <form onSubmit={createVoucher} onChange={() => { if (!pending) requestId.current = crypto.randomUUID(); }} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-sm">Voucher Date<Input name="date" type="date" defaultValue={indiaDate()} required /></label>
            <label className="space-y-1 text-sm">Narration<Input name="description" required minLength={3} maxLength={500} /></label>
            <label className="space-y-1 text-sm">Amount (INR)<Input name="amount" inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,11})(?:[.][0-9]{1,2})?" required /></label>
            {(['debit', 'credit'] as const).map(side => (
              <label className="flex flex-col gap-1 text-sm capitalize" key={side}>
                {side} Account
                <select name={side + 'Account'} required defaultValue="" className="h-10 rounded-md border border-input bg-background px-3">
                  <option value="" disabled>Select an account</option>
                  {accounts.map(account => <option key={account.id} value={account.name}>{account.code ? account.code + ' · ' : ''}{account.name}</option>)}
                </select>
              </label>
            ))}
            <label className="flex flex-col gap-1 text-sm">Status
              <select name="status" className="h-10 rounded-md border border-input bg-background px-3">
                <option value="draft">Save as draft</option><option value="posted">Post immediately</option>
              </select>
            </label>
            {formError && <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-3">{formError}</p>}
            <Button type="submit" disabled={pending} className="w-fit bg-emerald-600 text-slate-950 hover:bg-emerald-500">
              {pending ? 'Saving…' : 'Save Journal Voucher'}
            </Button>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        {loadError ? (
          <div className="flex items-center gap-3 p-4">
            <p role="alert" className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => setVersion(current => current + 1)}>Retry</Button>
          </div>
        ) : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Voucher</TableHead><TableHead>Date</TableHead><TableHead>Narration</TableHead>
              <TableHead>Debit Account</TableHead><TableHead>Credit Account</TableHead>
              <TableHead className="text-right">Amount</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {loading || journal.entries.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                  {loading ? 'Loading journal entries…' : 'No journal entries found.'}
                </TableCell></TableRow>
              ) : journal.entries.map(entry => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap font-mono text-emerald-700 dark:text-emerald-400">{entry.voucherNumber}</TableCell>
                  <TableCell className="whitespace-nowrap">{entry.date}</TableCell>
                  <TableCell>{entry.description}</TableCell>
                  <TableCell>{entry.debitAccount}</TableCell><TableCell>{entry.creditAccount}</TableCell>
                  <TableCell className="whitespace-nowrap text-right font-mono">{formatInr(entry.amount)}</TableCell>
                  <TableCell><Badge variant={entry.status === 'posted' ? 'secondary' : 'outline'} className="capitalize">{entry.status}</Badge></TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap">
                    {entry.status === 'draft' && <>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => updateVoucher(entry.id, 'post')}>Post</Button>
                      <Button size="sm" variant="ghost" disabled={pending} className="text-destructive" onClick={() => updateVoucher(entry.id, 'delete')}>Delete</Button>
                    </>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {!loadError && pageCount > 1 && <div className="flex items-center justify-end gap-3 border-t p-3">
          <Button variant="outline" size="sm" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {page} of {pageCount}</span>
          <Button variant="outline" size="sm" disabled={page >= pageCount || loading} onClick={() => setPage(page + 1)}>Next</Button>
        </div>}
      </Card>
    </div>
  );
}
