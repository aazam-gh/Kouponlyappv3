export type EventTiming = 'live' | 'today' | 'upcoming' | 'ended' | 'unknown';

const qatarDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Qatar', year: 'numeric', month: '2-digit', day: '2-digit',
});

function dayKey(date: Date): string {
  const parts = qatarDay.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Classify an event using the local calendar in Qatar. End times are exclusive.
 * Without an end time, an event ends at the end of its start day in Qatar.
 */
export function getEventTiming(startsAt: string | null | undefined, endsAt: string | null | undefined, now = new Date()): EventTiming {
  if (!startsAt || !Number.isFinite(now.getTime())) return 'unknown';
  const start = new Date(startsAt);
  const end = endsAt ? new Date(endsAt) : null;
  if (!Number.isFinite(start.getTime()) || (end && (!Number.isFinite(end.getTime()) || end <= start))) return 'unknown';
  if (end && now >= end) return 'ended';
  const startDay = dayKey(start);
  const currentDay = dayKey(now);
  if (!end && currentDay > startDay) return 'ended';
  if (now >= start) return 'live';
  return currentDay === startDay ? 'today' : 'upcoming';
}
