// Exercises only the loopback sandbox. The temporary event is always removed.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
const base = 'http://127.0.0.1:3001/__local-events/'
const id = 'local-test-' + randomUUID()
async function request(route, options) {
  const response = await fetch(base + route, options)
  if (!response.ok) throw new Error(route + ': ' + response.status + ' ' + await response.text())
  return response.json()
}
const post = (route, value) => request(route, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(value) })
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')
let banner
try {
  const now = Date.now()
  banner = await request('upload', { method:'POST', headers:{'Content-Type':'image/png'}, body:png })
  const event = { id, title:'Local integration test', vendor_id:'local-demo-m7',
    starts_at:new Date(now-60000).toISOString(), ends_at:new Date(now+3600000).toISOString(),
    image_path:banner.url, published:true, category:'Pottery', location:'Doha', description:'Temporary test', payload:{} }
  await post('events', event)
  await post('events', { ...event, title:'Updated local test' })
  assert.equal((await request('public/events?id=' + id))[0].title,'Updated local test')
  assert.equal((await fetch('http://127.0.0.1:3001' + banner.url)).status,200)
  await post('status',{id,status:'registered'})
  await post('status',{id,status:'attended'})
  await post('reflection',{id,reflection:'Made a bowl'})
  assert.equal((await request('participation')).find(p => p.event_id === id).reflection,'Made a bowl')
  await request('photos?event=' + id, { method:'POST', headers:{'Content-Type':'image/png'}, body:png })
  const photo = (await request('photos')).find(p => p.event_id === id)
  assert.ok(photo)
  assert.equal((await fetch(base + 'photo?path=' + encodeURIComponent(photo.storage_path))).status,200)
  assert.ok((await request('history')).some(e => e.id === id))
  console.log('Local event create, discovery, registration, attendance, reflection and photo passed')
} finally {
  await request('events/' + id, { method:'DELETE' })
  if (banner) await fetch('http://127.0.0.1:3001' + banner.url, { method:'DELETE' })
}
assert.ok(!(await request('events')).some(e => e.id === id))
assert.ok(!(await request('participation')).some(p => p.event_id === id))
assert.ok(!(await request('photos')).some(p => p.event_id === id))
console.log('Local event and related data cleanup passed')
