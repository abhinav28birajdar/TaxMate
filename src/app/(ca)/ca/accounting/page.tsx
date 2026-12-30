import Link from 'next/link';
import { BarChart3, BookOpen, FileText } from 'lucide-react';
import { Card } from '@/components/ui/card';

const pages = [
  { href: '/ca/accounting/ledger', title: 'Chart of Accounts', detail: 'Manage ledger accounts and review posted transactions.', icon: BookOpen },
  { href: '/ca/accounting/journal', title: 'Journal Entries', detail: 'Create balanced vouchers, save drafts and post entries.', icon: FileText },
  { href: '/ca/accounting/reports', title: 'Financial Statements', detail: 'Generate a trial balance, profit and loss statement or balance sheet from posted vouchers.', icon: BarChart3 },
];

export default function CAAccountingPage() {
  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        <BookOpen className="h-6 w-6 text-emerald-600" /> Double-Entry Ledger Accounting
      </h1>
      <div className="grid gap-4 md:grid-cols-3">
        {pages.map(({ href, title, detail, icon: Icon }) => (
          <Link href={href} key={href}>
            <Card className="h-full space-y-2 border-slate-200 p-5 hover:border-emerald-600 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-600">
              <Icon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-semibold">{title}</h2>
              <p className="text-sm text-muted-foreground">{detail}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
