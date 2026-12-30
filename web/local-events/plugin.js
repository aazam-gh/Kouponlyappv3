import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile, unlink, realpath } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const root = path.dirname(fileURLToPath(import.meta.url))
const uploads = path.resolve(root, '../.local-events/uploads')
const demoUser = '00000000-0000-4000-8000-000000000001'
const quote = value => value == null ? 'null' : "'" + String(value).replaceAll("'", "''") + "'"
const connection = ['-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','55439','-d','postgres']
let verified
async function sql(statement) {
  verified ??= (async () => {
    const { stdout } = await exec('psql', [...connection,'-c','show data_directory'])
    if (await realpath(stdout.trim()) !== await realpath(path.resolve(root,'../.local-events/pgdata'))) throw new Error('Unexpected database instance')
  })().catch(error => { verified = undefined; throw error })
  await verified
  const { stdout } = await exec('psql', [...connection,'-c',statement], { maxBuffer: 4 * 1024 * 1024 })
  return stdout.trim()
}
async function rows(query, demo = false) {
  const prefix = demo ? 'set "request.jwt.claim.sub" = ' + quote(demoUser) + '; ' : ''
  return JSON.parse(await sql(prefix + "select coalesce(json_agg(q),'[]'::json) from (" + query + ") q"))
}
async function body(req, limit = 6 * 1024 * 1024) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new Error('Request too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
export function localEventsPlugin() {
  return {
    name: 'local-events-cms',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        if (!url.pathname.startsWith('/__local-events/')) return next()
        const origin = req.headers.origin
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          res.statusCode = 403; res.end(); return
        }
        if (origin) res.setHeader('Access-Control-Allow-Origin', origin)
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        res.setHeader('Cache-Control', 'no-store')
        const send = (data, status = 200) => {
          res.statusCode = status
          res.setHeader('Content-Type','application/json')
          res.end(JSON.stringify(data))
        }
        if (req.method === 'OPTIONS') return send({})
        try {
          const route = url.pathname.slice('/__local-events/'.length)
          if (req.method === 'GET' && route === 'events') {
            return send(await rows('select * from public.kouponly_events order by starts_at nulls last'))
          }
          if (req.method === 'GET' && route === 'vendors') {
            return send(await rows('select id,name from public.kouponly_vendors order by name'))
          }
          if (req.method === 'GET' && route === 'metrics') {
            return send(await rows('select e.id as event_id,count(p.user_id) as registrations,count(p.user_id) filter(where p.status=\'attended\') as attendances,(select count(*) from public.kouponly_event_photos f where f.event_id=e.id) as photos from public.kouponly_events e left join public.kouponly_event_participation p on p.event_id=e.id group by e.id'))
          }
          if (req.method === 'GET' && route === 'public/events') {
            const vendor = url.searchParams.get('vendor')
            const id = url.searchParams.get('id')
            return send(await rows("select e.*,e.payload->>'link' as link,json_build_object('name',v.name) as vendor from public.kouponly_events e join public.kouponly_vendors v on v.id=e.vendor_id where e.published and e.starts_at is not null" + (vendor ? ' and e.vendor_id=' + quote(vendor) : '') + (id ? ' and e.id=' + quote(id) : '') + ' order by e.starts_at'))
          }
          if (req.method === 'GET' && route === 'participation') {
            return send(await rows('select * from public.kouponly_event_participation where user_id=' + quote(demoUser), true))
          }
          if (req.method === 'GET' && route === 'photos') {
            return send(await rows('select * from public.kouponly_event_photos where user_id=' + quote(demoUser) + ' order by created_at desc', true))
          }
          if (req.method === 'GET' && route === 'history') {
            return send(await rows('select * from public.kouponly_my_attended_events()', true))
          }
          if (req.method === 'POST' && (route === 'check-in' || route === 'status' || route === 'reflection' || route === 'shared')) {
            const input = JSON.parse((await body(req, 16384)).toString())
            if (route === 'status' && input.status === 'attended') return send({ error: 'Use location check-in' },400)
            const fn = route === 'check-in' ? 'public.kouponly_check_in_event(' + quote(input.id) + ',' + quote(input.latitude) + ',' + quote(input.longitude) + ',' + quote(input.accuracy) + ')'
              : route === 'status' ? 'public.kouponly_set_event_status(' + quote(input.id) + ',' + quote(input.status) + ')'
              : route === 'shared' ? 'public.kouponly_mark_event_shared(' + quote(input.id) + ')'
              : 'public.kouponly_save_event_reflection(' + quote(input.id) + ',' + quote(input.reflection) + ')'
            await sql('set "request.jwt.claim.sub" = ' + quote(demoUser) + '; select ' + fn + ';')
            return send({ ok:true })
          }
          if (req.method === 'POST' && route === 'photos') {
            const eventId = url.searchParams.get('event')
            const type = (req.headers['content-type'] || '').split(';')[0]
            const ext = { 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' }[type]
            if (!eventId || !ext) return send({ error:'Invalid photo' },400)
            const bytes = await body(req,5*1024*1024)
            if (!bytes.length) return send({ error:'Empty photo' },400)
            const allowed = await rows("select 1 as ok from public.kouponly_event_participation where event_id=" + quote(eventId) + " and user_id=" + quote(demoUser) + " and status='attended'")
            if (!allowed.length) return send({ error:'Attend the event first' },403)
            const name = randomUUID() + '.' + ext
            const storagePath = demoUser + '/' + eventId + '/' + name
            const { mkdir } = await import('node:fs/promises')
            await mkdir(uploads,{ recursive:true })
            await writeFile(path.join(uploads,name),bytes,{ flag:'wx' })
            try {
              await sql("begin; insert into storage.objects(bucket_id,name) values ('kouponly-event-photos'," + quote(storagePath) + '); insert into public.kouponly_event_photos(event_id,user_id,storage_path) values (' + quote(eventId) + ',' + quote(demoUser) + ',' + quote(storagePath) + '); commit;')
            } catch (error) { await unlink(path.join(uploads,name)).catch(() => {}); throw error }
            return send({ ok:true, storagePath })
          }
          if (req.method === 'GET' && route === 'photo') {
            const storagePath = url.searchParams.get('path') || ''
            const found = await rows('select storage_path from public.kouponly_event_photos where user_id=' + quote(demoUser) + ' and storage_path=' + quote(storagePath))
            if (!found.length) return send({ error:'Photo not found' },404)
            const name = storagePath.split('/').at(-1)
            if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return send({ error:'Invalid photo' },400)
            const bytes = await readFile(path.join(uploads,name))
            res.setHeader('Content-Type', name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp')
            res.end(bytes); return
          }
          if (req.method === 'POST' && route === 'events') {
            const input = JSON.parse((await body(req, 1024 * 1024)).toString())
            if (!input.id || !input.title || (input.published && (!input.vendor_id || !input.starts_at || !input.ends_at || !input.location || !input.description || new Date(input.ends_at) <= new Date(input.starts_at)))) return send({ error: 'Invalid event' },400)
            const lat = input.venue_latitude, lng = input.venue_longitude
            if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180))) return send({ error: 'Invalid venue coordinates' },400)
            const values = ['id','title','starts_at','ends_at','image_path','vendor_id','category','location','description'].map(k => quote(input[k]))
            await sql('insert into public.kouponly_events(id,title,starts_at,ends_at,image_path,vendor_id,category,location,description,published,payload) values (' +
              values.map((v,i) => v === 'null' && i >= 6 ? "''" : v).join(',') + ',' + (input.published === true ? 'true' : 'false') + ',' + quote(JSON.stringify(input.payload || {})) + "::jsonb) on conflict(id) do update set title=excluded.title,starts_at=excluded.starts_at,ends_at=excluded.ends_at,image_path=excluded.image_path,vendor_id=excluded.vendor_id,category=excluded.category,location=excluded.location,description=excluded.description,published=excluded.published,payload=excluded.payload,updated_at=now()")
            await sql('update public.kouponly_events set venue_latitude=' + quote(lat) + ', venue_longitude=' + quote(lng) + ' where id=' + quote(input.id))
            return send({ ok: true })
          }
          if (req.method === 'DELETE' && route.startsWith('events/')) {
            const id = decodeURIComponent(route.slice(7))
            // Only the isolated local database is addressed. Remove dependent local records first.
            const photos = await rows('select storage_path from public.kouponly_event_photos where event_id=' + quote(id))
            const banners = await rows('select image_path from public.kouponly_events where id=' + quote(id))
            await sql("begin; delete from storage.objects where bucket_id='kouponly-event-photos' and name in (select storage_path from public.kouponly_event_photos where event_id=" + quote(id) + '); delete from public.kouponly_event_photos where event_id=' + quote(id) + '; delete from public.kouponly_event_participation where event_id=' + quote(id) + '; delete from public.kouponly_events where id=' + quote(id) + '; commit;')
            for (const item of photos) {
              const name = item.storage_path.split('/').at(-1)
              if (/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) await unlink(path.join(uploads,name)).catch(() => {})
            }
            for (const item of banners) {
              const name = item.image_path?.split('/__local-events/media/')[1]
              if (name && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) await unlink(path.join(uploads,name)).catch(() => {})
            }
            return send({ ok: true })
          }
          if (req.method === 'POST' && route === 'upload') {
            const type = (req.headers['content-type'] || '').split(';')[0]
            const ext = { 'image/jpeg':'jpg','image/png':'png','image/webp':'webp' }[type]
            if (!ext) return send({ error: 'Use JPEG, PNG or WebP' },400)
            const bytes = await body(req, 5 * 1024 * 1024)
            if (!bytes.length) return send({ error: 'Empty image' },400)
            const { mkdir } = await import('node:fs/promises')
            await mkdir(uploads,{ recursive: true })
            const name = randomUUID() + '.' + ext
            await writeFile(path.join(uploads,name),bytes,{ flag:'wx' })
            return send({ url: '/__local-events/media/' + name })
          }
          if (route.startsWith('media/')) {
            const name = route.slice(6)
            if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return send({ error: 'Invalid media' },400)
            if (req.method === 'DELETE') { await unlink(path.join(uploads,name)).catch(() => {}); return send({ ok:true }) }
            if (req.method === 'GET') {
              const bytes = await readFile(path.join(uploads,name))
              res.setHeader('Content-Type', name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp')
              res.end(bytes); return
            }
          }
          send({ error: 'Not found' },404)
        } catch (error) {
          console.error('[local events]', error.message)
          send({ error: 'Local event operation failed' },500)
        }
      })
    },
  }
}
