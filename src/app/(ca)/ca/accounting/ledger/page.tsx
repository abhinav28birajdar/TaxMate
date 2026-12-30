'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Plus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { accountingFetch, useAccountingBalances } from '@/lib/accounting/client';
import { formatInr, normalAccountBalance } from '@/lib/accounting/balances';
import { accountTypes, type AccountBalance } from '@/lib/accounting/schema';

export default function CALedgerPage() {
  const { accounts, loading, error, refresh } = useAccountingBalances();
  const [editing, setEditing] = useState<AccountBalance | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setSaveError('');
    try {
      await accountingFetch('/api/accounting/ledger', {
        method: editing === 'new' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing === 'new' ? values : { ...values, id: editing.id }),
      });
      setEditing(null);
      refresh();
    } catch (error) {
      setSaveError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function openForm(account: AccountBalance | 'new') {
    setSaveError('');
    setEditing(account);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon">
            <Link href="/ca/accounting" aria-label="Back to accounting"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <BookOpen className="h-6 w-6 text-emerald-600 dark:text-emerald-400" /> Chart of Accounts
            </h1>
            <p className="text-sm text-muted-foreground">Balances reflect posted vouchers through today.</p>
          </div>
        </div>
        <Button onClick={() => openForm('new')} className="gap-2 bg-emerald-600 font-semibold text-slate-950 hover:bg-emerald-500">
          <Plus className="h-4 w-4" /> Add Ledger Account
        </Button>
      </div>

      {editing && (
        <Card className="p-5">
          <form key={editing === 'new' ? 'new' : editing.id} onSubmit={save} className="space-y-4">
            <h2 className="font-semibold">{editing === 'new' ? 'Add Ledger Account' : editing.name}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="space-y-1 text-sm">Code<Input name="code" required maxLength={24} /></label>
              {editing === 'new' && (
                <label className="space-y-1 text-sm">Name<Input name="name" required maxLength={160} /></label>
              )}
              <label className="flex flex-col gap-1 text-sm">
                Category
                <select name="accountType" required defaultValue={editing === 'new' ? '' : editing.account_type}
                  className="h-10 rounded-md border border-input bg-background px-3 capitalize">
                  <option value="" disabled>Select a category</option>
                  {accountTypes.map(type => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
            </div>
            {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving} className="bg-emerald-600 text-slate-950 hover:bg-emerald-500">
                {saving ? 'Saving…' : 'Save Account'}
              </Button>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="overflow-hidden">
        {error && (
          <div className="flex items-center gap-3 p-4">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={refresh}>Retry</Button>
          </div>
        )}
        {!error && <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account Code</TableHead><TableHead>Account Title</TableHead>
              <TableHead>Category</TableHead><TableHead className="text-right">Current Balance</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || accounts.length === 0 ? (
              <TableRow><TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                {loading ? 'Loading accounts…' : 'Add an account to start posting journal entries.'}
              </TableCell></TableRow>
            ) : accounts.map(account => (
              <TableRow key={account.id}>
                <TableCell className="font-mono text-emerald-700 dark:text-emerald-400">{account.code ?? '—'}</TableCell>
                <TableCell className="font-medium">{account.name}</TableCell>
                <TableCell className="capitalize">{account.account_type}</TableCell>
                <TableCell className="text-right font-mono">{formatInr(normalAccountBalance(account))}</TableCell>
                <TableCell className="space-x-2 whitespace-nowrap text-right">
                  {!account.code && <Button size="sm" variant="outline" onClick={() => openForm(account)}>Classify</Button>}
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/ca/accounting/journal?account=${account.id}`}>Transactions</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>}
      </Card>
    </div>
  );
}
