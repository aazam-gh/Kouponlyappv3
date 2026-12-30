export const publicEvents = [
  'download_click',
  'ios_store_click',
  'android_store_click',
  'instagram_main_click',
  'linkedin_click',
  'instagram_india_click',
  'whatsapp_click',
  'vendor_apply_click',
  'ambassador_apply_click',
  'contact_click',
  'email_click',
] as const
export const conversionEvents = [
  ...publicEvents,
  'vendor_submitted',
  'ambassador_submitted',
  'enquiry_submitted',
] as const
export type ConversionEvent = (typeof conversionEvents)[number]
export const conversionPages = [
  '/',
  '/students',
  '/brands',
  '/community',
  '/events',
  '/founders',
  '/investment',
  '/careers',
  '/contact',
  '/download',
  '/support',
  '/privacy',
  '/terms',
  '/delete-account',
] as const
export function conversionPage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const path = value.replace(/\/$/, '') || '/'
  return (conversionPages as readonly string[]).includes(path) ? path : undefined
}
export function submissionEvent(kind: string): ConversionEvent {
  return kind === 'vendor'
    ? 'vendor_submitted'
    : kind === 'ambassador'
      ? 'ambassador_submitted'
      : 'enquiry_submitted'
}
export const contactEmail = 'info@kouponly.in'
export function parseEnquiry(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const data = value as Record<string, unknown>
  const read = (key: string, max: number) =>
    typeof data[key] === 'string' && data[key].length <= max ? data[key].trim() : ''
  const kind = read('kind', 20)
  const name = read('name', 100)
  const email = read('email', 254)
  const business = read('business', 160)
  const city = read('city', 120)
  const campus = read('campus', 160)
  const phone = read('phone', 40)
  const category = read('category', 100)
  const website = read('website', 400)
  const message = read('message', 2000)
  const token = read('token', 2048)
  if (
    data.honeypot ||
    !['vendor', 'general', 'ambassador'].includes(kind) ||
    !name ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    (kind === 'general' && !message) ||
    (kind === 'ambassador' && (!campus || !city || !message)) ||
    (kind === 'vendor' &&
      (!business ||
        !city ||
        !/^\+?[0-9 ()-]+$/.test(phone) ||
        phone.replace(/\D/g, '').length < 7 ||
        phone.replace(/\D/g, '').length > 15))
  )
    return null
  return {
    kind,
    name,
    email,
    business,
    city,
    campus,
    phone,
    category,
    website,
    message,
    token,
  }
}
export type Enquiry = NonNullable<ReturnType<typeof parseEnquiry>>
export function emailContent(enquiry: Enquiry) {
  const vendor = enquiry.kind === 'vendor'
  return {
    subject: vendor
      ? 'New Kouponly vendor application'
      : enquiry.kind === 'ambassador'
        ? 'New Kouponly Campus Ambassador application'
        : enquiry.category === 'student-creator'
          ? 'New Kouponly student creator enquiry'
          : 'New Kouponly website enquiry',
    text: [
      `Name: ${enquiry.name}`,
      `Email: ${enquiry.email}`,
      ...(vendor
        ? [
            `Business: ${enquiry.business}`,
            `City: ${enquiry.city}`,
            `Phone: ${enquiry.phone}`,
            ...(enquiry.category ? [`Category: ${enquiry.category}`] : []),
            `Website / Instagram: ${enquiry.website || 'Not provided'}`,
          ]
        : []),
      ...(enquiry.kind === 'ambassador'
        ? [`College or university: ${enquiry.campus}`, `City: ${enquiry.city}`]
        : []),
      '',
      enquiry.message,
    ].join('\n'),
  }
}
export function track(event: ConversionEvent) {
  if (typeof window === 'undefined') return
  const body = JSON.stringify({ event, page: conversionPage(window.location.pathname) })
  if (
    typeof navigator.sendBeacon === 'function' &&
    navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }))
  )
    return
  void fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {})
}
