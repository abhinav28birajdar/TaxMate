import { NextRequest, NextResponse } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { InvoicePDF } from '@/components/invoices/invoice-pdf';
import { GET as getInvoice } from '../[id]/route';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const id = z.string().uuid().safeParse(request.nextUrl.searchParams.get('invoiceId'));
  if (!id.success) return NextResponse.json({ error: 'A valid invoice ID is required' }, { status: 400 });
  const response = await getInvoice(request, { params: Promise.resolve({ id: id.data }) });
  if (!response.ok) return response;

  try {
    const { invoice } = await response.json();
    const pdf = await renderToBuffer(InvoicePDF({
      invoice: {
        invoiceNumber: invoice.invoice_number,
        invoiceDate: invoice.invoice_date || invoice.issue_date || invoice.created_at,
        dueDate: invoice.due_date,
        status: invoice.status,
        fromName: invoice.firm_name,
        fromGstin: invoice.ca_gstin,
        toName: invoice.client_name,
        toEmail: invoice.client_email,
        notes: invoice.notes,
        templateColor: '#4d7c0f',
        taxAmount: Number(invoice.tax_amount || 0),
        discountAmount: Number(invoice.discount_amount || 0),
        totalAmount: Number(invoice.total_amount || invoice.amount || 0),
        paidAmount: Number(invoice.paid_amount || 0),
        lineItems: invoice.items.map((item: Record<string, unknown>, index: number) => ({
          id: index,
          description: item.description,
          quantity: Number(item.quantity ?? 1),
          rate: Number(item.unitPrice ?? item.unit_price ?? item.rate ?? 0),
          taxRate: Number(item.taxRate ?? item.tax_rate ?? 0),
          amount: Number(item.amount ?? item.total ?? 0),
        })),
      },
    }));
    const basename = String(invoice.invoice_number || id.data).replace(/[^a-zA-Z0-9_-]/g, '_');
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${basename}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Invoice PDF generation failed:', error);
    return NextResponse.json({ error: 'Unable to generate invoice PDF' }, { status: 500 });
  }
}
