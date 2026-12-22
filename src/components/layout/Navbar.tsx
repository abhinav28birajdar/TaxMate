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
  ["/about", "About"],
  ["/pricing", "Pricing & Plans"],
  ["/client/dashboard", "Customer Portal"],
  ["/ca/dashboard", "CA Portal"],
  ["/faq", "FAQ"],
];

export function Navbar() {
  const { session, role, signOut } = useAuth();
  const visible = session ? links.filter(([href]) => !href.endsWith('/dashboard')) : links;
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <nav aria-label="Main" className="sticky top-0 z-50 border-b border-white/10 bg-[#0A0A0A]/95 backdrop-blur-xl"
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) setExpanded(false);
      }}>
      <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-3 sm:px-6">
        <Brand />
        <div id="main-links" className={`${expanded ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-white/10 bg-[#0A0A0A] p-4 shadow-xl lg:static lg:flex lg:flex-row lg:gap-5 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}>
          {visible.map(([href, label]) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
              className="rounded-lg px-2 py-3 text-sm font-medium text-gray-300 hover:text-emerald-400 aria-[current=page]:text-emerald-400 lg:px-0">
              {label}
            </Link>
          ))}
          {!session && <Link href="/register" className="rounded-lg bg-emerald-600 p-3 text-center text-sm font-bold text-white sm:hidden">Start Free Trial</Link>}
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {session ? <>
            <Link className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white" href={getDashboardPathForRole(role)}>
              {role === 'CLIENT' ? 'Customer Portal' : role === 'SUPER_ADMIN' ? 'Admin' : 'CA Portal'}
            </Link>
            <button className="text-sm text-gray-200" onClick={() => void signOut()}>Sign out</button>
          </> : <>
          <Link href="/login" className="px-1 py-2 text-sm font-semibold text-gray-200 hover:text-emerald-400">Log in</Link>
          <Link href="/register" className="hidden rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 sm:block">Start Free Trial</Link>
          </>}
          <button type="button" ref={toggle} aria-label={expanded ? "Close navigation" : "Open navigation"} aria-controls="main-links" aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)} className="rounded-lg p-2 text-white hover:bg-white/10 lg:hidden">
            {expanded ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </nav>
  );
}
