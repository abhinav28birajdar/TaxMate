import { NextRequest, NextResponse } from 'next/server';
import { getResolvedClientIdsForUser, getSessionUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';

export async function GET(request: NextRequest) {
  const actor = await getSessionUser(request);
  if (!actor) return NextResponse.json({error:'Sign in first.'},{status:401});
  if (!actor.isCAOrStaff && actor.role!=='CLIENT') return NextResponse.json({error:'Forbidden'},{status:403});
  const ids=actor.role==='CLIENT'?await getResolvedClientIdsForUser(actor.userId):null;
  const db=getServiceClient();
  async function group(table:string) {
    const counts:Record<string,number>={};
    let total=0;
    for(let offset=0;;offset+=500){
      let query=db.from(table).select('id,status',{count:'exact'}).order('id').range(offset,offset+499);
      query=ids?query.in('client_id',ids):query.eq('ca_id',actor!.userId);
      const {data,error,count}=await query;
      if(error||!data)throw new Error('Report unavailable');
      for(const row of data){
        const label=String(row.status||'Unspecified').replaceAll('_',' ').toLowerCase();
        counts[label]=(counts[label]||0)+1;
      }
      total+=data.length;
      if(!data.length || total>=(count??0))break;
    }
    return {table,total,counts};
  }
  try{
    const groups=await Promise.all(['tax_filings','tasks','invoices','payments'].map(group));
    return NextResponse.json({groups},{headers:{'Cache-Control':'private, no-store'}});
  }catch{return NextResponse.json({error:'Reports unavailable.'},{status:503});}
}
