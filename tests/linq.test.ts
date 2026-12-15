import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import express from 'express'
import { configuredNumber, linq } from '../server/linq.ts'
import { createLinq } from '../server/linqCore.ts'

const key = Buffer.alloc(32, 255)
const line = '+1202' + '5550100'
const sender = '+1202' + '5550101'
const config = {
  LINQ_API_KEY: 'test-only',
  LINQ_PHONE_NUMBER: line,
  LINQ_WEBHOOK_SECRET: `whsec_${key.toString('base64')}`,
  PUBLIC_URL: 'https://journal.example',
}

function incoming() {
  return {
    api_version: 'v3',
    webhook_version: '2026-02-03',
    event_type: 'message.received',
    event_id: randomUUID(),
    data: {
      id: randomUUID(),
      direction: 'inbound',
      chat: { id: randomUUID(), is_group: false, owner_handle: { handle: line, is_me: true } },
      sender_handle: { handle: sender, is_me: false },
      parts: [{ type: 'text', value: 'Synthetic hello 🌼' }],
    },
  }
}

function signedHeaders(id: string, body: string, offset = 0, urlSafe = false) {
  const timestamp = String(Math.floor(Date.now() / 1000) + offset)
  const signature = createHmac('sha256', key)
    .update(`${id}.${timestamp}.${body}`)
    .digest(urlSafe ? 'base64url' : 'base64')
  return new Headers({
    'content-type': 'application/json',
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,old v1,${signature}`,
  })
}

async function setup(
  t: TestContext,
  respond: Parameters<typeof linq>[1],
  statuses: (number | { status: number; code: number } | Error)[] = [],
  overrides: Partial<typeof config> = {},
) {
  const db = new DatabaseSync(':memory:')
  const previous = { ...process.env }
  Object.assign(process.env, config, overrides)
  t.after(() => {
    db.close()
    for (const name of Object.keys(config)) {
      if (previous[name] === undefined) delete process.env[name]
      else process.env[name] = previous[name]
    }
  })
  // Only the test client can reach the network, and only on this local socket.
  const local = globalThis.fetch
  const requests: Request[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests.push(new Request(url, init))
    const response = statuses.shift() ?? 200
    if (response instanceof Error) throw response
    if (typeof response === 'number') return Response.json({}, { status: response })
    return Response.json({ success: false, error: response }, { status: response.status })
  })
  let router = linq(db, respond)
  const app = express().use('/api/linq', (req, res, next) => router(req, res, next))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address === 'object')
  const endpoint = `http://127.0.0.1:${address.port}/api/linq/webhook?version=2026-02-03`
  async function post(
    event: { event_id: string },
    {
      offset = 0,
      tamper = '',
      signed = true,
      raw = JSON.stringify(event, null, 2),
      urlSafe = false,
    } = {},
  ) {
    const headers = signedHeaders(event.event_id, raw, offset, urlSafe)
    if (!signed) headers.delete('webhook-signature')
    const response = await local(endpoint, {
      method: 'POST',
      body: raw + tamper,
      redirect: 'error',
      headers,
    })
    await response.text()
    return response.status
  }
  return {
    post,
    requests,
    db,
    restart: () => {
      router = linq(db, respond)
    },
  }
}

test('Worker retries raw bytes with numeric timers and uses only the configured photo origin', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const requests: Request[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    requests.push(new Request(url, init))
    return new Response(null, { status: requests.length === 1 ? 429 : 201 })
  })
  t.mock.method(globalThis, 'setTimeout', () => 1)
  const event = incoming()
  const raw = JSON.stringify(event)
  const headers = signedHeaders(event.event_id, raw)
  headers.set('host', 'untrusted.example')
  const body = new TextEncoder().encode(raw)
  const respond = t.mock.fn(async () => ({ reply: 'OK', photo: '/photos/bench.webp' }))
  const handle = createLinq(db, respond, { ...config, PUBLIC_URL: 'https://worker.example' })
  assert.equal(await handle(headers, body.subarray(1)), 401)
  assert.equal(await handle(headers, body), 502)
  assert.equal(await handle(headers, body), 200)
  assert.equal(await handle(headers, body), 200)
  assert.equal(respond.mock.callCount(), 1)
  assert.equal(requests.length, 2)
  for (const request of requests) {
    assert.equal(request.headers.get('Authorization'), 'Bearer test-only')
    assert.deepEqual(await request.json(), {
      message: {
        idempotency_key: event.event_id,
        parts: [
          { type: 'text', value: 'OK' },
          { type: 'media', url: 'https://worker.example/api/linq/photos/bench.jpg' },
        ],
      },
    })
  }
})

test('signed raw delivery replies in the existing chat with a stable Linq send key', async (t) => {
  const event = incoming()
  const calls: unknown[] = []
  const { post, requests } = await setup(t, async (from, text, id) => {
    calls.push([from, text, id])
    return { reply: 'Synthetic answer' }
  })
  assert.equal(await post(event), 200)
  assert.deepEqual(calls, [[sender, 'Synthetic hello 🌼', event.event_id]])
  assert.equal(requests.length, 1)
  const [request] = requests
  assert.equal(request.method, 'POST')
  assert.equal(
    request.url,
    `https://api.linqapp.com/api/partner/v3/chats/${event.data.chat.id}/messages`,
  )
  assert.equal(request.headers.get('Authorization'), 'Bearer test-only')
  assert.equal(request.headers.get('Content-Type'), 'application/json')
  assert.deepEqual(await request.json(), {
    message: {
      idempotency_key: event.event_id,
      parts: [{ type: 'text', value: 'Synthetic answer' }],
    },
  })
})

test('requires a fresh Standard Webhooks signature over the exact bytes before parsing', async (t) => {
  let calls = 0
  const { post, requests } = await setup(t, async () => {
    calls++
    return { reply: 'No' }
  })
  const event = incoming()
  assert.equal(await post(event, { signed: false }), 401)
  assert.equal(await post(event, { tamper: ' ' }), 401)
  assert.equal(await post(event, { offset: -301 }), 401)
  assert.equal(await post(event, { offset: 360 }), 401)
  assert.equal(await post(event, { raw: '{', signed: false }), 401)
  assert.equal(await post(event, { raw: '{' }), 400)
  assert.equal(calls, 0)
  assert.equal(requests.length, 0)
})

test('ignores wrong versions, groups, other lines, self, outbound and malformed deliveries', async (t) => {
  let calls = 0
  const { post, requests } = await setup(t, async () => {
    calls++
    return { reply: 'No' }
  })
  const event = incoming()
  const { data } = event
  for (const change of [
    { api_version: 'v2' },
    { webhook_version: '2025-01-01' },
    { event_type: 'message.sent' },
    { event_id: sender },
    ...[
      { direction: 'outbound' },
      { chat: { ...data.chat, is_group: true } },
      { chat: { ...data.chat, is_group: null } },
      { chat: { ...data.chat, id: '../escape' } },
      { chat: { ...data.chat, owner_handle: { handle: '+1202' + '5550199', is_me: true } } },
      { sender_handle: { handle: sender, is_me: true } },
      { sender_handle: { handle: line, is_me: false } },
      { sender_handle: null },
      { parts: [{ type: 'text', value: '   ' }] },
    ].map((override) => ({ data: { ...data, ...override } })),
  ]) {
    assert.equal(await post({ ...event, ...change }), 204)
  }
  assert.equal(calls, 0)
  assert.equal(requests.length, 0)
})

test('concurrent and completed duplicates never run the callback or send twice', async (t) => {
  const event = incoming()
  let start!: () => void
  let finish!: () => void
  const started = new Promise<void>((resolve) => {
    start = resolve
  })
  const release = new Promise<void>((resolve) => {
    finish = resolve
  })
  let calls = 0
  const { post, requests, db } = await setup(t, async () => {
    if (++calls === 1) {
      start()
      await release
    }
    return { reply: 'OK' }
  })
  const first = post(event)
  await Promise.race([started, first.then(() => assert.fail('missing callback'))])
  const concurrent = await post(event)
  finish()
  assert.equal(await first, 200)
  assert.equal(concurrent, 503) // retry if the first attempt fails
  assert.equal(await post(event, { offset: 1 }), 200)
  assert.equal(calls, 1)
  assert.equal(requests.length, 1)
  const rows = db.prepare('SELECT * FROM linq_deliveries').all()
  assert.deepEqual(
    rows.map((row) => ({ ...row })),
    [{ event_id: event.event_id, lease_until: null }],
  )
})

test('retry after a provider failure sends the same reply without repeating actions', async (t) => {
  const event = incoming()
  const ids: string[] = []
  const { post, requests } = await setup(
    t,
    async (_from, _text, id) => {
      ids.push(id)
      return { reply: 'OK' }
    },
    [429, 201],
  )
  assert.equal(await post(event), 502)
  assert.equal(await post(event), 200)
  assert.equal(await post(event), 200)
  assert.deepEqual(ids, [event.event_id])
  assert.equal(requests.length, 2)
  for (const request of requests) {
    const body = (await request.json()) as { message: { idempotency_key: string } }
    assert.equal(body.message.idempotency_key, event.event_id)
  }
})

test('passes through media with or without text; attaches only server photos, never downloads', async (t) => {
  const media = {
    type: 'media',
    url: 'https://cdn.example/test.jpg?token=synthetic',
    mime_type: 'image/jpeg',
  }
  const calls: unknown[] = []
  const { post, requests } = await setup(t, async (from, text, id, attachment) => {
    calls.push([from, text, id, attachment])
    return { reply: 'OK', photo: text ? '//external.example/foo' : '/photos/bench.webp' }
  })
  for (const caption of ['', 'Synthetic caption']) {
    const event = incoming()
    const parts = caption ? [media, { type: 'text', value: caption }] : [media]
    const delivery = { ...event, data: { ...event.data, parts } }
    assert.equal(await post(delivery), 200)
    assert.deepEqual(calls.at(-1), [
      sender,
      caption,
      event.event_id,
      { url: media.url, mime: 'image/jpeg' },
    ])
    const request = requests.at(-1)!
    const outbound = [{ type: 'text', value: 'OK' }]
    assert.deepEqual(await request.json(), {
      message: {
        idempotency_key: event.event_id,
        parts: caption
          ? outbound
          : [
              ...outbound,
              { type: 'media', url: 'https://journal.example/api/linq/photos/bench.jpg' },
            ],
      },
    })
  }
  assert.equal(requests.length, 2)
})

test('invalid signing configuration fails closed even if base64 decoding ignores junk', async (t) => {
  const { post, requests } = await setup(t, async () => ({ reply: 'No' }), [], {
    LINQ_WEBHOOK_SECRET: config.LINQ_WEBHOOK_SECRET + '!bad',
  })
  assert.equal(await post(incoming()), 503)
  assert.equal(requests.length, 0)
})

test('a missing or insecure media URL never turns a private caption into a command', async (t) => {
  let calls = 0
  const { post, requests } = await setup(t, async () => {
    calls++
    return { reply: 'Unexpected' }
  })
  for (const url of [undefined, 'http://cdn.example/photo.jpg']) {
    const event = incoming()
    const parts = [
      { type: 'text', value: 'LEAVE' },
      { type: 'media', url },
    ]
    const delivery = { ...event, data: { ...event.data, parts } }
    assert.equal(await post(delivery), 200)
  }
  assert.equal(calls, 0)
  assert.equal(requests.length, 2)
  for (const request of requests) assert.match(await request.text(), /nothing saved/i)
})

test('multiple attachments get one helpful reply without running commands', async (t) => {
  let called = false
  const { post, requests } = await setup(t, async () => {
    called = true
    return { reply: 'No' }
  })
  const event = incoming()
  const part = { type: 'media', url: 'https://cdn.example/1.jpg' }
  const delivery = { ...event, data: { ...event.data, parts: [...event.data.parts, part, part] } }
  assert.equal(await post(delivery), 200)
  assert.equal(await post(delivery), 200)
  assert.equal(called, false)
  assert.equal(requests.length, 1)
  assert.match(await requests[0].text(), /one photo at a time/i)
})

test('invalid story image falls back to text and stays on that key after a timeout', async (t) => {
  const event = incoming()
  let calls = 0
  const { post, requests } = await setup(t, async () => {
    calls++
    return { reply: 'A plan', photo: '/api/stories/story-1/photo' }
  }, [{ status: 400, code: 5004 }, new Error('timeout'), 201])
  assert.equal(await post(event), 502)
  assert.equal(requests.length, 2)
  assert.equal(await post(event), 200)
  assert.equal(calls, 1)
  assert.equal(requests.length, 3)
  const text = { type: 'text', value: 'A plan' }
  assert.deepEqual(await requests[0].json(), {
    message: {
      idempotency_key: event.event_id,
      parts: [text, { type: 'media', url: 'https://journal.example/api/linq/photos/story-1.jpg' }],
    },
  })
  for (const request of requests.slice(1)) {
    assert.deepEqual(await request.json(), {
      message: { idempotency_key: `${event.event_id}:text`, parts: [text] },
    })
  }
})

test('ambiguous or unrelated errors never switch to a second send key', async (t) => {
  const event = incoming()
  const { post, requests } = await setup(
    t,
    async () => ({ reply: 'OK', photo: '/photos/bench.webp' }),
    [
      new Error('network'),
      { status: 500, code: 5002 },
      { status: 400, code: 1004 },
      429,
      { status: 400, code: 5005 },
      201,
    ],
  )
  for (let i = 1; i <= 5; i++) {
    assert.equal(await post(event), 502)
    assert.equal(requests.length, i)
  }
  assert.equal(await post(event), 200)
  for (const request of requests) {
    assert.equal(
      ((await request.json()) as { message: { idempotency_key: string } }).message.idempotency_key,
      event.event_id,
    )
  }
})

for (const secret of [
  key.toString('base64').replace(/=+$/, ''),
  key.toString('base64url'),
  key.toString('base64url') + '=',
]) {
  test(`accepts ${secret.includes('/') ? 'standard' : 'URL-safe'} base64 ${secret.endsWith('=') ? 'with' : 'without'} padding`, async (t) => {
    const { post } = await setup(t, async () => ({ reply: 'OK' }), [], {
      LINQ_WEBHOOK_SECRET: `whsec_${secret}`,
    })
    assert.equal(configuredNumber(), line)
    assert.equal(await post(incoming(), { urlSafe: true }), 200)
  })
}

test('explicit Linq bindings never fall back to Node configuration', async (t) => {
  await setup(t, async () => ({ reply: 'Unused' }))
  assert.equal(configuredNumber({}), null)
  assert.equal(configuredNumber({ ...config, LINQ_PHONE_NUMBER: sender }), sender)
  assert.equal(configuredNumber(), line)
})

test('health and webhook share fail-closed configuration checks', async (t) => {
  const { post, requests } = await setup(t, async () => ({ reply: 'No' }))
  for (const invalid of [
    { LINQ_API_KEY: '  ' },
    { LINQ_API_KEY: 'bad token' },
    { LINQ_PHONE_NUMBER: 'invalid' },
    { LINQ_WEBHOOK_SECRET: 'whsec_!' },
    { LINQ_WEBHOOK_SECRET: config.LINQ_WEBHOOK_SECRET + '=' },
    { LINQ_WEBHOOK_SECRET: '' },
    { LINQ_WEBHOOK_SECRET: 'whsec_YQ==' },
  ]) {
    Object.assign(process.env, config, invalid)
    assert.equal(configuredNumber(), null)
    assert.equal(await post(incoming()), 503)
  }
  assert.equal(requests.length, 0)
})

test('restart retains the fallback send key without persisting the reply or repeating actions', async (t) => {
  const event = incoming()
  let actions = 0
  const { post, restart, requests } = await setup(t, async () => {
    actions++
    return { reply: 'Private synthetic note', photo: '/photos/bench.webp' }
  }, [{ status: 400, code: 5007 }, new Error('lost response'), 201])
  assert.equal(await post(event), 502)
  restart()
  assert.equal(await post(event), 200)
  assert.equal(actions, 1)
  assert.equal(requests.length, 3)
  const retry = (await requests[2].json()) as {
    message: { idempotency_key: string; parts: { value: string }[] }
  }
  assert.equal(retry.message.idempotency_key, `${event.event_id}:text`)
  assert.match(retry.message.parts[0].value, /lost the reply/)
})
