import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'

test('a slow suggestion cannot overwrite a later explicit plan for the same browser', async (t) => {
  Object.assign(process.env, {
    YN_DATA: ':memory:',
    NODE_ENV: 'test',
    LINQ_API_KEY: '',
    NEBIUS_API_KEY: 'test',
    NEBIUS_MODEL: 'test',
  })
  const real = fetch
  let release!: () => void, notify!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  const started = new Promise<void>((resolve) => {
    notify = resolve
  })
  t.mock.method(globalThis, 'fetch', async () => {
    notify()
    await delayed
    return Response.error()
  })
  const { app } = await import('../server/app.ts')
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const port = address.port
  let cookie = ''
  async function send(message: string, storyId?: string) {
    const res = await real(`http://127.0.0.1:${port}/api/brain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ message, storyId }),
    })
    cookie = res.headers.get('set-cookie')!.split(';')[0]
    return (await res.json()).reply as string
  }
  await send('START')
  const old = send('Central Park')
  await started
  const latest = send('Experience this', 'coney')
  setTimeout(release, 120)
  await Promise.all([latest, old])
  assert.match(await send('GROUP'), /Coney Island/)
})
