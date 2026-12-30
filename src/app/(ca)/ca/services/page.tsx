'use client';

import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useWorkspaceRefresh } from '@/hooks/use-workspace-refresh';

const empty = { id:'', title:'', price:'', category:'Income tax', turnaround_days:'7', is_active:true };
type Service = typeof empty;
const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});

export default function CAServicesPage() {
  const [items,setItems]=useState<Service[]>([]);
  const [draft,setDraft]=useState<Service|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);

  const load=useCallback(async()=>{
    try {
      const res=await fetch('/api/ca/services',{cache:'no-store'});
      if(!res.ok) throw new Error();
      setItems((await res.json()).services);
      setError('');
    } catch {setError('Could not load the service catalogue.');}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  useWorkspaceRefresh(['ca_services'],load);

  async function save(item: Service, remove=false) {
    if(pending || (remove && !window.confirm('Delete this service from your catalogue?'))) return;
    setPending(true);
    try{
      const res=await fetch('/api/ca/services',{
        method:remove?'DELETE':item.id?'PATCH':'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...item,price:Number(item.price),turnaround_days:Number(item.turnaround_days)}),
      });
      const result=await res.json();
      if(!res.ok)throw new Error(result.error || 'Could not save service');
      setDraft(null);
      await load();
      toast.success(remove?'Service deleted.':'Service saved.');
    }catch(e){toast.error(e instanceof Error?e.message:'Could not save service.');}
    finally{setPending(false);}
  }

  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Briefcase className="text-emerald-600"/>Services & fees</h1>
        <p className="mt-1 text-sm text-muted-foreground">Set your fee and turnaround for each service. Only active services appear in the directory.</p>
      </div>
      <Button disabled={!!draft||pending} className="gap-2 bg-emerald-700 text-white hover:bg-emerald-800" onClick={()=>setDraft(empty)}><Plus size={16}/>Add service</Button>
    </header>
    {draft && <form onSubmit={e=>{e.preventDefault();void save(draft);}} className="grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">{draft.id?'Edit service':'New service'}</h2>
      {([['title','Service name'],['category','Category'],['price','Fee (INR)'],['turnaround_days','Turnaround (days)']] as const).map(([key,label])=>{
        const numeric=key==='price'||key==='turnaround_days';
        return <label key={key} className="text-sm font-medium">{label}
          <input type={numeric?'number':'text'} required min={key==='price'?0:1} max={key==='price'?999999999:365}
            maxLength={key==='title'?140:80} step={key==='price'?0.01:1}
            value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}
            className="mt-2 block w-full rounded-lg border bg-background px-3 py-2 focus:outline-emerald-500"/>
        </label>
      })}
      <label className="flex items-center gap-2 text-sm"><input className="accent-emerald-600" type="checkbox" checked={draft.is_active} onChange={e=>setDraft({...draft,is_active:e.target.checked})}/>Show in directory</label>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={pending} onClick={()=>setDraft(null)}>Cancel</Button>
      <Button disabled={pending} type="submit">{pending?'Saving…':'Save service'}</Button></div>
    </form>}
    {error?<p role="alert">{error} <button onClick={load} className="underline">Retry</button></p>:loading?<p>Loading services…</p>:
      items.length===0?<div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">Your catalogue is empty. Add your first service to get started.</div>:
      <ul className="divide-y rounded-2xl border bg-card">{items.map(item=><li key={item.id} className="flex flex-wrap items-center gap-5 p-5">
        <div className="min-w-40 flex-1"><h2 className="break-words font-semibold">{item.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{item.category} · {item.turnaround_days} days · {item.is_active?'Active':'Hidden'}</p></div>
        <span className="font-semibold tabular-nums">{money.format(Number(item.price))}</span>
        <div className="flex gap-1"><Button variant="outline" disabled={!!draft||pending} onClick={()=>setDraft(item)}><Pencil size={14} className="mr-2"/>Edit</Button>
        <Button variant="ghost" disabled={!!draft||pending} aria-label={'Delete '+item.title} onClick={()=>save(item,true)}><Trash2 className="text-rose-500" size={16}/></Button></div>
      </li>)}</ul>}
  </div>;
}
