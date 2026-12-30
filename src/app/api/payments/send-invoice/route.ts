import { NextRequest } from 'next/server';
import { deliverInvoice } from '@/lib/backend/invoice-email';

export function POST(request: NextRequest) {
  return deliverInvoice(request, false);
}
