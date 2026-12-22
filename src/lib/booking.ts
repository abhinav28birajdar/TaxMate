import { z } from 'zod';

export const bookingDays = [
  ['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'],
  ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday'],
] as const;

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const hours = z.object({ start: time, end: time }).refine((input) => input.start < input.end);
export const bookingSettingsSchema = z.object({
  enabled: z.boolean(),
  slotMinutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]),
  weeklyHours: z.record(z.enum(['1', '2', '3', '4', '5', '6', '7']), hours),
  blockedDates: z.array(z.string().date()).max(90),
}).superRefine((schedule, ctx) => {
  if (schedule.enabled && !Object.keys(schedule.weeklyHours).length) {
    ctx.addIssue({ code: 'custom', path: ['weeklyHours'], message: 'Add at least one day before enabling bookings.' });
  }
  for (const day of Object.values(schedule.weeklyHours)) {
    if (day && minutes(day.end) - minutes(day.start) < schedule.slotMinutes) {
      ctx.addIssue({ code: 'custom', path: ['weeklyHours'], message: 'Each enabled day must fit at least one session.' });
    }
  }
});

export type BookingSettings = z.infer<typeof bookingSettingsSchema>;
export type BookingSlot = { startTime: string; endTime: string };
export const defaultBookingSettings: BookingSettings = { enabled: false, slotMinutes: 30, weeklyHours: {}, blockedDates: [] };

export function bookingDate(now = new Date()) {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function addBookingDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function startOfBookingDate(date: string) {
  return new Date(`${date}T00:00:00+05:30`);
}

function minutes(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function getAvailableSlots(schedule: BookingSettings, date: string, busy: BookingSlot[], now = new Date()): BookingSlot[] {
  if (!schedule.enabled || schedule.blockedDates.includes(date)) return [];
  const day = (new Date(`${date}T00:00:00Z`).getUTCDay() || 7).toString() as typeof bookingDays[number][0];
  const hours = schedule.weeklyHours[day];
  if (!hours) return [];

  const midnight = startOfBookingDate(date).getTime();
  const occupied = busy.map((slot) => [Date.parse(slot.startTime), Date.parse(slot.endTime)] as const);
  const available: BookingSlot[] = [];
  for (let start = minutes(hours.start); start + schedule.slotMinutes <= minutes(hours.end); start += schedule.slotMinutes) {
    const from = midnight + start * 60_000;
    const until = from + schedule.slotMinutes * 60_000;
    if (from <= now.getTime() || occupied.some(([otherStart, otherEnd]) => otherStart < until && otherEnd > from)) continue;
    available.push({ startTime: new Date(from).toISOString(), endTime: new Date(until).toISOString() });
  }
  return available;
}
