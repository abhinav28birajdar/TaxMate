'use client';

import {useCallback, useEffect, useState} from 'react';
import {BarChart3, Download} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {useWorkspaceRefresh} from '@/hooks/use-workspace-refresh';

type Report = {table:string;total:number;counts:Record<string,number>};
const labels:Record<string,string>={tax_filings:'Tax returns',tasks:'Tasks',invoices:'Invoices',payments:'Payments'};

export function UnifiedAnalyticsReports({portal}:{portal:'ca'|'customer'}){
  const [report,setReport]=useState<Report[]>();
  const [failed,setFailed]=useState(false);
  const load=useCallback(async()=>{
    try {
      const response=await fetch('/api/reports/summary',{cache:'no-store'});
      if(!response.ok)throw new Error();
      setReport((await response.json()).groups);
      setFailed(false);
    } catch {setFailed(true);}
  },[]);
  useEffect(()=>{void load();},[load]);
  useWorkspaceRefresh(Object.keys(labels),load);
  function exportReport(){
    if(!report)return;
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download='TaxMate-report-'+new Date().toISOString().slice(0,10)+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <section className="mx-auto max-w-6xl space-y-7">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight"><BarChart3 className="text-emerald-500"/>{portal==='ca'?'Practice reports':'My tax reports'}</h1>
        <p className="mt-2 text-sm text-muted-foreground">All recorded activity grouped by status. Each count represents one record.</p>
      </div>
      <Button disabled={!report||failed} onClick={exportReport} className="gap-2 bg-emerald-700 text-white"><Download size={16}/>Export JSON</Button>
    </header>
    {failed?<p role="alert">Reports could not be loaded. <button onClick={load} className="underline">Retry</button></p>:!report?<p>Loading reports…</p>:<div className="grid gap-5 md:grid-cols-2">
      {report.map(({table,total,counts})=><article key={table} className="rounded-2xl border border-border bg-card p-6">
        <h2 className="flex items-center justify-between text-lg font-semibold">{labels[table]}<span className="text-2xl tabular-nums">{total}</span></h2>
        {total===0?<p className="mt-5 text-sm text-muted-foreground">No records yet.</p>:Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([status,n])=>
          <div key={status} className="mt-5"><div className="flex justify-between text-sm capitalize"><span>{status}</span><span>{n} · {Math.round(n/total*100)}%</span></div>
            <div className="mt-2 h-2 rounded-lg bg-muted"><div className="h-full rounded-lg bg-emerald-500" style={{width:(n/total*100)+'%'}}/></div></div>)}
      </article>)}
    </div>}
  </section>
}
