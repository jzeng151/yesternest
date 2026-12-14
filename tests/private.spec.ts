import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const username = 'test-' + randomUUID().slice(0, 10)
const credentials = { username, password: randomUUID() }
const headers = { 'X-Yesternest': username }

test('owner access, byte preservation and safe transfer retries', async ({ request }) => {
  const id = randomUUID(),
    path = '/api/memories/' + id
  const photo = readFileSync('public/photos/river.webp')
  const meta = {
    title: 'Home',
    place: 'Somewhere private',
    note: 'For my eyes only',
    period: 'Spring',
    wide: true,
    saved: 123,
  }
  const data = { ...meta, image: photo.toString('base64') }
  expect((await request.put(path, { headers, data })).status()).toBe(401)
  expect((await request.post('/api/register', { headers, data: credentials })).status()).toBe(201)
  expect((await request.put(path, { headers, data })).ok()).toBeTruthy()
  expect((await request.put(path, { headers, data })).ok()).toBeTruthy()
  const list = await (await request.get('/api/memories')).json()
  expect(list).toHaveLength(1)
  expect(list[0].note).toBe('For my eyes only')
  expect(await (await request.get(path + '/photo')).body()).toEqual(photo)
  expect(
    (await request.patch(path, { headers: { 'X-Yesternest': 'another' }, data })).status(),
  ).toBe(403)
  expect(
    (await request.patch(path, { headers, data: { ...meta, note: 'Revised' } })).ok(),
  ).toBeTruthy()
  expect((await request.put(path, { headers, data })).status()).toBe(409)
  expect((await (await request.get('/api/memories')).json())[0].note).toBe('Revised')
  expect((await request.delete(path, { headers })).ok()).toBeTruthy()
  expect((await request.patch(path, { headers, data: meta })).status()).toBe(404)
  expect((await request.get(path + '/photo')).status()).toBe(404)
  expect((await request.post('/api/logout', { headers })).ok()).toBeTruthy()
  expect((await request.get('/api/memories')).status()).toBe(401)
})
