import {
  hasAdminConfiguration,
  hasValidAdminSession,
  type AdminEnv,
} from '../../../src/lib/admin-auth'
export const onRequestGet: PagesFunction<
  AdminEnv & { WAITLIST_DB?: D1Database }
> = async ({ request, env }) => {
  const response = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!hasAdminConfiguration(env) || !env.WAITLIST_DB)
    return response({ error: 'Not configured.' }, 503)
  if (!(await hasValidAdminSession(request.headers.get('Cookie'), env)))
    return response({ error: 'Sign in required.' }, 401)
  try {
    const { results } = await env.WAITLIST_DB.prepare(
      "SELECT event, SUM(count) AS count FROM conversion_metrics WHERE day >= date('now','-29 days') GROUP BY event ORDER BY event",
    ).all()
    return response({ days: 30, metrics: results })
  } catch {
    return response({ error: 'Metrics unavailable.' }, 503)
  }
}
