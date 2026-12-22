"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { Shield } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { useRealtimeSubscription } from '@/hooks/use-realtime';

type AuditEvent = { id: string; action: string; actor: string; resource: string; resourceId: string | null; timestamp: string };

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditEvent[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef<AbortController | undefined>(undefined);

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/overview?section=audit&page=${page}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Unable to load the audit trail.');
      const result = await response.json();
      setLogs(result.items);
      setHasMore(result.hasMore);
    } catch {
      if (!controller.signal.aborted) setError('Unable to load the audit trail.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);

  useRealtimeSubscription('audit_logs', undefined, load, undefined, undefined, [], page === 1);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Shield className="w-6 h-6 text-lime-500" /> Security & System Audit Trail
        </h1>
        <p className="text-sm text-slate-400">Recorded actions and changes across TaxMate.</p>
      </div>

      <Card className="bg-slate-900 border-slate-800 p-6 space-y-4">
        {error && <div role="alert" className="flex items-center gap-3 text-sm text-red-400">{error}<Button size="sm" variant="outline" onClick={load}>Retry</Button></div>}
        <div className="rounded-xl border border-slate-800 overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-950">
              <TableRow className="border-slate-800">
                <TableHead className="text-slate-400">Action Event</TableHead>
                <TableHead className="text-slate-400">User Identity</TableHead>
                <TableHead className="text-slate-400">Resource</TableHead>
                <TableHead className="text-slate-400">Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading || (!error && logs.length === 0) ? (
                <TableRow><TableCell colSpan={4} className="text-slate-400">{loading ? 'Loading audit events…' : 'No audit events recorded.'}</TableCell></TableRow>
              ) : !error && logs.map(l => (
                <TableRow key={l.id} className="border-slate-800 hover:bg-slate-950/50">
                  <TableCell><Badge className="bg-slate-800 text-lime-400 border-slate-700 font-mono text-xs">{l.action}</Badge></TableCell>
                  <TableCell className="font-semibold text-slate-100">{l.actor}</TableCell>
                  <TableCell className="text-slate-300 text-xs font-mono">{l.resource}{l.resourceId ? `/${l.resourceId}` : ''}</TableCell>
                  <TableCell className="text-slate-400 text-xs">{new Date(l.timestamp).toLocaleString('en-IN')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-end gap-3">
          <Button size="sm" variant="outline" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-xs text-slate-400">Page {page}</span>
          <Button size="sm" variant="outline" disabled={loading || !hasMore} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </Card>
    </div>
  );
}
