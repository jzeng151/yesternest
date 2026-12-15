import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { authenticate, initAuth, logout, ownerOf, sessionKey } from './auth.ts'
import {
  initPhotos,
  decodePhoto,
  imageType,
  original,
  saveOriginal,
  display,
  saveDisplay,
  transform,
} from './photostore.ts'
import { atomic } from './sql.ts'
import { catalog, locations, rounded, tagKey, type PublicDetails } from '../src/catalog.ts'
import type { Story } from '../src/places.ts'

const details = z.object({
  title: z.string().max(80),
  place: z.string().max(100),
  period: z.string().max(60),
  note: z.string().max(4000),
  wide: z.boolean(),
  saved: z.number().int().nonnegative(),
})

const error = (status: number, error: string) => Response.json({ error }, { status })
const missing = () => error(404, 'Not found.')
const signedOut = () => error(401, 'Sign in again to access your account.')
const done = () => new Response(null, { status: 204 })
const photo = (bytes: Uint8Array<ArrayBuffer>, mime: string) =>
  new Response(bytes, {
    headers: {
      'Content-Type': mime,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })

export function initJournal(db: DatabaseSync): void {
  initAuth(db)
  initPhotos(db)
}

// Bound chunked uploads too, before asking the runtime to parse a JSON document.
async function body(request: Request, limit: number): Promise<unknown> {
  const tooLarge = () => error(413, 'This file is too large.')
  if (Number(request.headers.get('Content-Length')) > limit) return tooLarge()
  if (
    !request.body ||
    request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return error(400, 'Please check the fields and try again.')
  let bytes = 0
  const stream = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength
        if (bytes > limit) controller.error(new Error('Body limit exceeded'))
        else controller.enqueue(chunk)
      },
    }),
  )
  try {
    return await new Response(stream).json()
  } catch {
    return bytes > limit ? tooLarge() : error(400, 'Please check the fields and try again.')
  }
}

export async function journal(
  request: Request,
  db: DatabaseSync,
  images: ImagesBinding,
): Promise<Response> {
  const response = await route(request, db, images)
  // An early auth rejection can reset a client still sending its photo. Discard
  // bounded uploads without parsing them or buffering the image in memory.
  if (response.status === 401 || response.status === 403) {
    const length = Number(request.headers.get('content-length'))
    if (!request.bodyUsed && request.body && length > 0 && length <= 28 * 1024 * 1024) {
      await request.body.pipeTo(new WritableStream()).catch(() => {})
    }
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return request.method === 'HEAD' ? new Response(null, response) : response
}

async function route(request: Request, db: DatabaseSync, images: ImagesBinding): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const method = request.method === 'HEAD' ? 'GET' : request.method
  const expected = request.headers.get('X-Yesternest')
  if (method !== 'GET' && (!expected || request.headers.get('Sec-Fetch-Site') === 'cross-site'))
    return error(403, 'Use the journal to make changes.')

  if (method === 'GET' && path === '/api/stories') return Response.json(publishedStories(db))
  const publicPhoto = /^\/api\/stories\/([^/]+)\/photo$/.exec(path)
  if (method === 'GET' && publicPhoto) {
    const bytes = display(db, publicPhoto[1])
    return bytes ? photo(bytes, 'image/webp') : missing()
  }

  const key = await sessionKey(request, url)
  if (method === 'POST' && (path === '/api/login' || path === '/api/register')) {
    const data = await body(request, 2048)
    return data instanceof Response ? data : authenticate(db, url, key, data)
  }
  const owner = ownerOf(db, key)
  if (method === 'GET' && path === '/api/session') return Response.json({ username: owner })
  if (
    path !== '/api/logout' &&
    path !== '/api/publications' &&
    !/^\/api\/memories(?:\/|$)/.test(path)
  )
    return missing()
  if (!owner) return signedOut()
  if (expected && expected !== owner)
    return error(403, 'Your account changed. Reload before continuing.')
  if (method === 'POST' && path === '/api/logout') return logout(db, url, key)
  if (method === 'GET' && path === '/api/publications')
    return Response.json(db.prepare('SELECT id,source FROM stories WHERE owner=?').all(owner))
  if (method === 'GET' && path === '/api/memories') {
    const rows = db
      .prepare('SELECT id,details FROM memories WHERE owner=? ORDER BY rowid DESC')
      .all(owner)
    return Response.json(
      rows.map(({ id, details }) => ({
        id,
        ...JSON.parse(String(details)),
        photo: `/api/memories/${id}/photo`,
      })),
    )
  }
  const match = /^\/api\/memories\/([^/]+)(?:\/(photo|publish))?$/.exec(path)
  if (!match) return missing()
  const [, id, action] = match
  if (action === 'publish') {
    if (method === 'GET') {
      const status = current(db, owner, id)
      return status ? Response.json(status) : missing()
    }
    if (method === 'DELETE') return revoke(db, owner, id, url.searchParams)
    if (method === 'POST') {
      const data = await body(request, 16 * 1024)
      if (data instanceof Response) return data
      return publish(db, owner, key, id, data, images)
    }
  }
  if (action === 'photo' && method === 'GET') {
    const row = original(db, owner, id)
    return row ? photo(row.bytes, row.mime) : missing()
  }
  if (action) return missing()
  if (method === 'DELETE') {
    const removed = db.prepare('DELETE FROM memories WHERE owner=? AND id=?').run(owner, id)
    return removed.changes ? done() : missing()
  }
  if (method === 'PATCH' || method === 'PUT') {
    const data = await body(request, method === 'PATCH' ? 32 * 1024 : 28 * 1024 * 1024)
    if (data instanceof Response) return data
    const meta = JSON.stringify(details.parse(data))
    if (ownerOf(db, key) !== owner) return signedOut()
    if (method === 'PATCH') {
      const updated = db
        .prepare('UPDATE memories SET details=? WHERE owner=? AND id=?')
        .run(meta, owner, id)
      return updated.changes ? done() : missing()
    }
    z.uuid().parse(id)
    const { image } = z.object({ image: z.string() }).parse(data)
    const bytes = decodePhoto(image)
    if (!bytes) return error(413, 'Use a photo up to 20 MiB.')
    const mime = await imageType(images, bytes)
    if (!mime) return error(415, 'Use a JPEG, WebP or PNG under 60 megapixels.')
    if (ownerOf(db, key) !== owner) return signedOut()
    return saveOriginal(db, owner, id, meta, bytes, mime)
  }
  return missing()
}

const fields = z.object({
  revision: z.string().length(32),
  submissionId: z.uuid(),
  title: z.string().trim().min(1).max(80),
  note: z.string().trim().max(1600),
  wide: z.boolean(),
  kind: z.enum(['place', 'area', 'pin']),
  place: z.string().trim().min(1).max(100),
  lat: z.number().min(40.45).max(40.93),
  lng: z.number().min(-74.29).max(-73.67),
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(36)
        .regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _'’-]*$/u),
    )
    .max(12),
})

export function publishedStories(db: DatabaseSync): Story[] {
  const rows = db.prepare('SELECT id,content FROM stories ORDER BY rowid DESC').all()
  return rows.map(({ id, content }) => ({
    id: String(id),
    ...(JSON.parse(String(content)) as PublicDetails),
    period: '',
    saved: 0,
    photo: `/api/stories/${id}/photo`,
  }))
}

export async function publicJpeg(
  db: DatabaseSync,
  id: string,
  images: ImagesBinding,
): Promise<Response> {
  // Never consult the original, even if the public copy is missing or corrupt.
  const bytes = display(db, id)
  if (!bytes) return missing()
  const jpeg = await transform(images, bytes, 'image/jpeg')
  if (!db.prepare('SELECT 1 FROM stories WHERE id=?').get(id)) return missing()
  return photo(jpeg, 'image/jpeg')
}

function current(db: DatabaseSync, owner: string, source: string) {
  return db
    .prepare(
      `SELECT m.revision, s.id, s.submissionId, json_extract(s.content,'$.kind') AS kind
    FROM memories m LEFT JOIN stories s ON s.owner=m.owner AND s.source=m.id
    WHERE m.owner=? AND m.id=?`,
    )
    .get(owner, source)
}

function revoke(db: DatabaseSync, owner: string, source: string, query: URLSearchParams) {
  if (query.has('pending')) {
    const revision = z.string().length(32).parse(query.get('pending'))
    const canceled = db
      .prepare(
        `UPDATE memories SET revision=hex(randomblob(16))
      WHERE owner=? AND id=? AND revision=? AND NOT EXISTS (
        SELECT 1 FROM stories WHERE owner=memories.owner AND source=memories.id
      )`,
      )
      .run(owner, source, revision)
    return canceled.changes
      ? done()
      : error(409, 'Publication changed. Reload to check the current version.')
  }
  const version = z.uuid().parse(query.get('version'))
  return atomic(db, () => {
    const deleted = db
      .prepare('DELETE FROM stories WHERE owner=? AND source=? AND id=?')
      .run(owner, source, version)
    if (!deleted.changes) return error(409, 'This publication has changed. Check the current link.')
    db.prepare('UPDATE memories SET revision=hex(randomblob(16)) WHERE owner=? AND id=?').run(
      owner,
      source,
    )
    return done()
  })
}

async function publish(
  db: DatabaseSync,
  owner: string,
  key: string,
  source: string,
  data: unknown,
  images: ImagesBinding,
) {
  const { revision, submissionId, ...post } = fields.parse(data)
  if (ownerOf(db, key) !== owner) return signedOut()
  if (post.kind === 'place') {
    const named = locations.find((p) => p.place === post.place)
    if (!named) return error(400, 'Choose a listed place or drop a pin.')
    Object.assign(post, named)
  } else if (post.kind === 'area') Object.assign(post, rounded(post))
  const conflict = () => error(409, 'Publication changed. Reload to check the current version.')
  const status = current(db, owner, source)
  if (!status) return missing()
  if (status.id || status.revision !== revision) return conflict()
  const memory = original(db, owner, source)
  if (!memory) return missing()
  const snapshot = await transform(images, memory.bytes, 'image/webp')
  if (ownerOf(db, key) !== owner) return signedOut()

  // Resolve labels from live publications only, after the asynchronous transform.
  const rows = db.prepare('SELECT content FROM stories ORDER BY rowid').all()
  const existing = catalog(
    rows.flatMap((row) => (JSON.parse(String(row.content)) as PublicDetails).tags),
  )
  const unique = new Map<string, string>()
  for (const tag of post.tags) {
    const k = tagKey(tag)
    if (!unique.has(k)) unique.set(k, existing.get(k) ?? tag)
  }
  post.tags = [...unique.values()]
  const id = saveDisplay(db, owner, source, revision, submissionId, JSON.stringify(post), snapshot)
  return id ? Response.json({ id }, { status: 201 }) : conflict()
}
