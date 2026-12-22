"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  LayoutDashboard, 
  Search,
  Briefcase,
  CheckSquare,
  FileText, 
  Receipt,
  CreditCard,
  Wallet,
  Calendar,
  MessageSquare,
  Video,
  Bot,
  Bell,
  Star,
  Settings,
  User,
  Bookmark,
  HelpCircle,
  ShieldCheck,
  FileSpreadsheet
} from "lucide-react";
import { cn } from "@/lib/utils";

const navigation = [
  { name: "Dashboard", href: "/client/dashboard", icon: LayoutDashboard },
  { name: "My CA", href: "/client/my-ca", icon: User },
  { name: "Find & Hire a CA", href: "/client/find-ca", icon: Search },
  { name: "My Tax Returns", href: "/client/tax-returns", icon: FileSpreadsheet },
  { name: "Income Tax & ITR", href: "/client/income-tax", icon: ShieldCheck },
  { name: "Document Vault", href: "/client/documents", icon: FileText },
  { name: "Upload Document", href: "/client/documents/upload", icon: FileText },
  { name: "Real-Time Messages", href: "/client/chat", icon: MessageSquare },
  { name: "Video & Voice Calls", href: "/client/calls", icon: Video },
  { name: "Appointments & Meetings", href: "/client/meetings", icon: Calendar },
  { name: "Tasks & Workflow", href: "/client/tasks", icon: CheckSquare },
  { name: "Payments & Billing", href: "/client/payments", icon: CreditCard },
  { name: "Invoices & Receipts", href: "/client/invoices", icon: Receipt },
  { name: "Compliance Calendar", href: "/client/compliance", icon: Calendar },
  { name: "Tax Reports & Analytics", href: "/client/tax-reports", icon: FileText },
  { name: "AI Tax Assistant", href: "/client/ai-assistant", icon: Bot },
  { name: "Notifications", href: "/client/notifications", icon: Bell },
  { name: "My Profile", href: "/client/profile", icon: User },
  { name: "Account Settings", href: "/client/settings", icon: Settings },
  { name: "Help & Support", href: "/client/support", icon: HelpCircle },
];

export function ClientSidebar() {
  const pathname = usePathname();

  return (
    <div className="flex h-full w-64 flex-col border-r border-border bg-card text-foreground">
      <div className="flex h-16 shrink-0 items-center px-6 border-b border-border bg-[#111111]/50 backdrop-blur-sm">
        <Link href="/client/dashboard" className="font-display font-bold text-xl tracking-tight flex items-center gap-2.5">
          <img src="/logo.png" alt="" className="w-8 h-8 object-contain rounded-lg" />
          <span className="text-foreground">Tax<span className="text-emerald-500">Mate</span></span>
          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 ml-1">
            Client
          </span>
        </Link>
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto pt-3 pb-6">
        <nav className="flex-1 space-y-1 px-3">
          {navigation.map((item) => {
            const isActive = (pathname === "/portal/dashboard" && item.href === "/client/dashboard") || pathname === item.href || (pathname.startsWith(item.href) && item.href !== "/client/dashboard");
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  isActive
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold border-l-4 border-emerald-500 pl-2 shadow-[inset_0_0_12px_rgba(16,185,129,0.1)]"
                    : "text-muted-foreground hover:bg-[#141414] hover:text-white",
                  "group flex items-center rounded-xl px-3 py-2 text-xs font-medium transition-all"
                )}
              >
                <item.icon
                  className={cn(
                    isActive ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500 group-hover:text-muted-foreground",
                    "mr-3 h-4 w-4 shrink-0 transition-colors"
                  )}
                  aria-hidden="true"
                />
                <span className="truncate">{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}


