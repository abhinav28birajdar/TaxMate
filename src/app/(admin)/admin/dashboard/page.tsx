'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Activity, Building2, CreditCard, LifeBuoy, RefreshCw, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { useRealtimeSubscription } from '@/hooks/use-realtime';

type Dashboard = {
  metrics: {
    activeUsers: number;
    verifiedFirms: number;
    activeSubscriptions: number;
    openTickets: number;
    pendingApprovals: number;
  };
  approvals: Array<{ id: string; name: string; membership: string | null; createdAt: string }>;
  audit: Array<{ id: string; actor: string; operation: string; tableName: string; createdAt: string }>;
};

const cards = [
  { key: 'activeUsers', title: 'Total Active Users', icon: Users, href: '/admin/users' },
  { key: 'verifiedFirms', title: 'Verified CA Firms', icon: Building2, href: '/admin/firms' },
  { key: 'activeSubscriptions', title: 'Active Subscriptions', icon: CreditCard, href: '/admin/subscriptions' },
  { key: 'openTickets', title: 'Open Support Tickets', icon: LifeBuoy, href: '/admin/support-tickets' },
] as const;

const formatDate = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Dashboard>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const request = useRef<AbortController | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/overview?section=dashboard', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Unable to load platform data.');
      setData(await response.json());
    } catch {
      if (!controller.signal.aborted) setError('Unable to load platform data. Try refreshing.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  const refreshSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(), 250);
  }, [load]);

  useEffect(() => {
    void load();
    return () => {
      request.current?.abort();
      clearTimeout(timer.current);
    };
  }, [load]);

  useRealtimeSubscription('support_tickets', undefined, refreshSoon, refreshSoon, refreshSoon, [], Boolean(user));
  useRealtimeSubscription('audit_logs', undefined, refreshSoon, undefined, undefined, [], Boolean(user));
  useRealtimeSubscription('ca_profiles', undefined, refreshSoon, refreshSoon, refreshSoon, [], Boolean(user));

  return (
    <div className="space-y-6 text-slate-100" aria-busy={loading}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Super Admin Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">Platform activity, CA approvals, subscriptions, and support.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(({ key, title, icon: Icon, href }) => (
          <Link key={key} href={href} className="p-4 bg-slate-900 border border-slate-800 rounded-2xl hover:border-slate-600">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{title}</span>
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <div className="text-2xl font-extrabold text-white mt-2">
              {data ? data.metrics[key].toLocaleString('en-IN') : '—'}
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center justify-between">
            Pending CA Approvals
            {data && <span className="text-xs text-slate-400">{data.metrics.pendingApprovals} pending</span>}
          </h2>
          {data?.approvals.map((ca) => (
            <div key={ca.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-white">{ca.name}</div>
                <div className="text-slate-400">{ca.membership || 'Membership number pending'} · {formatDate(ca.createdAt)}</div>
              </div>
              <Button asChild size="sm"><Link href="/admin/kyc">Review</Link></Button>
            </div>
          ))}
          {data?.approvals.length === 0 && <p className="text-sm text-slate-400">No CA applications are awaiting review.</p>}
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Recent Audit Activity</h2>
            <Link href="/admin/audit-logs" className="text-xs text-slate-400 hover:text-white">View logs</Link>
          </div>
          {data?.audit.map((entry) => (
            <div key={entry.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-xl flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-white">{entry.operation} · {entry.tableName.replaceAll('_', ' ')}</div>
                <div className="text-slate-400">{entry.actor}</div>
              </div>
              <time dateTime={entry.createdAt} className="text-slate-400">{formatDate(entry.createdAt)}</time>
            </div>
          ))}
          {data?.audit.length === 0 && <p className="text-sm text-slate-400">No audit activity has been recorded.</p>}
        </section>
      </div>
    </div>
  );
}
