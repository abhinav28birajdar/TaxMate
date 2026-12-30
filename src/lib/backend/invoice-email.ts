import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from './supabase';
import { rateLimit } from './rate-limit';

function fail(error:string,status:number) {
  return NextResponse.json({success:false,error},{status});
}

export async function deliverInvoice(request:NextRequest, reminder:boolean) {
  const actor=await getSessionUser(request);
  if (!actor) return fail('Sign in first.',401);
  if (!actor.isAdmin && !actor.isCAOrStaff) return fail('Forbidden',403);
  const {invoiceId}=await request.json().catch(()=>null) || {};
  if (typeof invoiceId!=='string' || !/^[a-f0-9-]{36}$/i.test(invoiceId)) return fail('Invoice ID is required.',400);
  if (!rateLimit('invoice-mail:'+actor.userId,10,60000)) return fail('Try again in a minute.',429);
  const db=getServiceClient();
  const {data:invoice,error}=await db.from('invoices').select('id,client_id,ca_id,status').eq('id',invoiceId).maybeSingle();
  if (error) return fail('Unable to check this invoice.',503);
  if (!invoice || (!actor.isAdmin && invoice.ca_id!==actor.userId)) return fail('Invoice not found.',404);
  if (reminder ? !['SENT','VIEWED','PARTIALLY_PAID','OVERDUE'].includes(invoice.status) : invoice.status!=='DRAFT')
    return fail('This invoice is not eligible for that email.',409);
  const {RESEND_FROM_EMAIL:from, RESEND_API_KEY:key}=process.env;
  if (!key || !from || /placeholder|mock/i.test(key)) return fail('Email delivery has not been configured.',503);

  // Resolve the recipient from the saved relationship, never from the request.
  const {data:contact,error:contactError}=await db.from('clients')
    .select('email,portal_user_id').eq('assigned_ca_id',invoice.ca_id).eq('id',invoice.client_id).maybeSingle();
  if (contactError) return fail('Unable to check the client.',503);
  const userId=contact?.portal_user_id || (!contact && invoice.client_id);
  const user=userId ? (await db.from('users').select('email').eq('id',userId).eq('role','CLIENT').eq('email_verified',true).maybeSingle()).data : null;
  const recipient=user?.email || contact?.email;
  if (!recipient || !/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(recipient)) return fail('Check the saved client email.',422);
  const title=reminder ? 'Payment reminder' : 'New invoice';
  const message=reminder ? 'An invoice is awaiting payment. Sign in to TaxMate to review it.' : 'Your CA has issued an invoice. Sign in to TaxMate to review it.';
  const windowKey=reminder?new Date().toISOString().slice(0,10):'issue';
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+key, 'Content-Type':'application/json', 'Idempotency-Key':'invoice/'+invoice.id+'/'+windowKey},
      body:JSON.stringify({from,to:[recipient],subject:'TaxMate • '+title,text:message}),
    });
    if (!result.ok || !(await result.json()).id) return fail('The provider rejected this email.',502);
  } catch { return fail('Email provider unavailable.',502); }
  if (!reminder) {
    const update=await db.from('invoices').update({status:'SENT',updated_at:new Date().toISOString()})
      .eq('id',invoice.id).eq('status','DRAFT').select('id').maybeSingle();
    if (!update.data) return fail('Email accepted. Refresh the invoice to check its status.',409);
  }
  if(user?.email) {
    const {error}=await db.from('notifications').insert({user_id:userId,title,message,type:reminder?'PAYMENT_REMINDER':'INVOICE_GENERATED',is_read:false});
    if(error) console.warn('Invoice email accepted but account notification failed.');
  }
  return NextResponse.json({success:true,invoiceId,message:'Email accepted for delivery.'});
}
