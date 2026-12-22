'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PhoneIncoming } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { useRealtimeSubscription } from '@/hooks/use-realtime';

type Invite = { id: string; caller: string; appointment: string; expiresAt: string };

export function IncomingConsultation() {
  const { user, role } = useAuth();
  const router = useRouter();
  const userId = user?.id;
  const enabled = Boolean(userId && (role === 'CA' || role === 'STAFF' || role === 'CLIENT'));
  const [invites, setInvites] = useState<Invite[]>([]);
  const [responding, setResponding] = useState(false);
  const pending = invites[0];
  const request = useRef<AbortController | undefined>(undefined);

  const load = useCallback(async () => {
    if (!enabled) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch('/api/consultation-invites', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) return;
      const result = await response.json();
      if (!controller.signal.aborted) setInvites(result.invites);
    } catch {
      // The next realtime event or focus will retry delivery.
    }
  }, [enabled]);

  useEffect(() => {
    setInvites([]);
    if (!enabled) return;
    void load();
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      request.current?.abort();
    };
  }, [enabled, load, userId]);

  useRealtimeSubscription('consultation_invites', userId ? `recipient_id=eq.${userId}` : undefined, load, load, load, [], enabled);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setInvites((items) => items.filter((item) => Date.parse(item.expiresAt) > Date.now())), Math.max(0, Date.parse(pending.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [pending]);

  const respond = async (decision: 'ACCEPTED' | 'DECLINED') => {
    if (!pending || responding) return;
    setResponding(true);
    try {
      const response = await fetch('/api/consultation-invites', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pending.id, decision }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) setInvites((items) => items.filter((item) => item.id !== pending.id));
        throw new Error(result.error || 'Could not respond to the caller.');
      }
      setInvites((items) => items.filter((item) => item.id !== pending.id));
      if (decision === 'ACCEPTED') router.push(`/${role === 'CLIENT' ? 'client' : 'ca'}/calls/${result.appointmentId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not respond to the caller.');
    } finally {
      setResponding(false);
    }
  };

  if (!enabled || !pending) return null;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) void respond('DECLINED'); }}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2"><PhoneIncoming className="w-5 h-5 text-primary" /> Incoming consultation</DialogTitle>
        <DialogDescription>{pending.caller} is inviting you to join {pending.appointment}.</DialogDescription>
        <DialogFooter>
          <Button variant="outline" disabled={responding} onClick={() => respond('DECLINED')}>Decline</Button>
          <Button disabled={responding} onClick={() => respond('ACCEPTED')}>Open Room</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
