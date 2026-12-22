'use client';

import { PaymentMethods } from "@/components/payments/PaymentMethods";
import { escapeHtml, invoiceBreakdown } from '@/lib/invoice-display';
import React, { useCallback, useEffect, useState, Suspense } from 'react';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  FileText,
  Download,
  CreditCard,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

interface PortalInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  status: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  notes?: string;
}

function downloadGstStatement(inv: PortalInvoice, customerName: string, customerEmail: string) {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Invoice ${escapeHtml(inv.invoice_number)}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #111; max-width: 720px; margin: 40px auto; padding: 24px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #059669; padding-bottom: 16px; margin-bottom: 24px; }
  .badge { color: #059669; font-weight: 700; text-transform: uppercase; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; }
  th, td { border-bottom: 1px solid #ddd; padding: 10px 8px; text-align: left; font-size: 14px; }
  .right { text-align: right; }
  .total { font-weight: 800; font-size: 16px; }
</style></head>
<body>
  <div class="header">
    <div>
      <div class="badge">TaxMate Financial &amp; CA Services</div>
      <h1>Tax Invoice</h1>
    </div>
    <div class="right">
      <p><strong>Invoice No:</strong> ${escapeHtml(inv.invoice_number)}</p>
      <p><strong>Issued Date:</strong> ${escapeHtml(inv.invoice_date)}</p>
      <p><strong>Due Date:</strong> ${escapeHtml(inv.due_date)}</p>
      <p><strong>Status:</strong> ${escapeHtml(inv.status.toUpperCase())}</p>
    </div>
  </div>
  <p><strong>Billed To:</strong> ${escapeHtml(customerName)} (${escapeHtml(customerEmail)})</p>
  <table>
    <thead><tr><th>Description</th><th class="right">Amount (INR)</th></tr></thead>
    <tbody>
      <tr><td>${escapeHtml(inv.notes || 'Professional Tax Consultancy Services')}</td><td class="right">Rs. ${inv.subtotal.toFixed(2)}</td></tr>
      <tr><td>Recorded tax</td><td class="right">Rs. ${inv.tax_amount.toFixed(2)}</td></tr>
      <tr class="total"><td>Total Amount</td><td class="right">Rs. ${inv.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td></tr>
    </tbody>
  </table>
</body></html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${inv.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_')}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast.success(`Downloaded invoice statement for ${inv.invoice_number}`);
}

function InvoicesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [invoices, setInvoices] = useState<PortalInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'unpaid' | 'paid'>('all');

  const [selectedInvoice, setSelectedInvoice] = useState<PortalInvoice | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/payments?limit=50', { credentials: 'include' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || json.error || 'Failed to fetch invoices');
      }

      const rawInvoices: any[] = json.data?.invoices || [];
      const mapped: PortalInvoice[] = rawInvoices.map((inv) => {
        const total = Number(inv.totalAmount ?? inv.amount ?? 0);
        const explicitTax = Number(inv.taxAmount ?? inv.metadata?.taxAmount ?? 0);
        const { subtotal, taxAmount } = invoiceBreakdown(total, explicitTax);

        return {
          id: inv.id,
          invoice_number: inv.invoiceNumber || `INV-${String(inv.id).slice(0, 8).toUpperCase()}`,
          invoice_date: (inv.issuedAt || inv.createdAt || '').split('T')[0] || 'N/A',
          due_date: inv.dueDate ? String(inv.dueDate).split('T')[0] : 'Upon receipt',
          status: String(inv.status || 'PENDING').toLowerCase(),
          subtotal,
          tax_amount: taxAmount,
          total_amount: total,
          notes: inv.description || 'Professional Tax Consultancy Services',
        };
      });

      setInvoices(mapped);
    } catch (err: any) {
      toast.error(err.message || 'Unable to load invoices from server');
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadInvoices();
    } else {
      setLoading(false);
    }
  }, [user, loadInvoices]);

  useEffect(() => {
    const payId = searchParams.get('pay');
    if (payId && invoices.length > 0) {
      const match = invoices.find((i) => i.id === payId);
      if (match && match.status !== 'paid') {
        setSelectedInvoice(match);
        setDetailsOpen(true);
      }
    }
  }, [searchParams, invoices]);

  const showInvoiceDetails = (invoice: PortalInvoice) => {
    setSelectedInvoice(invoice);
    setDetailsOpen(true);
  };


  const getStatusStyle = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
        return 'bg-emerald-950 text-emerald-500 border-emerald-600/30';
      case 'overdue':
        return 'bg-red-950/50 text-red-500 border-red-900/30';
      default:
        return 'bg-card text-muted-foreground border-slate-700/50';
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (activeTab === 'unpaid') return inv.status !== 'paid' && inv.status !== 'cancelled';
    if (activeTab === 'paid') return inv.status === 'paid';
    return true;
  });

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-t-emerald-500 border-emerald-600/10 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-500">
            Billing Console
          </span>
          <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight italic mt-1 text-foreground">
            Invoices & Billing
          </h1>
          <p className="text-xs text-muted-foreground mt-2 font-bold uppercase tracking-wide">
            Review invoices and download statements
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadInvoices}
          className="border-border text-muted-foreground hover:bg-muted rounded-none self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 mr-2" />
          Sync Ledger
        </Button>
      </div>

      <div className="flex border-b border-border">
        {(['all', 'unpaid', 'paid'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-3 px-6 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all ${
              activeTab === tab
                ? 'border-emerald-500 text-emerald-500'
                : 'border-transparent text-slate-500 hover:text-muted-foreground'
            }`}
          >
            {tab === 'all' ? 'All Accounts' : tab === 'unpaid' ? 'Outstanding Due' : 'Settled Log'}
          </button>
        ))}
      </div>

      <Card className="bg-card border-border rounded-none">
        <CardHeader className="border-b border-border pb-4">
          <CardTitle className="text-xs font-black uppercase tracking-widest text-foreground">
            Invoices Inventory
          </CardTitle>
          <CardDescription className="text-[9px] uppercase tracking-wider text-slate-500">
            Authorized list of invoices from CA operations
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {filteredInvoices.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-[10px] font-bold uppercase tracking-widest italic">
              No billing records found in this view.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-background border border-border hover:border-slate-700 transition-colors gap-4 rounded-none"
                >
                  <div className="flex items-start gap-4">
                    <div className="p-2.5 bg-card border border-border text-emerald-500 rounded-none">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-foreground font-mono">
                          {inv.invoice_number}
                        </span>
                        <span
                          className={`text-[8px] font-black uppercase tracking-widest border px-2 py-0.5 ${getStatusStyle(
                            inv.status
                          )}`}
                        >
                          {inv.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                        <span>DATE: {inv.invoice_date}</span>
                        <span>•</span>
                        <span>DUE: {inv.due_date}</span>
                      </div>
                      {inv.notes && (
                        <p className="text-[10px] text-muted-foreground font-medium italic pt-1">
                          {inv.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end md:self-center">
                    <div className="text-right space-y-0.5">
                      <p className="text-xs font-bold text-slate-500 uppercase tracking-widest text-[9px]">
                        Total Invoice
                      </p>
                      <p className="text-sm font-black text-foreground font-mono">
                        ₹{Number(inv.total_amount).toLocaleString('en-IN')}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="w-9 h-9 rounded-none border border-border text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          downloadGstStatement(
                            inv,
                            user?.name || user?.email || 'TaxMate Client',
                            user?.email || ''
                          )
                        }
                        title="Download invoice statement"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </Button>

                      {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest text-[9px] px-4 h-9 rounded-none flex items-center gap-1.5"
                          onClick={() => showInvoiceDetails(inv)}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          View details
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="bg-card border border-border text-foreground rounded-none max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-border pb-4">
            <DialogTitle className="text-xs font-black uppercase tracking-[0.2em] italic text-emerald-500">
              Invoice details
            </DialogTitle>
            <DialogDescription className="text-[9px] uppercase tracking-wider text-slate-500">
              Review your invoice and payment options
            </DialogDescription>
          </DialogHeader>

          {selectedInvoice && (
            <div className="py-6 space-y-6">
                  <div className="p-4 bg-background border border-border space-y-4">
                    <div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      <span>Invoice Reference</span>
                      <span className="font-mono text-foreground">{selectedInvoice.invoice_number}</span>
                    </div>
                    <div className="h-px bg-muted" />
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                        <span>Subtotal Consultancy</span>
                        <span className="font-mono text-foreground">
                          ₹{Number(selectedInvoice.subtotal).toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                        <span>Recorded tax</span>
                        <span className="font-mono text-foreground">
                          ₹{Number(selectedInvoice.tax_amount).toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <div className="h-px bg-muted" />
                    <div className="flex justify-between items-center text-xs font-black uppercase tracking-widest text-foreground">
                      <span>Invoice total</span>
                      <span className="font-mono text-emerald-500 text-sm">
                        ₹{Number(selectedInvoice.total_amount).toFixed(2)}
                      </span>
                    </div>
              </div>
              <PaymentMethods />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ClientInvoices() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60vh] items-center justify-center">
          <div className="w-8 h-8 border-2 border-t-emerald-500 border-emerald-600/10 animate-spin" />
        </div>
      }
    >
      <InvoicesContent />
    </Suspense>
  );
}
