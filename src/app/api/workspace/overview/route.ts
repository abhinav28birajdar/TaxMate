import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, getResolvedClientIdsForUser } from '@/lib/api/server-auth';
import { getServiceClient } from '@/lib/backend/supabase';
import { inr, summarizeFilings, type Overview } from '@/lib/workspace-overview';

export const dynamic = 'force-dynamic';

type Page<T> = {data:T[]|null;error:unknown};
async function pages<T>(read:(start:number,end:number)=>PromiseLike<Page<T>>) {
  const rows:T[]=[];
  for(let start=0;;start+=500){
    const {data,error}=await read(start,start+499);
    if(error || !data) throw Error('Overview unavailable');
    rows.push(...data);
    if(data.length<500) return rows;
  }
}

export async function GET(request:NextRequest){
  const auth=await getSessionUser(request);
  if(!auth) return NextResponse.json({error:'Sign in to view your workspace.'},{status:401});
  if(!['CLIENT','STAFF','CA'].includes(auth.role)) return NextResponse.json({error:'Workspace unavailable.'},{status:403});
  try {
    const id=auth.userId;
    const practice=auth.role!=='CLIENT';
    const db=getServiceClient();
    const ids=practice ? [] : await getResolvedClientIdsForUser(id);
    const now=new Date();
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
    const roster=db.from('clients').select('assigned_ca_id',{count:'exact'}).limit(1);
    const tasks=db.from('tasks').select('id,title,due_date',{count:'exact'})
      .not('status','in','(DONE,CANCELLED,COMPLETED)').order('due_date',{nullsFirst:false}).limit(5);
    const documents=db.from('documents').select('id,file_name,name,created_at',{count:'exact'})
      .neq('status','deleted').order('created_at',{ascending:false}).limit(5);
    const deadlines=db.from('workspace_deadlines').select('id,title,due_date')
      .gte('due_date',today).or('status.is.null,status.not.in.(completed,cancelled,done)').order('due_date').limit(4);
    const meetings=db.from('appointments').select('id,title,start_time,status')
      .eq(practice?'ca_id':'client_id',id).gte('end_time',now.toISOString())
      .not('status','in','(CANCELLED,COMPLETED)').order('start_time').limit(3);
    const [rosterResult,taskResult,docResult,dateResult,meetingResult,filings,payments]=await Promise.all([
      practice?roster.eq('assigned_ca_id',id):roster.eq('portal_user_id',id).order('updated_at',{ascending:false}),
      practice?tasks.or('ca_id.eq.'+id+',assigned_to.eq.'+id):tasks.in('client_id',ids),
      documents.or(practice?'and(ca_id.eq.'+id+',is_shared_with_ca.not.is.false),user_id.eq.'+id+',uploaded_by.eq.'+id:
        'user_id.eq.'+id+',uploaded_by.eq.'+id+',client_id.in.('+ids.join(',')+')'),
      practice?deadlines.or('ca_id.eq.'+id+',client_id.eq.'+id):deadlines.in('client_id',ids),
      meetings,
      pages((start,end)=>{
        const query=db.from('tax_filings').select('id,financial_year,assessment_year,filing_type,status,tax_payable,refund_due,updated_at')
          .in('filing_type',['ITR_1','ITR_2','ITR_3','ITR_4','OTHER']).neq('status','CANCELLED')
          .order('updated_at',{ascending:false}).order('id').range(start,end);
        return practice?query.eq('ca_id',id):query.in('client_id',ids);
      }),
      pages((start,end)=>{
        const query=db.from('payments').select('id,amount,created_at').in('status',['SUCCESS','COMPLETED'])
          .order('created_at',{ascending:false}).order('id').range(start,end);
        return practice?query.eq('ca_id',id):query.in('client_id',ids);
      })
    ]);
    if([rosterResult,taskResult,docResult,dateResult,meetingResult].some(x=>x.error)) throw Error('Overview unavailable');
    const caId=practice?id:rosterResult.data?.[0]?.assigned_ca_id;
    const profile=caId ? await db.from('ca_profiles').select('firm_name').eq('user_id',caId).maybeSingle():null;
    const ca=caId && !profile?.data?.firm_name ? await db.from('users').select('name').eq('role','CA').eq('id',caId).maybeSingle():null;
    const latest=filings[0];
    const activity:Overview['activity']=[
      ...(docResult.data||[]).map(d=>({id:d.id,kind:'document' as const,title:d.file_name||d.name||'Uploaded document',date:d.created_at})),
      ...filings.slice(0,5).map(f=>({id:f.id,kind:'return' as const,title:f.filing_type.replace('_','-')+' · '+f.status.replaceAll('_',' ').toLowerCase(),date:f.updated_at})),
      ...payments.slice(0,5).map(p=>({id:p.id,kind:'payment' as const,title:inr(Number(p.amount))+(practice?' received':' paid'),date:p.created_at})),
    ];
    const overview:Overview={
      practice,practiceName:profile?.data?.firm_name||ca?.data?.name||null,
      clients:rosterResult.count??0,documents:docResult.count??0,openTasks:taskResult.count??0,
      collected:payments.reduce((sum,p)=>sum+Math.round(Number(p.amount)*100),0)/100,
      stages:summarizeFilings(filings),
      latestReturn:latest?{id:latest.id,year:latest.assessment_year||latest.financial_year,form:latest.filing_type.replace('_','-'),
        status:latest.status,tax:latest.tax_payable,refund:latest.refund_due}:null,
      deadlines:dateResult.data||[],tasks:taskResult.data||[],
      meetings:meetingResult.data||[],
      activity:activity.filter(x=>x.date).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5)
    };
    return NextResponse.json(overview,{headers:{'Cache-Control':'private, no-store'}});
  } catch {
    return NextResponse.json({error:'Could not load workspace records. Please retry.'},{status:503});
  }
}
