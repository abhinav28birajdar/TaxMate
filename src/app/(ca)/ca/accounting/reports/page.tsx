'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BarChart3, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAccountingBalances } from '@/lib/accounting/client';
import { formatInr } from '@/lib/accounting/balances';
import { indiaDate } from '@/lib/accounting/schema';
import { buildStatement, hasUnclassifiedActivity, type Statement } from '@/lib/accounting/statements';

const statements = {
  trial: 'Trial Balance',
  profit: 'Profit and Loss Statement',
  balance: 'Balance Sheet',
};

function fiscalYearStart(today: string) {
  const [year, month] = today.split('-').map(Number);
  return (month < 4 ? year - 1 : year) + '-04-01';
}

export default function CAFinancialReportsPage() {
  const [statement, setStatement] = useState<Statement>('trial');
  const [through, setThrough] = useState(indiaDate);
  const [from, setFrom] = useState(() => fiscalYearStart(indiaDate()));
  const isPeriod = statement === 'profit';
  const validDates = !!through && (!isPeriod || (!!from && from <= through));
  const query = validDates ? '?' + new URLSearchParams({ through, ...(isPeriod ? { from } : {}) }) : '';
  const { accounts, error, loading, refresh } = useAccountingBalances(query);
  const statementAccounts = isPeriod ? accounts.map(account => ({ ...account, opening: '0' })) : accounts;
  const blocked = statement !== 'trial' && hasUnclassifiedActivity(statementAccounts);
  const ready = validDates && !error && !loading && !blocked && accounts.length > 0;
  const rows = ready ? buildStatement(statement, statementAccounts) : [];

  function download() {
    const header = statement === 'trial' ? ['Account', 'Debit INR', 'Credit INR'] : ['Account', 'Amount INR'];
    const csv = [header.join(','), ...rows.map(({ label, debit, credit }) => {
      const safeLabel = /^[\s]*[=+@-]|^[\t\r\n]/.test(label) ? "'" + label : label;
      return ['"' + safeLabel.replace(/"/g, '""') + '"', debit, ...(credit === undefined ? [] : [credit])].join(',');
    })].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = statement + '-' + through + '.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon">
            <Link href="/ca/accounting" aria-label="Back to accounting"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <BarChart3 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" /> Financial Statements
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()} disabled={!ready}>
            <Printer className="mr-2 h-4 w-4" /> Print or Save as PDF
          </Button>
          <Button onClick={download} disabled={!ready} className="bg-emerald-600 text-slate-950 hover:bg-emerald-500">
            <Download className="mr-2 h-4 w-4" /> Download CSV
          </Button>
        </div>
      </div>

      <Card className="grid gap-4 p-5 sm:grid-cols-3 print:hidden">
        <label className="flex flex-col gap-1 text-sm">Statement
          <select value={statement} onChange={event => setStatement(event.target.value as Statement)}
            className="h-10 rounded-md border border-input bg-background px-3">
            {Object.entries(statements).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {isPeriod && <label className="space-y-1 text-sm">From<Input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>}
        <label className="space-y-1 text-sm">Through<Input type="date" value={through} onChange={event => setThrough(event.target.value)} /></label>
      </Card>

      {!validDates && <p role="alert" className="text-sm text-destructive">Select a valid report period.</p>}
      {validDates && error && <div className="flex items-center gap-3">
        <p role="alert" className="text-sm text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={refresh}>Retry</Button>
      </div>}
      {validDates && loading && <p className="text-sm text-muted-foreground">Loading statement…</p>}
      {validDates && !loading && !error && blocked && (
        <Card className="space-y-3 p-5">
          <p>Classify imported accounts with posted activity before generating this statement.</p>
          <Button asChild variant="outline"><Link href="/ca/accounting/ledger">Open Chart of Accounts</Link></Button>
        </Card>
      )}
      {validDates && !loading && !error && !accounts.length && <p className="text-sm text-muted-foreground">No accounts to report.</p>}
      {ready && <Card className="overflow-hidden print:border-none print:bg-white print:text-black">
        <div className="space-y-1 p-5">
          <h2 className="text-lg font-bold">{statements[statement]}</h2>
          <p className="text-sm text-muted-foreground">{isPeriod ? from + ' to ' + through : 'As of ' + through}</p>
        </div>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Account</TableHead>
            <TableHead className="text-right">{statement === 'trial' ? 'Debit' : 'Amount'}</TableHead>
            {statement === 'trial' && <TableHead className="text-right">Credit</TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={index} className={row.total ? 'bg-muted/50 font-bold' : ''}>
                <TableCell>{row.label}</TableCell>
                <TableCell className="text-right font-mono">{formatInr(row.debit)}</TableCell>
                {row.credit !== undefined && <TableCell className="text-right font-mono">{formatInr(row.credit)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>}
    </div>
  );
}
