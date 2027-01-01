'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useMultipleRealtimeSubscriptions } from './use-realtime';

// Database events invalidate the view. Only the scoped loader can replace rows.
export function useWorkspaceRefresh(tables: string[], reload: () => Promise<void>, enabled = true, fallbackMs = 0, filter?:string) {
  const latest = useRef(reload);
  latest.current = reload;
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);
  const queued = useRef(false);
  const mounted = useRef(false);

  const schedule = useCallback(() => {
    if (!mounted.current || pending.current) return;
    pending.current = setTimeout(async () => {
      pending.current = null;
      if (!mounted.current || document.hidden || !navigator.onLine) return;
      if (active.current) { queued.current = true; return; }
      active.current = true;
      try { await latest.current(); }
      catch { /* Keep the last good view. The loader owns the error state. */ }
      finally {
        active.current = false;
        if (queued.current) { queued.current = false; schedule(); }
      }
    },250);
  },[]);
  const connected = useMultipleRealtimeSubscriptions(tables.map(table=>({
    table,filter,onInsert:schedule,onUpdate:schedule,onDelete:schedule,
  })),enabled);

  useEffect(()=>{
    if (!enabled) return;
    mounted.current = true;
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',schedule);
    const timer = fallbackMs ? setInterval(schedule, fallbackMs) : undefined;
    return ()=>{
      mounted.current = false;
      if (pending.current) clearTimeout(pending.current);
      pending.current = null;
      queued.current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',schedule);
      window.removeEventListener('online',schedule);
    };
  },[enabled,fallbackMs,schedule]);
  const previouslyConnected = useRef(false);
  useEffect(()=>{
    if (connected && previouslyConnected.current) schedule();
    if (connected) previouslyConnected.current=true;
  },[connected,schedule]);
  return connected;
}
