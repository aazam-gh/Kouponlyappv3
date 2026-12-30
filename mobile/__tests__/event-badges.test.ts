import { earnedEventBadge } from '@/lib/event-badges';

const record = { status: 'attended' as const, reflection: 'Clay workshop', shared_at: '2026-12-26' };
const photos = [{ event_id: 'clay' }];

test('awards a badge only after all three actions for the same attended event', () => {
  expect(earnedEventBadge(record, photos, 'clay')).toBe(true);
  expect(earnedEventBadge({ ...record, reflection: ' ' }, photos, 'clay')).toBe(false);
  expect(earnedEventBadge({ ...record, shared_at: null }, photos, 'clay')).toBe(false);
  expect(earnedEventBadge(record, photos, 'other')).toBe(false);
  expect(earnedEventBadge({ ...record, status: 'registered' }, photos, 'clay')).toBe(false);
  expect(earnedEventBadge(undefined, undefined, 'clay')).toBe(false);
});

test('a reflection image does not also count as the separate event photo', () => {
  expect(earnedEventBadge({ ...record, reflection: 'photo:memory.jpg' }, [{ event_id: 'clay', storage_path: 'memory.jpg' }], 'clay')).toBe(false);
});
