import Papa from 'papaparse';
import { z } from 'zod';
import { csvColumns, gstin, maxCsvLength, monetaryFields, type InvoiceRow, type ReconciliationItem } from './reconciliation-types';

const maxRows = 1000;
const valueSchema = z.string().trim().regex(/^-?(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/);
const invoiceSchema = z.object({
  supplier_gstin: gstin,
  invoice_number: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9/-]*$/),
  invoice_date: z.string().trim().date(),
  taxable_value: valueSchema,
  igst: valueSchema,
  cgst: valueSchema,
  sgst: valueSchema,
  cess: valueSchema,
});

export class ReconciliationInputError extends Error {}

function parseInvoices(source: string, name: string) {
  if (source.length > maxCsvLength) throw new ReconciliationInputError(name + ' exceeds the file limit.');
  const parsed = Papa.parse<InvoiceRow>(source, {
    header: true, delimiter: ',', skipEmptyLines: 'greedy', preview: maxRows + 1,
    transformHeader: header => header.trim().toLowerCase(),
  });
  if (parsed.errors.length) throw new ReconciliationInputError(name + ' has invalid CSV rows. Check delimiters and columns.');
  if (parsed.data.length > maxRows) throw new ReconciliationInputError(name + ' exceeds 1,000 invoice rows.');
  const fields = parsed.meta.fields ?? [];
  if (fields.length !== csvColumns.length || csvColumns.some(column => !fields.includes(column))) {
    throw new ReconciliationInputError(name + ' must use the TaxMate template headers.');
  }
  return parsed.data.map((value, index) => {
    const row = invoiceSchema.safeParse(value);
    if (!row.success) throw new ReconciliationInputError(
      name + ' record ' + (index + 1) + ' has an invalid ' + row.error.issues[0].path.join('.') + '.',
    );
    return row.data;
  });
}

function paise(value: string) {
  const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  const absolute = BigInt(whole + fraction.padEnd(2, '0'));
  return value.startsWith('-') ? -absolute : absolute;
}

export function reconcileGstInvoices(purchaseCsv: string, gstr2bCsv: string): ReconciliationItem[] {
  const purchase = parseInvoices(purchaseCsv, 'Purchase register');
  const gstr2b = parseInvoices(gstr2bCsv, 'GSTR-2B');
  if (!purchase.length && !gstr2b.length) throw new ReconciliationInputError('Add at least one invoice row.');
  const groups = new Map<string, {
    supplierGstin: string; invoiceNumber: string; purchase: InvoiceRow[]; gstr2b: InvoiceRow[];
  }>();
  for (const [source, rows] of [['purchase', purchase], ['gstr2b', gstr2b]] as const) {
    for (const row of rows) {
      const invoiceNumber = row.invoice_number.toUpperCase();
      const key = row.supplier_gstin + ':' + invoiceNumber;
      const group = groups.get(key) ?? { supplierGstin: row.supplier_gstin, invoiceNumber, purchase: [], gstr2b: [] };
      group[source].push(row);
      groups.set(key, group);
    }
  }
  return Array.from(groups.values(), (group, index) => {
    const [book] = group.purchase;
    const [portal] = group.gstr2b;
    const differences: string[] = [];
    let outcome: ReconciliationItem['outcome'];
    if (group.purchase.length > 1 || group.gstr2b.length > 1) outcome = 'duplicate';
    else if (!book) outcome = 'gstr2b_only';
    else if (!portal) outcome = 'purchase_only';
    else {
      if (book.invoice_date !== portal.invoice_date) differences.push('invoice_date');
      for (const field of monetaryFields) {
        if (paise(book[field]) !== paise(portal[field])) differences.push(field);
      }
      outcome = differences.length ? 'mismatch' : 'matched';
    }
    return { ...group, index, outcome, differences };
  });
}
