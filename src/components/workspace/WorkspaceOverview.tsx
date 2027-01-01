'use client';

import Link from 'next/link';
import { ArrowUpRight, CalendarDays, CheckCheck, Clock3, FileCheck2, Files, IndianRupee, ListChecks, MessageCircle, Plus, RefreshCw, Upload, Users, Video } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useWorkspaceData } from '@/hooks/use-workspace-data';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { filingStages, inr, stageIndex, type Overview } from '@/lib/workspace-overview';
import { Portrait } from '@/components/landing/Portraits';

const tables=['clients','tasks','payments','documents','tax_filings','workspace_deadlines','appointments','ca_profiles'];
const shortDate=(date:string,time=false)=>new Date(date).toLocaleString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata',...(time?{hour:'numeric',minute:'2-digit'}:{})});
type Tile={title:string;value:string|number;href:string;icon:LucideIcon};
type Item={id:string;label:string;detail:string;href:string;icon:LucideIcon};

function Records({title,href,items,empty,action,icon:Icon}:{title:string;href:string;items:Item[];empty:string;action:string;icon:LucideIcon}){
  return <section className="ws-panel">
    <div className="ws-panel-head"><h2>{title}</h2><Link href={href}>{action}<ArrowUpRight size={15}/></Link></div>
    {items.length ? <ul className="ws-list">{items.map(({id,href,label,detail,icon:Mark})=>
      <li key={id}><Link href={href}><span><Mark size={17}/></span><b>{label}</b><small>{detail}</small></Link></li>
    )}</ul> : <div className="ws-empty"><Icon aria-hidden size={24}/><p>{empty}</p></div>}
  </section>;
}

function FilingPanel({data}:{data:Overview}){
  const total=data.stages.reduce((sum,count)=>sum+count,0);
  const last=data.latestReturn;
  const step=last?stageIndex(last.status):-1;
  const pct=total?100*data.stages[3]/total:0;
  const href=data.practice?'/ca/income-tax':last?'/client/returns/'+last.id:'/client/tax-returns';
  return <section className="ws-panel">
    <div className="ws-panel-head"><h2>{data.practice?'Return pipeline':'Latest return'}</h2>
      <Link href={href}>{data.practice?'Tax work':'View return'+(last?'':'s')}<ArrowUpRight size={15}/></Link>
    </div>
    <div className="ws-pipeline">
      {data.practice?<div className="ws-ring" style={{background:'conic-gradient(var(--green) '+pct+'%, var(--line) 0)'}}>
        <div><strong>{total}</strong><small>{total===1?'return':'returns'}</small></div>
      </div>:<div className="ws-return"><FileCheck2 size={24}/><strong>{last?.form||'No return'}</strong>
        <small>{last?.year||'Awaiting a draft'}</small></div>}
      <ol>{filingStages.map((label,i)=><li key={label} data-active={data.practice||i<=step}>
        <i/>{label}<strong>{data.practice?data.stages[i]:i===step?'Current':i<step?<CheckCheck size={16}/>:''}</strong>
      </li>)}</ol>
    </div>
    {!data.practice && last && <div className="ws-summary"><span>Tax payable <b>{inr(last.tax)}</b></span><span>Refund <b>{inr(last.refund)}</b></span></div>}
  </section>;
}

export function WorkspaceOverview({practice}:{practice:boolean}){
  const {user}=useAuth();
  const {data,at,failed,refresh,refreshing}=useWorkspaceData<Overview>('/api/workspace/overview',tables);
  const root=practice?'/ca':'/client';
  const title=practice?'Practice overview':'My tax overview';
  const person=user?.name?.split(' ')[0];
  if(!data || data.practice!==practice) return <div className="ws-panel">
    <h1>{title}</h1>
    {failed||data ? <div role="alert" className="ws-empty">Your workspace could not be loaded.<button onClick={refresh} className="ws-primary">Try again</button></div>:
      <div role="status" className="ws-empty"><RefreshCw className="animate-spin"/>Loading workspace records…</div>}
  </div>;
  const tiles:Tile[]=[
    practice?{title:'Clients',value:data.clients,icon:Users,href:'/ca/clients'}:{title:'Returns',value:data.stages.reduce((a,b)=>a+b,0),icon:FileCheck2,href:'/client/tax-returns'},
    {title:'Open tasks',value:data.openTasks,icon:ListChecks,href:root+'/tasks'},
    {title:'Documents',value:data.documents,icon:Files,href:root+'/documents'},
    {title:practice?'Payments received':'Payments made',value:inr(data.collected),icon:IndianRupee,href:root+'/payments'},
  ];
  const schedule=practice?'/ca/appointments':'/client/meetings';
  const calendar=practice?'/ca/calendar':'/client/compliance';
  return <div className="ws-dashboard">
    <div className="ws-welcome">
      <div className="ws-person"><Portrait client={!practice}/></div>
      <div className="ws-welcome-copy">
        <p>{person?'Welcome, '+person:'Welcome'}</p>
        <h1>{title}</h1>
        <span>{practice ? data.practiceName||'Your CA practice' : data.practiceName?'Your CA · '+data.practiceName:'Connect with a CA to start a return.'}</span>
      </div>
      <div className="ws-actions">
        {practice?<><Link className="ws-primary" href="/ca/clients?action=new"><Plus/>Add client</Link>
          <Link href="/ca/income-tax?action=new"><FileCheck2/>Start ITR</Link></>:<>
          <Link className="ws-primary" href="/client/documents/upload"><Upload/>Upload files</Link>
          <Link href={data.practiceName?'/client/chat':'/client/find-ca'}><MessageCircle/>{data.practiceName?'Message CA':'Find a CA'}</Link></>}
        <Link href={root+'/calls'}><Video/>Consultations</Link>
      </div>
    </div>
    <div className="ws-update">
      <h2>At a glance</h2>
      <button type="button" disabled={refreshing} onClick={refresh} aria-label="Refresh workspace" title="Refresh workspace">
        <RefreshCw size={14} className={refreshing?'animate-spin':''}/>{refreshing?'Updating…':failed?'Retry refresh':'Updated '+new Date(at!).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})}
      </button>
    </div>
    {failed && <p role="alert" className="text-sm text-amber-600">Refresh failed. Showing your last successful update.</p>}
    <div className="ws-tiles">{tiles.map(({title,value,href,icon:Icon})=>
      <Link href={href} key={title}><div><Icon size={20}/><ArrowUpRight size={17}/></div><strong>{value}</strong><span>{title}</span></Link>)}</div>
    <div className="ws-board">
      <FilingPanel data={data}/>
      <Records title="Upcoming deadlines" href={calendar} action="Calendar" icon={CalendarDays}
        empty="No upcoming deadlines in your calendar."
        items={data.deadlines.map(d=>({id:d.id,label:d.title,detail:shortDate(d.due_date),href:calendar,icon:CalendarDays}))}/>
      <Records title="Open tasks" href={root+'/tasks'} action="View tasks" icon={ListChecks}
        empty="You have no open tasks."
        items={data.tasks.map(t=>({id:t.id,label:t.title,detail:t.due_date?shortDate(t.due_date):'No due date',href:root+'/tasks',icon:ListChecks}))}/>
      <Records title="Appointments" href={schedule} action="Schedule" icon={Video}
        empty="No upcoming consultations."
        items={data.meetings.map(m=>({id:m.id,label:m.title||'Consultation',detail:shortDate(m.start_time,true),href:schedule,icon:Video}))}/>
    </div>
    <section className="ws-panel">
      <div className="ws-panel-head"><h2>Recent activity</h2><Link href={root+'/chat'}>Messages<ArrowUpRight size={15}/></Link></div>
      {data.activity.length?<ul className="ws-list">{data.activity.map(a=>
        <li key={a.kind+a.id}><Link href={root+(a.kind==='document'?'/documents':a.kind==='payment'?'/payments':practice?'/income-tax':'/tax-returns')}>
          <span><Clock3 size={17}/></span><b>{a.title}</b><small>{shortDate(a.date,true)}</small></Link></li>)}</ul>:
          <p className="text-sm text-muted-foreground">New documents, return updates and payments will appear here.</p>}
    </section>
  </div>;
}
