"use client";

import { WorkspaceNav } from "./WorkspaceNav";
import {
  LayoutDashboard, 
  Users, 
  Briefcase,
  CheckSquare, 
  KanbanSquare,
  FileText, 
  ShieldCheck,
  FileSpreadsheet,
  Calendar,
  Receipt, 
  CreditCard,
  Wallet,
  BookOpen,
  BarChart3,
  Star,
  Bot,
  Calculator,
  Bell,
  Settings,
  MessageSquare,
  Video,
  HelpCircle
} from "lucide-react";


export const caNavigation = [
  { name: "CA Dashboard", href: "/ca/dashboard", icon: LayoutDashboard },
  { name: "Client Management", href: "/ca/clients", icon: Users },
  { name: "Tax Work Dashboard", href: "/ca/income-tax", icon: FileSpreadsheet },
  { name: "Tasks & Workflow", href: "/ca/tasks", icon: CheckSquare },
  { name: "Tasks Kanban (6 Stages)", href: "/ca/tasks/kanban", icon: KanbanSquare },
  { name: "Document Vault", href: "/ca/documents", icon: FileText },
  { name: "GST Compliance & ITC", href: "/ca/gst", icon: ShieldCheck },
  { name: "Appointments & Schedule", href: "/ca/appointments", icon: Calendar },
  { name: "Real-Time Messages", href: "/ca/chat", icon: MessageSquare },
  { name: "Video Consultations", href: "/ca/calls", icon: Video },
  { name: "Invoices & Billing", href: "/ca/invoices", icon: Receipt },
  { name: "Payments Received", href: "/ca/payments", icon: CreditCard },
  { name: "Firm Wallet & Payouts", href: "/ca/wallet", icon: Wallet },
  { name: "Tax Calendar", href: "/ca/calendar", icon: Calendar },
  { name: "Analytics & Reports", href: "/ca/analytics", icon: BarChart3 },
  { name: "Services & Fee Pricing", href: "/ca/services", icon: Briefcase },
  { name: "Client Reviews", href: "/ca/reviews", icon: Star },
  { name: "Public CA Profile", href: "/ca/profile", icon: Star },
  { name: "Firm Settings", href: "/ca/settings", icon: Settings },
  { name: "Accounting", href: "/ca/accounting", icon: BookOpen },
  { name: "Tax Assistant", href: "/ca/ai-assistant", icon: Bot },
  { name: "Notifications", href: "/ca/notifications", icon: Bell },
  { name: "Support Desk", href: "/ca/support", icon: HelpCircle },
];

export function CASidebar() {
  return <WorkspaceNav practice={true} items={caNavigation}/>;
}
