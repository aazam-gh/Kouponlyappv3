import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseRsvp, rsvpEmail } from './rsvp'
import { previewEvent, isRegistrationOpen } from '../events'
import { onRequestPost } from '../../functions/api/rsvp'

vi.mock('../events', async (importOriginal) => {
  const original = await importOriginal<typeof import('../events')>()
  return {
    ...original,
    publishedEvents: [
      { ...original.previewEvent(), id: 'test-event', title: 'Test event' },
    ],
  }
})

const form = {
  eventId: 'test-event',
  name: 'Local test',
  email: 'QA@example.invalid',
  phone: '+91 9876543210',
  college: 'Test college',
  token: 'test-token',
}
const env = {
  RESEND_API_KEY: 'test-key',
  ENQUIRY_FROM_EMAIL: 'test@example.invalid',
  TURNSTILE_SECRET_KEY: 'test-secret',
}
const record = {
  name: form.name,
  email: form.email.toLowerCase(),
  phone: form.phone,
  college: form.college,
  reference: 'KP-TEST',
  confirmed_at: null,
}

function database(confirmed = false) {
  const run = vi.fn().mockResolvedValue({})
  const first = vi
    .fn()
    .mockResolvedValue({ ...record, confirmed_at: confirmed ? '2026-12-27' : null })
  const statement = { run, first, bind: vi.fn() }
  statement.bind.mockReturnValue(statement)
  return { prepare: vi.fn().mockReturnValue(statement), run, first }
}
function context(
  data: Record<string, unknown>,
  db = database(),
  origin = 'https://kouponly.in',
) {
  return {
    request: new Request('https://kouponly.in/api/rsvp', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    env: { ...env, WAITLIST_DB: db },
    waitUntil: vi.fn(),
  }
}
function mockEmail(success = true) {
  const mock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ success: true, hostname: 'kouponly.in' }))
    .mockResolvedValueOnce(
      Response.json({ id: 'mail-test' }, { status: success ? 200 : 503 }),
    )
  vi.stubGlobal('fetch', mock)
  return mock
}
afterEach(() => vi.unstubAllGlobals())

describe('Event RSVP', () => {
  it('validates all four fields and normalizes email for duplicate prevention', () => {
    expect(parseRsvp(form)?.email).toBe('qa@example.invalid')
    for (const field of ['name', 'email', 'phone', 'college'])
      expect(parseRsvp({ ...form, [field]: '' })).toBeNull()
    expect(parseRsvp({ ...form, phone: '123' })).toBeNull()
    expect(parseRsvp({ ...form, honeypot: 'spam' })).toBeNull()
  })
  it('closes registration after the configured deadline', () => {
    const event = previewEvent()
    expect(
      isRegistrationOpen({
        ...event,
        registrationClosesAt: new Date(Date.now() - 1000).toISOString(),
      }),
    ).toBe(false)
  })
  it('includes the event, reference and required check-in email instruction', () => {
    expect(rsvpEmail(previewEvent(), record).text).toContain(
      'Please show this confirmation email at the event entrance',
    )
    expect(rsvpEmail(previewEvent(), record).text).toContain('KP-TEST')
  })
  it('stores registration and emails the attendee using a stable idempotency key', async () => {
    const mock = mockEmail()
    const db = database()
    const res = await onRequestPost(context(form, db))
    expect(res.status).toBe(200)
    expect(db.prepare.mock.calls[0][0]).toContain('ON CONFLICT')
    expect(db.run).toHaveBeenCalledTimes(2)
    const payload = JSON.parse(mock.mock.calls[1][1].body)
    expect(payload.to).toEqual(['qa@example.invalid'])
    expect(payload.text).toContain('KP-TEST')
    expect(mock.mock.calls[1][1].headers['Idempotency-Key']).toBe('rsvp-KP-TEST')
  })
  it('does not confirm when email fails', async () => {
    mockEmail(false)
    const db = database()
    expect((await onRequestPost(context(form, db))).status).toBe(502)
    expect(db.run).toHaveBeenCalledTimes(1)
  })
  it('does not send another email for an existing confirmed registration', async () => {
    const mock = mockEmail()
    expect((await onRequestPost(context(form, database(true)))).status).toBe(200)
    expect(mock).toHaveBeenCalledTimes(1)
  })
  it('rejects nonpublished and preview-only events on the production handler', async () => {
    expect(
      (await onRequestPost(context({ ...form, eventId: 'local-rsvp-preview' }))).status,
    ).toBe(404)
  })
  it('rejects cross-origin requests', async () => {
    expect(
      (await onRequestPost(context(form, database(), 'https://example.invalid'))).status,
    ).toBe(403)
  })
})
