import { isRegistrationOpen, publishedEvents } from '../../src/events'
import { parseRsvp, rsvpEmail, type RsvpRecord } from '../../src/lib/rsvp'
import type { EnquiryPagesFunction } from '../../src/lib/pages-types'

type RsvpStatement = {
  bind(...values: unknown[]): RsvpStatement
  run(): Promise<unknown>
  first<T>(): Promise<T | null>
}
type Env = {
  WAITLIST_DB?: { prepare(sql: string): RsvpStatement }
  RESEND_API_KEY?: string
  ENQUIRY_FROM_EMAIL?: string
  TURNSTILE_SECRET_KEY?: string
}
const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export const onRequestPost: EnquiryPagesFunction<Env> = async ({ request, env }) => {
  if (
    request.headers.get('Origin') !== new URL(request.url).origin ||
    !request.headers.get('Content-Type')?.startsWith('application/json')
  )
    return reply({ error: 'Invalid request.' }, 403)
  if (Number(request.headers.get('Content-Length')) > 16000)
    return reply({ error: 'Request too large.' }, 413)
  let data: unknown
  try {
    const body = await request.text()
    if (body.length > 16000) return reply({ error: 'Request too large.' }, 413)
    data = JSON.parse(body)
  } catch {
    return reply({ error: 'Invalid form data.' }, 400)
  }
  const rsvp = parseRsvp(data)
  if (!rsvp)
    return reply({ error: 'Please enter valid details in all four fields.' }, 400)
  const event = publishedEvents.find((item) => item.id === rsvp.eventId)
  if (!event || !isRegistrationOpen(event))
    return reply({ error: 'RSVPs for this event are not open.' }, 404)
  const db = env.WAITLIST_DB
  if (!db || !env.RESEND_API_KEY || !env.ENQUIRY_FROM_EMAIL || !env.TURNSTILE_SECRET_KEY)
    return reply(
      { error: 'Registration is temporarily unavailable. Please try again later.' },
      503,
    )
  if (!rsvp.token) return reply({ error: 'Please complete verification.' }, 400)
  try {
    const verification = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: rsvp.token,
        }),
      },
    )
    const checked = (await verification.json()) as {
      success?: boolean
      hostname?: string
    }
    if (
      !verification.ok ||
      !checked.success ||
      checked.hostname !== new URL(request.url).hostname
    )
      return reply({ error: 'Verification expired. Please try again.' }, 400)

    // Stable registration identity across retries and duplicate submissions.
    const reference = 'KP-' + crypto.randomUUID().toUpperCase()
    await db
      .prepare(
        'INSERT INTO event_rsvps (event_id, email, name, phone, college, reference) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(event_id,email) DO NOTHING',
      )
      .bind(event.id, rsvp.email, rsvp.name, rsvp.phone, rsvp.college, reference)
      .run()
    const guest = await db
      .prepare(
        'SELECT name, email, phone, college, reference, confirmed_at FROM event_rsvps WHERE event_id = ? AND email = ?',
      )
      .bind(event.id, rsvp.email)
      .first<RsvpRecord>()
    if (!guest) throw new Error('Registration not saved')
    // Always return the same status for a confirmed registration; do not disclose
    // any existing personal details or reference to an unauthenticated browser.
    if (guest.confirmed_at) return reply({ ok: true })
    const mail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `rsvp-${guest.reference}`,
      },
      body: JSON.stringify({
        from: env.ENQUIRY_FROM_EMAIL,
        to: [guest.email],
        reply_to: 'info@kouponly.in',
        ...rsvpEmail(event, guest),
      }),
    })
    if (!mail.ok)
      return reply(
        {
          error:
            'Your registration was saved, but the confirmation email could not be sent. Please retry using the same email address.',
        },
        502,
      )
    await db
      .prepare(
        "UPDATE event_rsvps SET confirmed_at = datetime('now') WHERE event_id = ? AND email = ? AND confirmed_at IS NULL",
      )
      .bind(event.id, guest.email)
      .run()
    return reply({ ok: true })
  } catch {
    return reply(
      {
        error:
          'We could not complete your RSVP. Please retry with the same email address.',
      },
      502,
    )
  }
}
