import {
  contactEmail,
  emailContent,
  parseEnquiry,
  submissionEvent,
} from '../../src/lib/enquiry'
import { countConversion } from './track'
import type { ConversionDatabase, EnquiryPagesFunction } from '../../src/lib/pages-types'

type Env = {
  RESEND_API_KEY?: string
  ENQUIRY_FROM_EMAIL?: string
  TURNSTILE_SECRET_KEY?: string
  WAITLIST_DB?: ConversionDatabase
}
const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
export const onRequestPost: EnquiryPagesFunction<Env> = async ({
  request,
  env,
  waitUntil,
}) => {
  if (
    request.headers.get('Origin') !== new URL(request.url).origin ||
    !request.headers.get('Content-Type')?.startsWith('application/json')
  )
    return reply({ error: 'Invalid request.' }, 403)
  if (Number(request.headers.get('Content-Length')) > 16000)
    return reply({ error: 'Message too long.' }, 413)
  let data: unknown
  try {
    const body = await request.text()
    if (body.length > 16000) return reply({ error: 'Message too long.' }, 413)
    data = JSON.parse(body)
  } catch {
    return reply({ error: 'Invalid form data.' }, 400)
  }
  const enquiry = parseEnquiry(data)
  if (!enquiry)
    return reply(
      { error: 'Please fill in all required fields with valid information.' },
      400,
    )
  if (!env.TURNSTILE_SECRET_KEY || !env.RESEND_API_KEY || !env.ENQUIRY_FROM_EMAIL)
    return reply(
      {
        error:
          'Online enquiries are temporarily unavailable. Please email info@kouponly.in.',
      },
      503,
    )
  if (!enquiry.token) return reply({ error: 'Please complete verification.' }, 400)
  try {
    const verification = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: enquiry.token,
        }),
      },
    )
    const result = (await verification.json()) as { success?: boolean; hostname?: string }
    if (
      !verification.ok ||
      !result.success ||
      result.hostname !== new URL(request.url).hostname
    )
      return reply({ error: 'Verification expired. Please try again.' }, 400)
    const mail = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.ENQUIRY_FROM_EMAIL,
        to: [contactEmail],
        reply_to: enquiry.email,
        ...emailContent(enquiry),
      }),
    })
    if (!mail.ok)
      return reply(
        {
          error:
            'Could not deliver your message. Please email info@kouponly.in or try again.',
        },
        502,
      )
    if (env.WAITLIST_DB)
      waitUntil(
        countConversion(
          env.WAITLIST_DB,
          submissionEvent(enquiry.kind),
          enquiry.kind === 'vendor'
            ? '/brands'
            : enquiry.kind === 'ambassador'
              ? '/careers'
              : '/contact',
        ).catch(() => {}),
      )
    return reply({ ok: true })
  } catch {
    return reply(
      {
        error:
          'Could not reach our email service. Please try again or email us directly.',
      },
      502,
    )
  }
}
