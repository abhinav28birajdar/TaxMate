import { accountNet, addAmounts, hasAmount, negateAmount, normalAccountBalance } from './balances';
import type { AccountBalance } from './schema';

export type Statement = 'trial' | 'profit' | 'balance';
interface StatementRow { label: string; debit: string; credit?: string; total?: boolean }

export function buildStatement(kind: Statement, accounts: AccountBalance[]): StatementRow[] {
  if (kind === 'trial') {
    const rows = accounts.map(account => {
      const net = accountNet(account);
      return {
        label: account.name,
        debit: net.startsWith('-') ? '0' : net,
        credit: net.startsWith('-') ? negateAmount(net) : '0',
      };
    });
    return [...rows, {
      label: 'Total', total: true,
      debit: addAmounts(...rows.map(row => row.debit)),
      credit: addAmounts(...rows.map(row => row.credit)),
    }];
  }

  const profitAccounts = accounts.filter(account => ['income', 'expense'].includes(account.account_type));
  const netProfit = addAmounts(...profitAccounts.map(account =>
    account.account_type === 'income' ? normalAccountBalance(account) : negateAmount(normalAccountBalance(account)),
  ));

  if (kind === 'profit') return [
    ...['income', 'expense'].flatMap(type => {
      const rows = profitAccounts.filter(account => account.account_type === type)
        .map(account => ({ label: account.name, debit: normalAccountBalance(account) }));
      return [...rows, {
        label: type === 'income' ? 'Total income' : 'Total expenses',
        debit: addAmounts(...rows.map(row => row.debit)), total: true,
      }];
    }),
    { label: 'Net profit / (loss)', debit: netProfit, total: true },
  ];

  const assets = accounts.filter(account => account.account_type === 'asset');
  const liabilities = accounts.filter(account => account.account_type === 'liability');
  const equity = accounts.filter(account => account.account_type === 'equity');
  const rowsFor = (items: AccountBalance[]) => items.map(account => ({
    label: account.name, debit: normalAccountBalance(account),
  }));
  return [
    ...rowsFor(assets),
    { label: 'Total assets', debit: addAmounts(...assets.map(account => normalAccountBalance(account))), total: true },
    ...rowsFor(liabilities),
    { label: 'Total liabilities', debit: addAmounts(...liabilities.map(account => normalAccountBalance(account))), total: true },
    ...rowsFor(equity),
    { label: 'Cumulative profit / (loss)', debit: netProfit },
    {
      label: 'Total liabilities and equity', total: true,
      debit: addAmounts(netProfit, ...[...liabilities, ...equity].map(account => normalAccountBalance(account))),
    },
  ];
}

export function hasUnclassifiedActivity(accounts: AccountBalance[]) {
  return accounts.some(account => account.account_type === 'uncategorized' &&
    [account.debit, account.credit, account.opening].some(hasAmount));
}
