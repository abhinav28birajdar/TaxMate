'use client';

import { useEffect, useRef } from 'react';
import { useMultipleRealtimeSubscriptions } from './use-realtime';

// Refetch through the scoped API. Realtime payloads never become UI records directly.
export function useWorkspaceRefresh(tables: string[], reload: () => Promise<void>) {
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(reload);
  latest.current = reload;
  const schedule = () => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      if (document.visibilityState === 'visible') void latest.current();
    }, 300);
  };
  useMultipleRealtimeSubscriptions(tables.map(table=>({
    table, onInsert:schedule, onUpdate:schedule, onDelete:schedule,
  })));
  useEffect(()=>{
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',schedule);
    return ()=>{
      if(pending.current) clearTimeout(pending.current);
      document.removeEventListener('visibilitychange',schedule);
      window.removeEventListener('online',schedule);
    };
  },[]);
}
