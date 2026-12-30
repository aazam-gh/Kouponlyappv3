export type KouponlyEvent = {
  id: string
  title: string
  startsAt: string
  venue: string
  city: string
  description: string
  image: string
  imageAlt: string
  registrationClosesAt?: string
}

// Publish approved events here. Use stable IDs, actual event imagery and ISO
// timestamps with the local UTC offset. Do not reuse an ID for another event.
export const publishedEvents: readonly KouponlyEvent[] = []

// Development-only fixture: never included in the production event list.
export function previewEvent(now = Date.now()): KouponlyEvent {
  return {
    id: 'local-rsvp-preview',
    title: 'RSVP flow preview (not a real event)',
    startsAt: new Date(now + 7 * 86400000).toISOString(),
    venue: 'Preview venue',
    city: 'Kochi',
    description:
      'This is a local test of registration and email confirmation. Do not attend.',
    image: '/lifestyle/community/friends-1280.webp',
    imageAlt: 'Students at a previous Kouponly community event',
  }
}

export function isUpcoming(event: KouponlyEvent, now = Date.now()) {
  return Date.parse(event.startsAt) > now
}
export function isRegistrationOpen(event: KouponlyEvent, now = Date.now()) {
  return (
    isUpcoming(event, now) &&
    (!event.registrationClosesAt || Date.parse(event.registrationClosesAt) > now)
  )
}
export function eventDate(event: KouponlyEvent) {
  return (
    new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(event.startsAt)) + ' IST'
  )
}
