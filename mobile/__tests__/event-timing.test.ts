import { getEventTiming } from '../lib/event-timing';

const now = new Date('2026-12-25T12:00:00+03:00');

test.each([
  ['2026-12-25T11:00:00+03:00', '2026-12-25T13:00:00+03:00', 'live'],
  ['2026-12-25T12:00:00+03:00', '2026-12-25T13:00:00+03:00', 'live'],
  ['2026-12-25T11:00:00+03:00', '2026-12-25T12:00:00+03:00', 'ended'],
  ['2026-12-25T18:00:00+03:00', null, 'today'],
  ['2026-12-26T00:00:00+03:00', null, 'upcoming'],
  ['2026-12-25T09:00:00+03:00', null, 'live'],
  ['2026-12-24T23:00:00+03:00', null, 'ended'],
  ['2026-12-24T23:00:00+03:00', '2026-12-26T00:00:00+03:00', 'live'],
  [null, null, 'unknown'],
  ['invalid', null, 'unknown'],
  ['2026-12-25T12:00:00Z', 'invalid', 'unknown'],
  ['2026-12-25T12:00:00Z', '2026-12-25T12:00:00Z', 'unknown'],
] as const)('classifies %s through %s as %s', (start, end, expected) => {
  expect(getEventTiming(start, end, now)).toBe(expected);
});

test('uses Qatar calendar days even when UTC is still on the previous day', () => {
  expect(getEventTiming('2026-12-25T22:00:00Z', null, new Date('2026-12-25T21:30:00Z'))).toBe('today');
});

test('handles an invalid current time', () => {
  expect(getEventTiming('2026-12-25T12:00:00Z', null, new Date('invalid'))).toBe('unknown');
});
