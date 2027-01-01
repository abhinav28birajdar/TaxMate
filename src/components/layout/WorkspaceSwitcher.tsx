'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Check, ChevronDown, Users } from 'lucide-react';
import { DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuLabel,DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useWorkspaceData } from '@/hooks/use-workspace-data';

type Roster={clients:{id:string;full_name:string;display_name:string}[];total:number};

export function WorkspaceSwitcher(){
  const path=usePathname();
  const {data,failed,refresh}=useWorkspaceData<Roster>('/api/clients?take=25',['clients']);
  const current=data?.clients.find(c=>path.split('/')[3]===c.id && path.startsWith('/ca/clients/'));
  return <DropdownMenu>
    <DropdownMenuTrigger className="ws-client-switch" aria-label="Switch client workspace">
      <Building2 size={16}/><span>{current?.display_name||current?.full_name||'Client workspaces'}</span><ChevronDown size={14}/>
    </DropdownMenuTrigger>
    <DropdownMenuContent className="max-h-80 w-64 overflow-y-auto" align="end">
      <DropdownMenuLabel>Recent clients</DropdownMenuLabel>
      {failed ? <DropdownMenuItem onSelect={()=>void refresh()}>Retry loading clients</DropdownMenuItem> :
        !data ? <p className="p-2 text-sm">Loading clients…</p> : data.clients.length===0 ?
        <DropdownMenuItem asChild><Link href="/ca/clients?action=new">Add your first client</Link></DropdownMenuItem>:
        data.clients.map(c=><DropdownMenuItem key={c.id} asChild>
          <Link href={'/ca/clients/'+c.id}><span className="truncate">{c.display_name||c.full_name||'Client'}</span>{current?.id===c.id&&<Check size={16}/>}</Link>
        </DropdownMenuItem>)}
      <DropdownMenuItem asChild><Link href="/ca/clients" className="gap-2 text-primary"><Users size={16}/>All clients</Link></DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
