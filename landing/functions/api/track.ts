import { conversionPage, publicEvents, type ConversionEvent } from '../../src/lib/enquiry'
import type { ConversionDatabase, EnquiryPagesFunction } from '../../src/lib/pages-types'
export async function countConversion(
  db: ConversionDatabase,
  event: ConversionEvent,
  source?: unknown,
) {
  const page = conversionPage(source)
  const write = (key: string) =>
    db
      .prepare(
        'INSERT INTO conversion_metrics (day, event, count) VALUES (?, ?, 1) ON CONFLICT(day,event) DO UPDATE SET count=count+1',
      )
      .bind(new Date().toISOString().slice(0, 10), key)
      .run()
  await write(event)
  if (page) await write(`${event}@${page}`)
}
export const onRequestPost: EnquiryPagesFunction<{
  WAITLIST_DB?: ConversionDatabase
}> = async ({ request, env }) => {
  if (request.headers.get('Origin') !== new URL(request.url).origin)
    return new Response(null, { status: 403 })
  if (Number(request.headers.get('Content-Length')) > 512)
    return new Response(null, { status: 413 })
  try {
    const body = await request.text()
    if (body.length > 512) return new Response(null, { status: 413 })
    const { event, page } = JSON.parse(body)
    if (!publicEvents.includes(event)) return new Response(null, { status: 400 })
    if (env.WAITLIST_DB) await countConversion(env.WAITLIST_DB, event, page)
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 503 })
  }
}
