import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost } from '../../functions/api/enquiry'

const form = {
  kind: 'vendor',
  name: 'QA user',
  email: 'qa@example.invalid',
  business: 'Test business',
  phone: '+91 9876543210',
  city: 'Kochi',
  category: 'Other',
  token: 'test-token',
}
const environment = {
  RESEND_API_KEY: 'test-key',
  ENQUIRY_FROM_EMAIL: 'test@example.invalid',
  TURNSTILE_SECRET_KEY: 'test-secret',
}
function context(data: Record<string, unknown>, env = environment) {
  return {
    request: new Request('https://kouponly.in/api/enquiry', {
      method: 'POST',
      headers: { Origin: 'https://kouponly.in', 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
    env,
    waitUntil: vi.fn(),
  } as unknown as Parameters<typeof onRequestPost>[0]
}
afterEach(() => vi.unstubAllGlobals())
describe('production application delivery handler (mocked external services)', () => {
  it('verifies the challenge and delivers the application to the team email', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ success: true, hostname: 'kouponly.in' }))
      .mockResolvedValueOnce(Response.json({ id: 'mail-test' }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await onRequestPost(context(form))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const mail = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(mail.to).toEqual(['info@kouponly.in'])
    expect(mail.reply_to).toBe(form.email)
    expect(mail.subject).toBe('New Kouponly vendor application')
    expect(mail.text).toContain('Phone: +91 9876543210')
  })
  it('delivers campus ambassador applications to the same team inbox', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ success: true, hostname: 'kouponly.in' }))
      .mockResolvedValueOnce(Response.json({ id: 'mail-ambassador-test' }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await onRequestPost(
      context({
        kind: 'ambassador',
        name: 'QA student',
        email: 'qa@example.invalid',
        campus: 'QA university',
        city: 'Kochi',
        message: 'Local QA only',
        token: 'test-token',
      }),
    )
    expect(res.status).toBe(200)
    const mail = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(mail.to).toEqual(['info@kouponly.in'])
    expect(mail.reply_to).toBe('qa@example.invalid')
    expect(mail.subject).toBe('New Kouponly Campus Ambassador application')
    expect(mail.text).toContain('College or university: QA university')
  })
  it('does not report success when the email service fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ success: true, hostname: 'kouponly.in' }))
        .mockResolvedValueOnce(
          Response.json({ error: 'Provider unavailable' }, { status: 503 }),
        ),
    )
    const res = await onRequestPost(context(form))
    expect(res.status).toBe(502)
  })
  it('does not report success without deployment credentials', async () => {
    const res = await onRequestPost(
      context(form, {
        RESEND_API_KEY: '',
        ENQUIRY_FROM_EMAIL: '',
        TURNSTILE_SECRET_KEY: '',
      }),
    )
    expect(res.status).toBe(503)
  })
})
