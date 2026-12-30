// Explicit development opt-in. Never route production builds to the local sandbox.
const configured = process.env.EXPO_PUBLIC_LOCAL_EVENTS_URL?.trim()
export const localEventsUrl = __DEV__ && configured && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2):3001\/?$/.test(configured)
  ? configured.replace(/\/$/, '') : undefined
export const localEventUser = '00000000-0000-4000-8000-000000000001'
export function eventUserId(userId?: string) { return localEventsUrl ? localEventUser : userId }
export async function localEventRequest<T>(route: string, init?: RequestInit): Promise<T> {
  if (!localEventsUrl) throw new Error('Local event sandbox is disabled')
  const response = await fetch(localEventsUrl + '/__local-events/' + route, init)
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Local event request failed')
  return response.json() as Promise<T>
}
export function localEventPost<T>(route: string, value: unknown) {
  return localEventRequest<T>(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
}
export function localPhotoUrl(path: string) {
  return localEventsUrl + '/__local-events/photo?path=' + encodeURIComponent(path)
}
