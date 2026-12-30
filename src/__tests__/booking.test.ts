import { bookingDate, bookingSettingsSchema, getAvailableSlots, type BookingSettings } from '@/lib/booking';

const schedule: BookingSettings = {
  enabled: true,
  slotMinutes: 30,
  weeklyHours: { '1': { start: '10:00', end: '12:00' } },
  blockedDates: [],
};
const monday = '2026-11-23';

describe('Public consultation availability', () => {
  it('uses the Indian calendar day after midnight IST', () => {
    expect(bookingDate(new Date('2026-11-22T18:35:00Z'))).toBe(monday);
  });

  it('excludes overlapping appointments and keeps adjacent slots', () => {
    const occupied = [{ startTime: '2026-11-23T05:00:00Z', endTime: '2026-11-23T05:30:00Z' }];
    expect(getAvailableSlots(schedule, monday, occupied, new Date('2026-11-23T04:00:00Z')).map((slot) => slot.startTime))
      .toEqual(['2026-11-23T04:30:00.000Z', '2026-11-23T05:30:00.000Z', '2026-11-23T06:00:00.000Z']);
  });

  it('hides blocked dates and elapsed slots', () => {
    const now = new Date('2026-11-23T05:35:00Z');
    expect(getAvailableSlots(schedule, monday, [], now)).toHaveLength(1);
    expect(getAvailableSlots({ ...schedule, blockedDates: [monday] }, monday, [], now)).toEqual([]);
  });

  it('rejects opening hours shorter than a session', () => {
    expect(bookingSettingsSchema.safeParse({ ...schedule, weeklyHours: { '1': { start: '10:00', end: '10:15' } } }).success).toBe(false);
  });
});
