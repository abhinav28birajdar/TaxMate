'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CalendarDays, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/UnifiedAuthContext';
import { addBookingDays, bookingDate, type BookingSlot } from '@/lib/booking';

type Availability = { practitioner: { name: string; fee: number }; enabled: boolean; slots: BookingSlot[] };
type Reservation = { id: string; status: string; startTime: string };
const slotLabel = (value: string) => new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

export default function BookConsultationPage() {
  const { username } = useParams<{ username: string }>();
  const { user, role, isLoading: checkingSession } = useAuth();
  const [date, setDate] = useState(bookingDate);
  const [availability, setAvailability] = useState<Availability>();
  const [selectedSlot, setSelectedSlot] = useState('');
  const [notes, setNotes] = useState('');
  const [reservation, setReservation] = useState<Reservation>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const endpoint = `/api/book/${encodeURIComponent(username)}`;

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const nextDate = query.get('date');
    const slot = query.get('slot');
    if (nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate) && nextDate >= bookingDate() && nextDate <= addBookingDays(bookingDate(), 30)) setDate(nextDate);
    if (slot) setSelectedSlot(slot);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${endpoint}?date=${date}`, { cache: 'no-store', signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load consultation slots.');
      setAvailability(result);
      setSelectedSlot((previous) => result.slots.some((slot: BookingSlot) => slot.startTime === previous) ? previous : '');
    } catch (error) {
      if (!signal?.aborted) setError(error instanceof Error ? error.message : 'Could not load consultation slots.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [endpoint, date]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const book = async () => {
    if (!selectedSlot || !availability) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startTime: selectedSlot, expectedFee: availability.practitioner.fee, notes }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) await load();
        throw new Error(result.error || 'Could not reserve the slot.');
      }
      setReservation(result);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not reserve the slot.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white p-4 sm:p-8">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/find-ca" className="inline-flex items-center gap-2 text-sm text-emerald-400"><ArrowLeft className="w-4 h-4" /> Find a CA</Link>
        <Card className="bg-[#111111] border-white/10 p-5 sm:p-8 rounded-2xl text-white space-y-5">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><CalendarDays className="w-6 h-6 text-emerald-400" /> Book a Consultation</h1>
            {availability && <p className="mt-2 text-gray-300">{availability.practitioner.name} · {availability.practitioner.fee > 0 ? `₹${availability.practitioner.fee.toLocaleString('en-IN')} per session` : 'Free consultation'}</p>}
          </div>
          {reservation ? (
            <div className="space-y-4">
              <p role="status" className="flex gap-2 items-center text-emerald-400"><CheckCircle2 className="w-5 h-5" /> {reservation.status === 'CONFIRMED' ? 'Consultation confirmed' : 'Consultation requested'}</p>
              <p className="text-sm text-gray-300">{new Date(reservation.startTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST</p>
              {reservation.status === 'PENDING' && <p className="text-sm text-gray-300">Your CA can confirm the appointment and arrange payment.</p>}
              <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white"><Link href="/client/appointments">View My Appointments</Link></Button>
            </div>
          ) : <>
            <label htmlFor="booking-date" className="text-sm font-semibold block">Date (IST)</label>
            <Input id="booking-date" type="date" min={bookingDate()} max={addBookingDays(bookingDate(), 30)} value={date} disabled={saving} onChange={(event) => {
              if (!event.target.value) return;
              setDate(event.target.value);
              setSelectedSlot('');
            }} className="w-auto bg-[#18181b] border-white/10" />
            {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-400">{error}<Button variant="outline" size="sm" onClick={() => load()}>Refresh Times</Button></div>}
            {loading ? <p role="status" className="text-sm text-gray-400">Checking available times…</p> : availability && !error && (
              availability.slots.length ? <div aria-label="Available times in IST" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {availability.slots.map((slot) => <Button key={slot.startTime} type="button" variant="outline" disabled={saving} aria-pressed={selectedSlot === slot.startTime} onClick={() => setSelectedSlot(slot.startTime)} className={selectedSlot === slot.startTime ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400' : 'border-white/10 bg-[#18181b] text-white'}>{slotLabel(slot.startTime)} – {slotLabel(slot.endTime)}</Button>)}
              </div> : <p className="text-sm text-gray-400">{availability.enabled ? 'No available times on this date. Try another date.' : 'This CA has not published a booking schedule.'}</p>
            )}
            {selectedSlot && !loading && !error && <div className="space-y-3">
              {checkingSession ? <p className="text-sm text-gray-400">Checking your session…</p> : !user ? (
                <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white"><Link href={`/login?redirectTo=${encodeURIComponent(`/book/${username}?date=${date}&slot=${encodeURIComponent(selectedSlot)}`)}`}>Sign In to Book</Link></Button>
              ) : role === 'CLIENT' ? <>
                <label htmlFor="consultation-notes" className="text-sm block">What would you like to discuss? (optional)</label>
                <textarea id="consultation-notes" value={notes} maxLength={1000} rows={3} disabled={saving} onChange={(event) => setNotes(event.target.value)} className="w-full border border-white/10 bg-[#18181b] rounded-lg p-3 text-sm" />
                <Button disabled={saving} onClick={book} className="bg-emerald-600 hover:bg-emerald-700 text-white">{saving ? 'Saving…' : availability && availability.practitioner.fee > 0 ? 'Request Consultation' : 'Book Consultation'}</Button>
              </> : <p className="text-sm text-gray-400">Sign in with a client account to book an appointment.</p>}
            </div>}
          </>}
        </Card>
      </div>
    </div>
  );
}
