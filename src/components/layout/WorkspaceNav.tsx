'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Brand } from './Brand';

export type WorkspaceItem={name:string;href:string;icon:LucideIcon};
export function WorkspaceNav({items,practice}:{items:WorkspaceItem[];practice:boolean}){
  const path=usePathname().replace(/^\/portal\b/,'/client').replace(/^\/client\/messages\b/,'/client/chat').replace(/^\/client\/appointments\b/,'/client/meetings');
  const active=items.filter(item=>path===item.href||path.startsWith(item.href+'/')).sort((a,b)=>b.href.length-a.href.length)[0];
  const groups=practice?
    [['Practice',0,7],['Consultations',7,10],['Finance & reports',10,15],['Practice tools',15,21],['Help & updates',21,23]] as const:
    [['Workspace',0,7],['Consultations',7,10],['Tasks & finance',10,15],['Account & help',15,20]] as const;
  return <aside className="ws-nav">
    <div className="ws-brand"><Brand/><span>{practice?'CA':'Client'}</span></div>
    <nav aria-label={practice?'Practice navigation':'Client navigation'}>
      {groups.map(([label,start,end])=><section key={label}><h2>{label}</h2>
        {items.slice(start,end).map(({href,name,icon:Icon})=>
          <Link key={href} href={href} aria-current={active?.href===href?'page':undefined} prefetch={false}>
            <Icon aria-hidden size={17} strokeWidth={1.8}/>{name}</Link>)}
      </section>)}
    </nav>
  </aside>;
}
