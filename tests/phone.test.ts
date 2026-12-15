import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHmac } from 'node:crypto'
import { once } from 'node:events'

// Keep the app, signature verifier, planner, groups, sessions and serialization real.
// Only the two external destinations are intercepted, before loading any server code.
test('a signed iMessage and a browser get the same plan; only the signed DM counts', async (t) => {
  const key = Buffer.alloc(32, 17)
  Object.assign(process.env, {
    YN_DATA: ':memory:',
    NODE_ENV: 'production',
    LINQ_PHONE_NUMBER: '+12025550174',
    LINQ_API_KEY: 'test-only',
    LINQ_WEBHOOK_SECRET: 'whsec_' + key.toString('base64'),
    PUBLIC_URL: 'https://yesternest.example',
    MS_INGEST_KEY: 'test-ingest',
    MS_PROJECT_ID: 'unit-test',
    NEBIUS_API_KEY: '',
  })
  const deliver = globalThis.fetch
  const outbound: Request[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    outbound.push(new Request(url, init))
    return Response.json({ id: randomUUID() })
  })
  const { app } = await import('../server/app.ts')
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const addr = server.address()
  assert(addr && typeof addr !== 'string')
  const base = `http://127.0.0.1:${addr.port}`
  const phone = '+12025550143'
  const chat = randomUUID()
  function event(message: string) {
    const id = randomUUID()
    const stamp = String(Math.floor(Date.now() / 1000))
    const body = JSON.stringify({
      api_version: 'v3',
      webhook_version: '2026-02-03',
      event_type: 'message.received',
      event_id: id,
      created_at: new Date().toISOString(),
      trace_id: randomUUID(),
      partner_id: 'fixture',
      data: {
        id: randomUUID(),
        chat: {
          id: chat,
          is_group: false,
          owner_handle: { handle: process.env.LINQ_PHONE_NUMBER, is_me: true },
        },
        direction: 'inbound',
        sender_handle: { handle: phone, is_me: false },
        service: 'iMessage',
        parts: [{ type: 'text', value: message }],
        sent_at: new Date().toISOString(),
      },
    })
    const signature = createHmac('sha256', key).update(`${id}.${stamp}.${body}`).digest('base64')
    return () =>
      deliver(base + '/api/linq/webhook', {
        method: 'POST',
        body,
        headers: {
          'content-type': 'application/json',
          'webhook-id': id,
          'webhook-timestamp': stamp,
          'webhook-signature': 'v1,' + signature,
        },
      })
  }
  const home = await (await deliver(base + '/')).text()
  assert.match(home, /u\.js" data-project="unit-test"/)
  assert.doesNotMatch(home, /test-ingest/)
  const message = 'A free photo walk on the Brooklyn waterfront'
  const browser = await deliver(base + '/api/brain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  })
  const { reply } = await browser.json()
  assert.match(reply, /Brooklyn|Coney/)
  assert.equal(outbound.length, 0)
  const start = event('START')
  assert.ok((await start()).ok)
  assert.ok((await start()).ok)
  assert.ok((await event(message)()).ok)
  const counts = outbound.filter(
    (r) => r.url === 'https://app.merryshipmas.com/api/v1/public/users',
  )
  const texts = outbound.filter((r) => r.url.includes(`/chats/${chat}/messages`))
  assert.equal(counts.length, 2)
  assert.equal(await counts[0].text(), await counts[1].text())
  const messages = (await Promise.all(texts.map((r) => r.text()))).join('\n')
  assert.ok(messages.includes(JSON.stringify(reply)))
  assert.match(messages, /\/api\/linq\/photos\/\w+\.jpg/)
  assert.match(messages, /Yesternest/)
  const mirror = await (await deliver(base + '/api/turns')).text()
  assert.equal(mirror.includes(phone), false)
  assert.equal(mirror.includes(message), false)
  assert.equal(JSON.parse(mirror).turns.length, 3)
})
