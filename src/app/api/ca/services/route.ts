import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

const input = z.object({
  title: z.string().trim().min(2).max(140),
  category: z.string().trim().min(1).max(80),
  price: z.number().finite().min(0).max(999999999).multipleOf(0.01),
  turnaround_days: z.number().int().min(1).max(365),
  is_active: z.boolean(),
});
const fields='id,title,category,price,turnaround_days,is_active,updated_at';
const fail=(error:string,status:number)=>NextResponse.json({error},{status});

async function handle(request: NextRequest) {
  const actor=await getSessionUser(request);
  if (!actor) return fail('Please sign in.',401);
  if (actor.role!=='CA') return fail('Only a CA can manage this catalogue.',403);
  const db=getServiceClient();
  if(request.method==='GET'){
    const {data,error}=await db.from('ca_services').select(fields).eq('ca_id',actor.userId).order('created_at');
    if(error) return fail('Could not load services.',503);
    return NextResponse.json({services:data},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(request.headers.get('sec-fetch-site')==='cross-site')return fail('Forbidden',403);
  const body=await request.json().catch(()=>null);
  const id=z.string().uuid().safeParse(body?.id);
  if(request.method!=='POST' && !id.success) return fail('Choose a service.',400);
  const service=input.safeParse(body);
  if(request.method!=='DELETE' && !service.success) return fail('Check the service name, category, price and turnaround.',400);
  const query=request.method==='POST'
    ? db.from('ca_services').insert({...service.data, ca_id:actor.userId, service_code:randomUUID()})
    : (request.method==='PATCH' ? db.from('ca_services').update(service.data!) : db.from('ca_services').delete())
        .eq('id',id.data).eq('ca_id',actor.userId);
  const {data,error}=await query.select(fields).maybeSingle();
  if(error) return fail('The change could not be saved.',503);
  if(!data) return fail('Service not found.',404);
  return NextResponse.json({service:data},{status:request.method==='POST'?201:200});
}

export const GET=handle;
export const POST=handle;
export const PATCH=handle;
export const DELETE=handle;
