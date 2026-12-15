import { expect, test } from '@playwright/test'

test('Linq can fetch an editorial memory as a real JPEG, never an arbitrary path', async ({
  request,
}) => {
  const res = await request.get('/api/linq/photos/river.jpg')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('image/jpeg')
  expect((await res.body()).subarray(0, 3).toString('hex')).toBe('ffd8ff')
  expect((await request.get('/api/linq/photos/unknown.jpg')).status()).toBe(404)
})

test('a group offer follows the planned destination, not the source photograph', async ({
  request,
}) => {
  const say = async (message: string) =>
    (await (await request.post('/api/brain', { data: { message } })).json()).reply
  expect(await say('A sunset photo walk in Queens on Saturday')).toContain('Gantry Plaza')
  const offer = await say('GROUP')
  expect(offer).toContain('Gantry Plaza')
  expect(offer).toContain('Sat,')
})

test('a first-time visitor gets a plan with no account or phone', async ({ request }) => {
  const health = await request.get('/api/health')
  expect(health.status()).toBe(200)
  expect(await health.json()).toMatchObject({ ok: true, number: null })
  const start = await request.post('/api/brain', { data: { message: 'START' } })
  expect(start.ok()).toBe(true)
  expect((await start.json()).reply).toContain('Yesternest')
  const answer = await request.post('/api/brain', {
    data: { message: 'Free sunset photography in Brooklyn this Saturday' },
  })
  const { reply, photo } = await answer.json()
  expect(reply).toMatch(/Brooklyn|Coney Island/)
  expect(reply).toMatch(/GROUP/)
  expect((await request.get(photo)).headers()['content-type']).toContain('image/')
})

test('public evidence strips requests, identifiers and session data and is limited to five turns', async ({
  request,
}) => {
  for (let i = 0; i < 6; ++i) {
    const res = await request.post('/api/brain', {
      data: {
        message: `My name is Zenith XYZ, 212-555-0188, user@example.org. Quiet afternoon ${i}.`,
      },
    })
    expect(res.status()).toBe(200)
  }
  const response = await request.get('/api/turns')
  expect(response.headers()['cache-control']).toContain('no-store')
  const { turns } = await response.json()
  expect(turns).toHaveLength(5)
  expect(JSON.stringify(turns)).not.toMatch(
    /Zenith|212-555-0188|example|session|cookie|sender|actor|web:|linq:/i,
  )
  expect(Object.keys(turns[0]).sort()).toEqual(['at', 'input', 'reply'])
  const bad = await request.post('/api/brain', { data: { message: ' ', sender: 'spoofed' } })
  expect(bad.status()).toBe(400)
  const crossSite = await request.post('/api/brain', {
    data: { message: 'CREATE' },
    headers: { 'Sec-Fetch-Site': 'cross-site' },
  })
  expect(crossSite.status()).toBe(403)
  const account = await request.post('/api/logout')
  expect(account.status()).toBe(403)
})

test('two browsers can form a group without auto-enrolling or sharing a session', async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newContext({ baseURL }),
    b = await browser.newContext({ baseURL })
  async function say(person: typeof a, message: string) {
    const res = await person.request.post('/api/brain', { data: { message } })
    expect(res.ok()).toBeTruthy()
    return (await res.json()).reply as string
  }
  try {
    for (const person of [a, b]) await say(person, 'Sunset photos at Brooklyn Bridge Park')
    expect(await say(a, 'GROUP')).toMatch(/CREATE/)
    expect(await say(a, 'CREATE')).toMatch(/1 of 5/)
    expect(await say(b, 'GROUP')).toMatch(/JOIN/)
    expect(await say(b, 'JOIN')).toMatch(/2 of 5/)
    expect(await say(a, 'STATUS')).toMatch(/2 of 5/)
    await say(b, 'LEAVE')
    expect(await say(a, 'STATUS')).toMatch(/1 of 5/)
  } finally {
    await a.close()
    await b.close()
  }
})
