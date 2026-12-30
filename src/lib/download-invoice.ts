export async function downloadInvoice(id: string, invoiceNumber: string) {
  const response = await fetch(`/api/invoices/pdf?invoiceId=${encodeURIComponent(id)}`);
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || 'Unable to download invoice PDF');
  }

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `${invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
