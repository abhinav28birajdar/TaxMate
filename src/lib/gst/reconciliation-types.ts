import { z } from 'zod';

export const csvColumns = ['supplier_gstin', 'invoice_number', 'invoice_date', 'taxable_value', 'igst', 'cgst', 'sgst', 'cess'] as const;
export const monetaryFields = ['taxable_value', 'igst', 'cgst', 'sgst', 'cess'] as const;
export const outcomes = ['matched', 'mismatch', 'purchase_only', 'gstr2b_only', 'duplicate'] as const;
export const maxCsvLength = 500_000;
export const gstin = z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/);

export type Outcome = typeof outcomes[number];
export type InvoiceRow = Record<typeof csvColumns[number], string>;

export interface ReconciliationItem {
  index: number;
  supplierGstin: string;
  invoiceNumber: string;
  outcome: Outcome;
  purchase: InvoiceRow[];
  gstr2b: InvoiceRow[];
  differences: string[];
}

export interface ReconciliationSummary {
  id: string;
  client_id: string;
  period: string;
  recipient_gstin: string;
  counts: Record<Outcome, number>;
  created_at: string;
}

export interface Review {
  item_index: number;
  decision: 'accepted' | 'investigate';
  note: string;
  updated_at: string;
}
