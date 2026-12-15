import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countSender } from '../server/counter.ts'

test('Shipmas receives only the official HMAC identifier, never the phone or text', async () => {
  const calls: Request[] = []
  const capture: typeof fetch = async (url, init) => {
    calls.push(new Request(url, init))
    return Response.json({})
  }
  await countSender('+12025550199', {}, capture)
  assert.equal(calls.length, 0)
  const config = { MS_PROJECT_ID: 'my-project', MS_INGEST_KEY: 'demo', NODE_ENV: 'production' }
  await countSender('+12025550199', config, capture)
  assert.equal(calls.length, 1)
  const [req] = calls
  assert.equal(req.url, 'https://app.merryshipmas.com/api/v1/public/users')
  assert.equal(req.headers.get('X-MS-Ingest-Key'), 'demo')
  assert.equal(req.redirect, 'error')
  assert.deepEqual(await req.json(), {
    project_id: 'my-project',
    channel: 'linq',
    hashed_person_id: 'u_3b6f5e438b47bb2a8379eb56',
  })
  await countSender('+12025550199', config, async () => {
    throw Error('offline')
  })
})
