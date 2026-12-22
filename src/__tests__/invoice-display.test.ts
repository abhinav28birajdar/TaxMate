import { invoiceBreakdown, escapeHtml } from '@/lib/invoice-display';

describe('Invoice exports', () => {
  it('preserves zero tax', () => {
    expect(invoiceBreakdown(118, 0)).toEqual({ subtotal: 118, taxAmount: 0 });
  });

  it('uses the recorded amount down to the paise', () => {
    expect(invoiceBreakdown(100.10, 5.05)).toEqual({ subtotal: 95.05, taxAmount: 5.05 });
  });

  it('keeps user-entered markup out of downloaded documents', () => {
    expect(escapeHtml('<b>"A&B"</b>')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
  });
});
