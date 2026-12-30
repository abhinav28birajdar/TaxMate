import type { AccountBalance } from './schema';

export function addAmounts(...amounts: string[]): string {
  const scale = amounts.reduce((max, value) => Math.max(max, value.split('.')[1]?.length ?? 0), 0);
  const total = amounts.reduce((sum, value) => {
    const [whole, fraction = ''] = value.split('.');
    return sum + BigInt(whole + fraction.padEnd(scale, '0'));
  }, BigInt(0));
  if (scale === 0) return total.toString();

  const sign = total < BigInt(0) ? '-' : '';
  const digits = (total < BigInt(0) ? -total : total).toString().padStart(scale + 1, '0');
  return sign + digits.slice(0, -scale) + '.' + digits.slice(-scale);
}

export function negateAmount(amount: string): string {
  return amount.startsWith('-') ? amount.slice(1) : '-' + amount;
}

export function accountNet(account: AccountBalance, includeOpening = true) {
  return addAmounts(includeOpening ? account.opening : '0', account.debit, negateAmount(account.credit));
}

export function normalAccountBalance(account: AccountBalance, includeOpening = true) {
  const net = accountNet(account, includeOpening);
  return account.account_type === 'asset' || account.account_type === 'expense' || account.account_type === 'uncategorized'
    ? net : negateAmount(net);
}

export function formatInr(amount: string) {
  const [whole, fraction = ''] = amount.split('.');
  const rupees = BigInt(whole);
  const sign = amount.startsWith('-') && !/^-[0.]+$/.test(amount) ? '-' : '';
  const digits = rupees < BigInt(0) ? -rupees : rupees;
  return sign + '\u20b9' + digits.toLocaleString('en-IN') + '.' + fraction.padEnd(2, '0');
}

export function hasAmount(amount: string) {
  return /[1-9]/.test(amount);
}
