"use client";

import { useAuth } from "@/hooks/UnifiedAuthContext";
import { getDashboardPathForRole } from "@/lib/auth-routing";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

const links = [
  ["/find-ca", "Find a CA"],
  ["/tour", "Product tour"],
  ["/pricing", "Pricing"],
  ["/about", "About"],
  ["/faq", "FAQ"],
];

export function Navbar() {
  const { session, role, signOut } = useAuth();
  const visible = session ? links.map(([href,label]) => href !== '/find-ca' ? [href,label] :
    role === 'CLIENT' ? ['/client/find-ca',label] : ['/ca/profile','My practice']) : links;
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <nav aria-label="Main" className="tm-nav sticky top-0 z-50 border-b bg-background/95 backdrop-blur-xl"
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) setExpanded(false);
      }}>
      <div className="mx-auto max-w-[1230px] flex h-[76px] items-center justify-between gap-2 px-3 sm:px-6">
        <Brand />
        <div id="main-links" className={`${expanded ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-border bg-background p-4 shadow-xl lg:static lg:flex lg:flex-row lg:gap-8 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}>
          {visible.map(([href, label]) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
              className="rounded-lg px-2 py-3 text-sm font-medium text-foreground hover:text-primary aria-[current=page]:text-primary lg:px-0">
              {label}
            </Link>
          ))}
          {!session && <Link href="/register" className="rounded-lg bg-emerald-600 p-3 text-center text-sm font-bold text-white sm:hidden">Get started</Link>}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {session ? <>
            <Link className="tm-signup rounded-full bg-emerald-600 px-3 py-2 text-sm font-semibold text-white" href={getDashboardPathForRole(role)}>
              {role === 'CLIENT' ? 'Customer Portal' : role === 'SUPER_ADMIN' ? 'Workspace' : 'CA Portal'}
            </Link>
            <button className="text-sm text-foreground" onClick={() => void signOut()}>Sign out</button>
          </> : <>
          <Link href="/login" className="px-1 py-2 text-sm font-semibold text-foreground hover:text-emerald-400">Log in</Link>
          <Link href="/register" className="hidden tm-signup rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 sm:block">Get started</Link>
          </>}
          <button type="button" ref={toggle} aria-label={expanded ? "Close navigation" : "Open navigation"} aria-controls="main-links" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)} className="rounded-lg p-2 text-foreground hover:bg-muted lg:hidden">
            {expanded ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </nav>
  );
}
