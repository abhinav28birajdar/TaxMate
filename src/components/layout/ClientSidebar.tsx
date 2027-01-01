"use client";

import { WorkspaceNav } from "./WorkspaceNav";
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


export const clientNavigation = [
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
  return <WorkspaceNav practice={false} items={clientNavigation}/>;
}
