'use client';

import Link from 'next/link';
import { ArrowUpRight, FileSpreadsheet } from 'lucide-react';
import { useWorkspaceData } from '@/hooks/use-workspace-data';
import { inr } from '@/lib/workspace-overview';

type Filing={id:string;assessmentYear:string;itrType:string;grossIncome:number;taxAmount:number;prepaidTaxes:number;refundAmount:number;status:string;acknowledgeNumber:string};

export default function ClientIncomeTaxPage(){
  const {data,failed,refresh}=useWorkspaceData<{data:Filing[]}>('/api/itr',['tax_filings']);
  return <div className="space-y-6">
    <header className="ws-page-heading"><div><h1>Income tax</h1><p>Review the annual returns and tax amounts recorded by your CA.</p></div>
      <Link href="/client/tax-returns" className="ws-primary">My tax returns <ArrowUpRight size={16}/></Link></header>
    {failed&&<button role="alert" onClick={refresh}>Couldn't load current returns. Retry</button>}
    {!data&&!failed&&<p role="status">Loading returns…</p>}
    {data?.data.length===0&&<section className="ws-panel ws-empty"><FileSpreadsheet/><h2>No returns yet</h2><Link href="/client/my-ca">Contact your CA</Link></section>}
    {data?.data.map(f=><section className="ws-panel" key={f.id}>
      <div className="ws-panel-head"><h2>{f.itrType.replace('_','-')} · {f.assessmentYear}</h2><Link href={'/client/returns/'+f.id}>Review <ArrowUpRight size={15}/></Link></div>
      <div className="ws-tiles">{[['Gross income',f.grossIncome],['Tax payable',f.taxAmount],['Prepaid taxes',f.prepaidTaxes],['Refund',f.refundAmount]].map(([label,v])=>
        <div key={label}><span>{label}</span><strong>{inr(Number(v))}</strong></div>)}</div>
      <p className="mt-4 text-sm capitalize">{f.status?.replaceAll('-',' ')} {f.acknowledgeNumber&&' · Acknowledgement '+f.acknowledgeNumber}</p>
    </section>)}
  </div>;
}
