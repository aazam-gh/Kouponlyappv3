import { supabase } from '@/lib/supabase'
import { uploadImage, deletePublicMedia } from '@/lib/upload'

export const localEvents = import.meta.env?.DEV && import.meta.env?.MODE === 'events-local'
const base = '/__local-events/'
async function localRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(base + path, init)
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Local event operation failed')
  return response.json() as Promise<T>
}
export type EventRow = {
  id: string; title: string; description: string; location: string; category: string;
  vendor_id: string | null; starts_at: string | null; ends_at: string | null;
  venue_latitude?: number | null; venue_longitude?: number | null;
  image_path: string | null; published: boolean; payload: Record<string, any>;
}
export async function loadEventAdmin() {
  if (localEvents) {
    const [events, vendors, metrics] = await Promise.all([
      localRequest<EventRow[]>('events'), localRequest<{id:string;name:string}[]>('vendors'),
      localRequest<{event_id:string;registrations:number;attendances:number;photos:number}[]>('metrics'),
    ])
    return { events, vendors, metrics, metricsError: false }
  }
  const [events, vendors, metrics] = await Promise.all([
    supabase.from('kouponly_events').select('*').order('starts_at'),
    supabase.from('kouponly_vendors').select('id,name').order('name'),
    supabase.rpc('kouponly_event_metrics'),
  ])
  if (events.error || vendors.error) throw events.error || vendors.error
  return { events: (events.data ?? []) as EventRow[], vendors: (vendors.data ?? []) as {id:string;name:string}[],
    metrics: (metrics.data ?? []) as {event_id:string;registrations:number;attendances:number;photos:number}[], metricsError: !!metrics.error }
}
export async function saveEventRows(rows: EventRow[]) {
  if (localEvents) {
    for (const row of rows) await localRequest('events', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(row) })
    return
  }
  const { error } = await supabase.from('kouponly_events').upsert(rows)
  if (error) throw error
}
export async function deleteEventRow(id: string) {
  if (localEvents) { await localRequest('events/' + encodeURIComponent(id), { method:'DELETE' }); return true }
  const { data, error } = await supabase.rpc('kouponly_delete_event', { p_event_id: id })
  if (error) throw error
  const paths = (data ?? []) as string[]
  if (paths.length) {
    const { error: storageError } = await supabase.storage.from('kouponly-event-photos').remove(paths)
    if (storageError) return false
  }
  return true
}
export async function uploadEventBanner(path: string, file: File) {
  if (localEvents) return (await localRequest<{url:string}>('upload', { method:'POST', headers:{ 'Content-Type':file.type }, body:file })).url
  return uploadImage(path, file, { maxWidth:1600, quality:0.82, versioned:true })
}
export async function deleteEventBanner(url: string) {
  if (localEvents) {
    if (url.startsWith(base + 'media/')) await localRequest(url.slice(base.length), { method:'DELETE' })
    return
  }
  await deletePublicMedia(url)
}
