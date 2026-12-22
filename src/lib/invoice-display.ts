export function invoiceBreakdown(total: number, recordedTax: number) {
  const totalPaise = Math.round(total * 100);
  const taxPaise = Math.round(recordedTax * 100);
  return { subtotal: (totalPaise - taxPaise) / 100, taxAmount: taxPaise / 100 };
}

export function escapeHtml(value: string) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
