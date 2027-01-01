'use client';

import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { useWorkspaceData } from '@/hooks/use-workspace-data';

type Deadline={id:string;title:string;description:string;due_date:string;status:string;compliance_type:string};

export default function ClientCompliancePage(){
  const {data,failed,refresh}=useWorkspaceData<{data:Deadline[]}>('/api/compliance/deadlines',['workspace_deadlines']);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const closed=(d:Deadline)=>['completed','cancelled','done'].includes(d.status?.toLowerCase());
  return <div className="space-y-6">
    <div className="ws-page-heading"><div><h1>Compliance calendar</h1><p>Deadlines shared with your practice, ordered by due date.</p></div>
      <Link className="ws-primary" href="/client/tasks">View tasks</Link>
    </div>
    {failed&&<button role="alert" onClick={refresh}>Couldn't load current deadlines. Retry</button>}
    {!data&&!failed&&<p role="status">Loading deadlines…</p>}
    {data?.data.length===0&&<section className="ws-panel ws-empty"><CalendarDays/><h2>No deadlines yet</h2><p>Dates added by your CA will appear here.</p></section>}
    {data&&['Upcoming','Past due','Closed'].map((label,i)=>{
      const rows=data.data.filter(d=>(closed(d)?2:d.due_date<today?1:0)===i);
      return !!rows.length&&<section className="ws-panel" key={label}>
        <div className="ws-panel-head"><h2>{label} · {rows.length}</h2></div>
        {rows.map(d=><div className="flex flex-wrap gap-3 border-t py-4" key={d.id}>
          <CalendarDays className="text-primary" size={19}/><div className="min-w-0 flex-1 break-words">
            <strong>{d.title}</strong><p className="text-sm text-muted-foreground">{d.description||d.compliance_type}</p>
          </div>
          <time className="text-sm font-semibold" dateTime={d.due_date}>{new Date(d.due_date).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'})}</time>
        </div>)}
      </section>;
    })}
  </div>;
}
