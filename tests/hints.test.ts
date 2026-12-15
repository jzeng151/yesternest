import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hints } from '../server/hints.ts'

test('only approved NYC catalog tags can reach the planner from the model', async () => {
  const request: typeof fetch = async (url, init) => {
    assert.equal(url, 'https://api.tokenfactory.nebius.com/v1/chat/completions')
    const payload = JSON.parse(String(init?.body))
    assert.equal(payload.model, 'test-model')
    assert.equal(payload.messages.at(-1).content, 'I need a breather.')
    return Response.json({
      choices: [{ message: { content: '["Quiet", "Parks", "CREATE", "Quiet"]' } }],
    })
  }
  const config = { NEBIUS_API_KEY: 'test-only', NEBIUS_MODEL: 'test-model' }
  assert.deepEqual(await hints('I need a breather.', config, request), ['Quiet', 'Parks'])
  assert.deepEqual(await hints('anything', config, async () => Response.error()), [])
  assert.deepEqual(
    await hints('anything', config, async () => {
      throw Error()
    }),
    [],
  )
  let called = false
  const unexpected = async () => {
    called = true
    return Response.error()
  }
  await hints('A morning in NYC', {}, unexpected)
  await hints('Email name@example.org', config, unexpected)
  await hints('SAVE PHOTO my private note', config, unexpected)
  await hints('PUBLISH PHOTO typo | Private title', config, unexpected)
  await hints('Text me at 212-555-0192', config, unexpected)
  assert.equal(called, false)
})
