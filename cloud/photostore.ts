import type { DatabaseSync } from 'node:sqlite'
import { atomic } from './sql.ts'

export const maxPhoto = 20 * 1024 * 1024
const chunkSize = 768 * 1024

export function initPhotos(db: DatabaseSync) {
  // Keep the first chunk inline so ordinary photos need only one row. Both kinds
  // of overflow belong to their exact parent and disappear on cascading deletes.
  db.exec(`CREATE TABLE IF NOT EXISTS memories(
    id TEXT NOT NULL, owner TEXT NOT NULL REFERENCES accounts(username), details TEXT NOT NULL,
    photo BLOB NOT NULL, mime TEXT NOT NULL, revision TEXT NOT NULL DEFAULT (hex(randomblob(16))),
    PRIMARY KEY(owner,id)
  );
  CREATE TABLE IF NOT EXISTS memory_chunks(
    owner TEXT NOT NULL, source TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL,
    PRIMARY KEY(owner,source,part), FOREIGN KEY(owner,source) REFERENCES memories(owner,id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS stories(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, source TEXT NOT NULL, content TEXT NOT NULL,
    display BLOB NOT NULL, submissionId TEXT, UNIQUE(owner,source),
    FOREIGN KEY(owner,source) REFERENCES memories(owner,id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS story_chunks(
    story TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE, part INTEGER NOT NULL, bytes BLOB NOT NULL,
    PRIMARY KEY(story,part)
  )`)
}

export function decodePhoto(encoded: string) {
  if (!encoded || encoded.length > Math.ceil(maxPhoto / 3) * 4) return null
  // Decode in slices rather than allocating an additional full-size binary string.
  const bytes = new Uint8Array(Math.ceil(encoded.length / 4) * 3)
  let n = 0
  try {
    const block = 64 * 1024
    for (let offset = 0; offset < encoded.length; offset += block) {
      const slice = atob(encoded.slice(offset, offset + block))
      for (let i = 0; i < slice.length; i++) bytes[n++] = slice.charCodeAt(i)
    }
  } catch {
    return null
  }
  return n && n <= maxPhoto ? bytes.subarray(0, n) : null
}

export async function imageType(images: ImagesBinding, bytes: Uint8Array<ArrayBuffer>) {
  const info = await images.info(new Response(bytes).body!).catch(() => null)
  if (
    !info ||
    !('width' in info) ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(info.format)
  )
    return null
  return info.width > 0 && info.height > 0 && info.width * info.height <= 60_000_000
    ? info.format
    : null
}

function combine(first: Uint8Array, parts: { bytes: Uint8Array }[]) {
  const result = new Uint8Array(parts.reduce((size, p) => size + p.bytes.length, first.length))
  result.set(first)
  let offset = first.length
  for (const { bytes } of parts) {
    result.set(bytes, offset)
    offset += bytes.length
  }
  return result
}

export function original(db: DatabaseSync, owner: string, id: string) {
  const row = db.prepare('SELECT photo,mime FROM memories WHERE owner=? AND id=?').get(owner, id)
  if (!row) return null
  const parts = db
    .prepare('SELECT bytes FROM memory_chunks WHERE owner=? AND source=? ORDER BY part')
    .all(owner, id)
  return {
    mime: String(row.mime),
    bytes: combine(row.photo as Uint8Array, parts as { bytes: Uint8Array }[]),
  }
}

export function display(db: DatabaseSync, id: string) {
  const row = db.prepare('SELECT display FROM stories WHERE id=?').get(id)
  if (!row) return null
  const parts = db.prepare('SELECT bytes FROM story_chunks WHERE story=? ORDER BY part').all(id)
  return combine(row.display as Uint8Array, parts as { bytes: Uint8Array }[])
}

function overflow(db: DatabaseSync, sql: string, keys: string[], bytes: Uint8Array) {
  const insert = db.prepare(sql)
  for (let i = chunkSize; i < bytes.length; i += chunkSize) {
    insert.run(...keys, i / chunkSize, bytes.slice(i, i + chunkSize))
  }
}

export function saveOriginal(
  db: DatabaseSync,
  owner: string,
  id: string,
  meta: string,
  bytes: Uint8Array,
  mime: string,
) {
  return atomic(db, () => {
    const existing = db
      .prepare('SELECT details FROM memories WHERE owner=? AND id=?')
      .get(owner, id)
    if (existing) {
      const stored = original(db, owner, id)!.bytes
      if (
        existing.details !== meta ||
        stored.length !== bytes.length ||
        !stored.every((v, i) => v === bytes[i])
      )
        return Response.json(
          { error: 'This memory differs from the account copy. Your local copy is intact.' },
          { status: 409 },
        )
      return Response.json({ id })
    }
    const total = db
      .prepare(
        `SELECT
      (SELECT coalesce(sum(length(photo)),0) FROM memories WHERE owner=?) +
      (SELECT coalesce(sum(length(bytes)),0) FROM memory_chunks WHERE owner=?) AS size`,
      )
      .get(owner, owner)
    if (Number(total?.size) + bytes.length > 250 * 1024 * 1024)
      return Response.json({ error: 'This account has reached its photo limit.' }, { status: 413 })
    db.prepare('INSERT INTO memories(id,owner,details,photo,mime) VALUES(?,?,?,?,?)').run(
      id,
      owner,
      meta,
      bytes.slice(0, chunkSize),
      mime,
    )
    overflow(db, 'INSERT INTO memory_chunks VALUES(?,?,?,?)', [owner, id], bytes)
    return Response.json({ id }, { status: 201 })
  })
}

export function saveDisplay(
  db: DatabaseSync,
  owner: string,
  source: string,
  revision: string,
  submissionId: string,
  content: string,
  bytes: Uint8Array,
) {
  return atomic(db, () => {
    const id = crypto.randomUUID()
    // The source may have been canceled, deleted or replaced during the transform.
    const result = db
      .prepare(
        `INSERT OR IGNORE INTO stories(id,owner,source,content,display,submissionId)
      SELECT ?,owner,id,?,?,? FROM memories WHERE owner=? AND id=? AND revision=?`,
      )
      .run(id, content, bytes.slice(0, chunkSize), submissionId, owner, source, revision)
    if (!result.changes) return null
    overflow(db, 'INSERT INTO story_chunks VALUES(?,?,?)', [id], bytes)
    return id
  })
}

// The Images binding does not guarantee a metadata option in every runtime.
// Accept only still WebP pixel chunks, never EXIF, XMP, animation or trailing data.
function cleanWebp(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
  if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length)
    return false
  let pixels = 0
  for (let i = 12; i < bytes.length;) {
    if (i + 8 > bytes.length) return false
    const name = tag(i)
    if (name === 'VP8 ' || name === 'VP8L') pixels++
    else if (name !== 'VP8X' && name !== 'ALPH') return false
    const length = view.getUint32(i + 4, true)
    i += 8 + length + (length % 2)
    if (i > bytes.length) return false
  }
  return pixels === 1
}

export async function transform(
  images: ImagesBinding,
  bytes: Uint8Array<ArrayBuffer>,
  format: 'image/webp' | 'image/jpeg',
) {
  const jpeg = format === 'image/jpeg'
  const options = {
    width: jpeg ? 1280 : 3200,
    height: jpeg ? 1280 : 2400,
    fit: 'scale-down',
    metadata: 'none',
  } as const
  const result = await images
    .input(new Response(bytes).body!)
    .transform(options)
    .output({ format, quality: jpeg ? 82 : 84, anim: false })
  const response = result.response()
  if (!response.ok || response.headers.get('Content-Type') !== format)
    throw new Error('Unexpected image transform result')
  const output = new Uint8Array(await response.arrayBuffer())
  if (!output.length) throw new Error('Empty image transform result')
  if (!jpeg && !cleanWebp(output)) throw new Error('Unexpected metadata or invalid WebP')
  return output
}
