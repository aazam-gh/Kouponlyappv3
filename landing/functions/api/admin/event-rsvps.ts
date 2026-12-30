import {
  hasAdminConfiguration,
  hasValidAdminSession,
  type AdminEnv,
} from '../../../src/lib/admin-auth'

type Env = AdminEnv & { WAITLIST_DB?: D1Database }
const cell = (value: unknown) => {
  let str = String(value ?? '')
  // Spreadsheet formula injection protection for user-submitted text.
  if (/^[\s]*[=+@-]/.test(str) || /^[\t\r\n]/.test(str)) str = "'" + str
  return '"' + str.replaceAll('"', '""') + '"'
}
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!hasAdminConfiguration(env))
    return new Response('Admin access is not configured.', { status: 503 })
  if (!(await hasValidAdminSession(request.headers.get('Cookie'), env)))
    return new Response('Sign in first.', { status: 401 })
  if (!env.WAITLIST_DB)
    return new Response('Event storage is not configured.', { status: 503 })
  try {
    const result = await env.WAITLIST_DB.prepare(
      'SELECT event_id, reference, name, email, phone, college, created_at, confirmed_at FROM event_rsvps ORDER BY event_id, created_at',
    ).all<Record<string, unknown>>()
    const columns = [
      'event_id',
      'reference',
      'name',
      'email',
      'phone',
      'college',
      'created_at',
      'confirmed_at',
    ]
    const rows = [
      columns,
      ...result.results.map((row) => columns.map((column) => row[column])),
    ]
    return new Response(
      rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n',
      {
        headers: {
          'Cache-Control': 'no-store',
          'Content-Disposition': 'attachment; filename="kouponly-event-rsvps.csv"',
          'Content-Type': 'text/csv; charset=utf-8',
        },
      },
    )
  } catch {
    return new Response('Unable to export event registrations.', { status: 500 })
  }
}
