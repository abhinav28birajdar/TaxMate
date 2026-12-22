import { addAmounts, formatInr } from '@/lib/accounting/balances';
import { entryDate, voucherInput, type AccountBalance } from '@/lib/accounting/schema';
import { buildStatement } from '@/lib/accounting/statements';

describe('ledger and statements', () => {
  it('validates dates and the allowed monetary scale', () => {
    expect(entryDate.safeParse('2026-02-31').success).toBe(false);
    const input = {
      date: '2026-12-01', amount: '0.01', description: 'Fee', debitAccount: 'Bank', creditAccount: 'Revenue',
    };
    expect(voucherInput.safeParse(input).success).toBe(true);
    expect(voucherInput.safeParse({ ...input, amount: '0.001' }).success).toBe(false);
    expect(voucherInput.safeParse({ ...input, debitAccount: 'Revenue' }).success).toBe(false);
  });

  it('uses exact decimals for credits, small amounts and large aggregates', () => {
    expect(addAmounts('99999999999999.99', '0.01', '-0.10')).toBe('99999999999999.90');
    expect(formatInr('-0.25')).toBe('-\u20b90.25');
  });

  it('balances the trial balance and rolls net income into equity', () => {
    const accounts: AccountBalance[] = [
      { id: '1', name: 'Bank', code: '100', account_type: 'asset', debit: '110.00', credit: '20.25', opening: '0' },
      { id: '2', name: 'Revenue', code: '400', account_type: 'income', debit: '0', credit: '110.00', opening: '0' },
      { id: '3', name: 'Expense', code: '500', account_type: 'expense', debit: '20.25', credit: '0', opening: '0' },
    ];
    expect(buildStatement('trial', accounts).at(-1)).toMatchObject({ debit: '110.00', credit: '110.00' });
    expect(buildStatement('profit', accounts).at(-1)).toMatchObject({ debit: '89.75' });
    expect(buildStatement('balance', accounts).at(-1)).toMatchObject({ debit: '89.75' });
  });
});
