import { z } from 'zod';

export const accountTypes = ['asset', 'liability', 'equity', 'income', 'expense'] as const;

export interface AccountBalance {
  id: string;
  code: string | null;
  name: string;
  account_type: typeof accountTypes[number] | 'uncategorized';
  debit: string;
  credit: string;
  opening: string;
}

export function indiaDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
  }).formatToParts();
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return [value('year'), value('month'), value('day')].join('-');
}

export const entryDate = z.string().regex(/^[1-9]\d{3}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, 'Use a valid date.');

export const voucherInput = z.object({
  requestId: z.string().uuid().optional(),
  date: entryDate.default(indiaDate),
  description: z.string().trim().min(3).max(500),
  debitAccount: z.string().trim().min(1).max(160),
  creditAccount: z.string().trim().min(1).max(160),
  amount: z.union([z.string(), z.number().finite()]).transform(String)
    .pipe(z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/))
    .refine(value => /[1-9]/.test(value)),
  status: z.enum(['draft', 'posted']).default('draft'),
}).refine(value => value.debitAccount !== value.creditAccount, 'Select different debit and credit accounts.');

export const accountInput = z.object({
  code: z.string().trim().min(1).max(24),
  name: z.string().trim().min(1).max(160),
  accountType: z.enum(accountTypes),
});
