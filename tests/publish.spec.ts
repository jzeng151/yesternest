import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

test('the share is a separate GPS-free snapshot and revocation removes its image', async ({
  request,
  playwright,
  baseURL,
}) => {
  const username = 'u' + randomUUID().slice(0, 8),
    headers = { 'X-Yesternest': username }
  const anon = await playwright.request.newContext({ baseURL })
  const image = await sharp('public/photos/river.webp')
    .withExif({
      IFD0: { ImageDescription: 'private coordinates' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '40/1 45/1 12/1' },
    })
    .jpeg()
    .toBuffer()
  const id = randomUUID(),
    path = '/api/memories/' + id
  const data = {
    place: 'secret bench',
    period: 'on Tuesday',
    note: 'my private words',
    title: 'hidden',
    wide: true,
    saved: 40,
    image: image.toString('base64'),
  }
  expect(
    (
      await request.post('/api/register', { headers, data: { username, password: randomUUID() } })
    ).ok(),
  ).toBeTruthy()
  expect((await request.put(path, { headers, data })).ok()).toBeTruthy()
  const post = {
    place: 'Central Park',
    lat: 40.7812,
    lng: -73.9665,
    kind: 'place',
    title: 'By the lake',
    note: 'Afternoon sun',
    tags: ['Golden Hour', 'golden-hour', 'Geese'],
    wide: true,
  }
  const status = async () => (await request.get(path + '/publish', { headers })).json()
  expect((await anon.get(path + '/publish')).status()).toBe(401)
  const { revision } = await status()
  const submissionId = randomUUID()
  const share = await request.post(path + '/publish', {
    headers,
    data: { ...post, revision, submissionId },
  })
  expect(share.status()).toBe(201)
  const { id: postId } = await share.json()
  expect(postId).not.toBe(submissionId)
  expect(await status()).toMatchObject({ id: postId, revision, submissionId })
  expect((await request.delete(path + '/publish?pending=' + revision, { headers })).status()).toBe(
    409,
  )
  expect(
    (
      await request.patch(path, {
        headers,
        data: { ...post, period: '', saved: 40, note: 'Later private revision' },
      })
    ).ok(),
  ).toBeTruthy()
  const feed = await (await anon.get('/api/stories')).json()
  const published = feed.find((x: { id: string }) => x.id === postId)
  expect(published.note).toBe(post.note)
  expect(published.tags).toEqual(['Golden hour', 'Geese'])
  expect(JSON.stringify(published)).not.toMatch(/secret|private|Tuesday|hidden/)
  expect(JSON.stringify(published)).not.toContain(submissionId)
  expect(JSON.stringify(published)).not.toContain(revision)
  expect(published.id).not.toBe(id)
  expect((await sharp(image).metadata()).exif).toBeDefined()
  const bytes = await (await anon.get(published.photo)).body()
  expect((await sharp(bytes).metadata()).exif).toBeUndefined()
  const photoUrl = `/api/linq/photos/${postId}.jpg`
  const jpeg = await anon.get(photoUrl)
  expect(jpeg.headers()['content-type']).toBe('image/jpeg')
  expect((await sharp(await jpeg.body()).metadata()).exif).toBeUndefined()
  expect((await anon.get(`/api/linq/photos/${id}.jpg`)).status()).toBe(404)
  expect((await anon.delete(path + '/publish', { headers })).status()).toBe(401)
  expect((await request.delete(path + '/publish?version=' + postId, { headers })).ok()).toBeTruthy()
  expect((await status()).revision).not.toBe(revision)
  expect((await request.post(path + '/publish', { headers, data: post })).status()).toBe(400)
  expect((await anon.get(published.photo)).status()).toBe(404)
  expect((await anon.get(photoUrl)).status()).toBe(404)
  expect(await (await request.get(path + '/photo')).body()).toEqual(image)

  const point = { lat: 40.74312, lng: -73.99123 }
  for (const kind of ['area', 'pin']) {
    const snapshot = await request.post(path + '/publish', {
      headers,
      data: {
        ...post,
        ...point,
        place: 'A favorite corner',
        kind,
        revision: (await status()).revision,
        submissionId: randomUUID(),
      },
    })
    expect(snapshot.status()).toBe(201)
    const { id: newId } = await snapshot.json()
    expect(newId).not.toBe(postId)
    expect((await request.delete(path + '/publish?version=' + postId, { headers })).status()).toBe(
      409,
    )
    const rows = await (await anon.get('/api/stories')).json()
    const entry = rows.find((x: { id: string }) => x.id === newId)
    expect(entry).toMatchObject(kind === 'area' ? { lat: 40.74, lng: -73.99 } : point)
    if (kind === 'area') {
      expect(JSON.stringify(entry)).not.toContain(String(point.lat))
      expect(JSON.stringify(entry)).not.toContain(String(point.lng))
      expect(
        (await request.delete(path + '/publish?version=' + newId, { headers })).ok(),
      ).toBeTruthy()
    } else {
      expect((await request.delete(path, { headers })).ok()).toBeTruthy()
    }
    expect((await anon.get(entry.photo)).status()).toBe(404)
  }
  await anon.dispose()
})
