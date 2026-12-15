import assert from 'node:assert/strict'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare'
import { unstable_readConfig } from 'wrangler'

// Exercise the deployed bundle's fetch compatibility and SQLite receipts. All
// outgoing requests terminate here, never at Linq or a real phone number.
test('a signed Worker delivery sends one photo plan, even after replay', async (t) => {
  const config = unstable_readConfig({ config: 'cloud/wrangler.jsonc' })
  const key = randomBytes(32)
  const line = '+1202' + '5550100'
  const sent = []
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: 'cloud/test-results/bundle/worker.js',
      compatibilityDate: config.compatibility_date,
      compatibilityFlags: config.compatibility_flags,
      durableObjects: { NYC: { className: 'CityJournal', useSQLite: true } },
      bindings: {
        LINQ_API_KEY: 'test-only',
        LINQ_WEBHOOK_SECRET: `whsec_${key.toString('base64')}`,
        LINQ_PHONE_NUMBER: line,
        PUBLIC_URL: 'https://journal.example',
      },
      outboundService: async (request) => {
        sent.push(await request.json())
        return Response.json({})
      },
    }),
  )
  t.after(() => worker.dispose())
  const id = randomUUID()
  const body = JSON.stringify({
    api_version: 'v3',
    webhook_version: '2026-02-03',
    event_type: 'message.received',
    event_id: id,
    data: {
      id: randomUUID(),
      direction: 'inbound',
      chat: { id: randomUUID(), is_group: false, owner_handle: { handle: line, is_me: true } },
      sender_handle: { handle: '+1202' + '5550101', is_me: false },
      parts: [{ type: 'text', value: 'Free sunset photography in Brooklyn this Saturday' }],
    },
  })
  const stamp = String(Math.floor(Date.now() / 1000))
  const signature = createHmac('sha256', key).update(`${id}.${stamp}.${body}`).digest('base64')
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await worker.dispatchFetch('https://journal.example/api/linq/webhook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': id,
        'webhook-timestamp': stamp,
        'webhook-signature': `v1,${signature}`,
      },
      body,
    })
    assert.equal(res.status, 200)
  }
  assert.equal(sent.length, 1)
  assert.equal(sent[0].message.idempotency_key, id)
  assert.match(
    sent[0].message.parts[1].url,
    /^https:\/\/journal\.example\/api\/linq\/photos\/\w+\.jpg$/,
  )
})
