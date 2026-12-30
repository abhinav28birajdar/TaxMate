'use client';

import { useCallback, useEffect, useState } from 'react';
import { Clock, Save, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { bookingDate, bookingDays, defaultBookingSettings, type BookingSettings } from '@/lib/booking';

export default function CAAvailabilityPage() {
  const [schedule, setSchedule] = useState<BookingSettings>(defaultBookingSettings);
  const [blockedDate, setBlockedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/ca/availability', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load your schedule.');
      setSchedule(result.schedule);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load your schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggleDay = (day: typeof bookingDays[number][0], enabled: boolean) => {
    setSchedule((previous) => {
      const weeklyHours = { ...previous.weeklyHours };
      if (enabled) weeklyHours[day] = { start: '10:00', end: '18:00' };
      else delete weeklyHours[day];
      return { ...previous, weeklyHours };
    });
  };

  const changeHours = (day: typeof bookingDays[number][0], field: 'start' | 'end', value: string) => {
    setSchedule((previous) => {
      const hours = previous.weeklyHours[day];
      if (!hours) return previous;
      return { ...previous, weeklyHours: { ...previous.weeklyHours, [day]: { ...hours, [field]: value } } };
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch('/api/ca/availability', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedule),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save your schedule.');
      toast.success('Consultation schedule saved.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2"><Clock className="w-6 h-6 text-emerald-500" /> Consultation Availability</h1>
          <p className="text-sm text-slate-400">Set the times clients can book through your public profile. All times are in IST.</p>
        </div>
        <Button className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold gap-2" disabled={loading || saving || Boolean(error)} onClick={save}>
          <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Schedule'}
        </Button>
      </div>
      {loading ? <p role="status" className="text-slate-400">Loading your schedule…</p> : error ? (
        <div role="alert" className="flex gap-3 items-center text-red-400">{error}<Button size="sm" variant="outline" onClick={load}>Retry</Button></div>
      ) : (
        <Card className="bg-slate-900 border-slate-800 p-6 space-y-6 text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800">
            <label htmlFor="enable-booking" className="text-sm font-semibold">Accept Public Bookings</label>
            <Switch id="enable-booking" checked={schedule.enabled} onCheckedChange={(enabled) => setSchedule((previous) => ({ ...previous, enabled }))} />
          </div>
          <label className="flex items-center gap-3 text-sm">
            Session length
            <select value={schedule.slotMinutes} onChange={(event) => setSchedule((previous) => ({ ...previous, slotMinutes: Number(event.target.value) as BookingSettings['slotMinutes'] }))} className="rounded-lg border border-slate-800 bg-slate-950 p-2">
              {[15, 30, 45, 60].map((value) => <option key={value} value={value}>{value} minutes</option>)}
            </select>
          </label>
          <div className="space-y-3">
            <h2 className="font-semibold">Weekly Consultation Hours</h2>
            {bookingDays.map(([key, day]) => {
              const hours = schedule.weeklyHours[key];
              return (
                <div key={key} className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-sm">
                  <label className="flex gap-2 items-center w-36">
                    <input type="checkbox" checked={Boolean(hours)} onChange={(event) => toggleDay(key, event.target.checked)} />
                    {day}
                  </label>
                  {hours ? <>
                    <Input type="time" aria-label={`${day} opening time`} value={hours.start} onChange={(event) => changeHours(key, 'start', event.target.value)} className="w-auto bg-slate-950" />
                    <span>to</span>
                    <Input type="time" aria-label={`${day} closing time`} value={hours.end} onChange={(event) => changeHours(key, 'end', event.target.value)} className="w-auto bg-slate-950" />
                  </> : <span className="text-slate-400">Unavailable</span>}
                </div>
              );
            })}
          </div>
          <div className="space-y-3">
            <label htmlFor="blocked-date" className="text-sm font-semibold">Blocked Dates</label>
            <div className="flex gap-2">
              <Input id="blocked-date" type="date" min={bookingDate()} value={blockedDate} onChange={(event) => setBlockedDate(event.target.value)} className="w-auto bg-slate-950" />
              <Button variant="outline" disabled={!blockedDate || schedule.blockedDates.length >= 90 || schedule.blockedDates.includes(blockedDate)} onClick={() => {
                setSchedule((previous) => ({ ...previous, blockedDates: [...previous.blockedDates, blockedDate].sort() }));
                setBlockedDate('');
              }}>Block Date</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {schedule.blockedDates.map((date) => <button key={date} type="button" aria-label={`Unblock ${date}`} onClick={() => setSchedule((previous) => ({ ...previous, blockedDates: previous.blockedDates.filter((blocked) => blocked !== date) }))} className="inline-flex gap-2 items-center rounded-full bg-slate-800 px-3 py-1 text-xs">{date}<X className="w-3 h-3" /></button>)}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
