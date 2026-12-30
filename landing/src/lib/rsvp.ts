import { eventDate, type KouponlyEvent } from '../events'

export function parseRsvp(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const data = value as Record<string, unknown>
  const read = (key: string, max: number) =>
    typeof data[key] === 'string' && data[key].length <= max ? data[key].trim() : ''
  const eventId = read('eventId', 100)
  const name = read('name', 100)
  const email = read('email', 254).toLowerCase()
  const phone = read('phone', 40)
  const college = read('college', 160)
  const token = read('token', 2048)
  const digits = phone.replace(/\D/g, '')
  if (
    data.honeypot ||
    !/^[a-z0-9-]+$/.test(eventId) ||
    !name ||
    !college ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\+?[0-9 ()-]+$/.test(phone) ||
    digits.length < 7 ||
    digits.length > 15
  )
    return null
  return { eventId, name, email, phone, college, token }
}

export type Rsvp = NonNullable<ReturnType<typeof parseRsvp>>
export type RsvpRecord = Pick<Rsvp, 'name' | 'email' | 'phone' | 'college'> & {
  reference: string
  confirmed_at: string | null
}

export function rsvpEmail(
  event: KouponlyEvent,
  guest: Pick<RsvpRecord, 'name' | 'reference'>,
) {
  return {
    subject: 'Your Kouponly event RSVP is confirmed',
    text: [
      `Hi ${guest.name},`,
      '',
      'Your RSVP is confirmed. We look forward to seeing you!',
      '',
      event.title,
      eventDate(event),
      `${event.venue}, ${event.city}`,
      `Registration reference: ${guest.reference}`,
      '',
      'Please show this confirmation email at the event entrance for check-in.',
      'Keep it available on your phone or bring a printed copy.',
      '',
      'Questions? Email info@kouponly.in.',
      'Kouponly',
    ].join('\n'),
  }
}
