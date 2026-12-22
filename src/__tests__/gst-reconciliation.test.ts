import { reconcileGstInvoices } from '@/lib/gst/reconcile';
import { csvColumns } from '@/lib/gst/reconciliation-types';

const headers = csvColumns.join(',');
const supplier = '27ABCDE1234F1Z5';
const csv = (...rows: string[]) => [headers, ...rows].join('\n');
const invoice = (number: string, taxable = '100.10', date = '2026-12-01') =>
  [supplier, number, date, taxable, '0', '9.00', '9', '0'].join(',');

describe('GST reconciliation', () => {
  it('compares paise and normalized invoice references deterministically', () => {
    const result = reconcileGstInvoices(
      csv(invoice('abc-1'), invoice('2'), invoice('3')),
      csv(invoice('ABC-1', '100.1'), invoice('2', '100.11', '2026-12-03'), invoice('4')),
    );
    expect(result.map(item => item.outcome)).toEqual(['matched', 'mismatch', 'purchase_only', 'gstr2b_only']);
    expect(result[1].differences).toEqual(['invoice_date', 'taxable_value']);
  });

  it('keeps duplicate invoices out of exact matches', () => {
    const result = reconcileGstInvoices(csv(invoice('A'), invoice('a')), csv(invoice('A')));
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ outcome: 'duplicate', purchase: [{ invoice_number: 'A' }, { invoice_number: 'a' }] });
  });

  it('rejects invalid dates, rounded-scale input and incomplete headers', () => {
    expect(() => reconcileGstInvoices(csv(invoice('X', '1.234')), csv())).toThrow('invalid taxable_value');
    expect(() => reconcileGstInvoices(csv(invoice('X', '1', '2026-02-30')), csv())).toThrow('invalid invoice_date');
    expect(() => reconcileGstInvoices('not,a,template', csv())).toThrow('template headers');
  });
});
