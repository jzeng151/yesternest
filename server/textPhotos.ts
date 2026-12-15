import { createHash, randomBytes, randomUUID } from 'node:crypto'
import dns from 'node:dns'
import type { IncomingMessage } from 'node:http'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import type { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { locations, type PublicDetails } from '../src/catalog.ts'

type Media = { url: string; mime?: string }
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const maxBytes = 8 * 1024 * 1024
const imageOptions = { limitInputPixels: 24_000_000, failOn: 'error' as const }
const types = ['image/jpeg', 'image/png', 'image/webp']
const unsafeText = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|https?:\/\/|(?:\d[ ().-]*){9}\d/iu
const blocked = new BlockList()
for (const cidr of [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/3',
  '168.63.129.16/32',
]) {
  const [address, prefix] = cidr.split('/')
  blocked.addSubnet(address, Number(prefix))
}
// Validate the actual address used by the TLS socket, not a separate preflight DNS lookup.
const lookup: LookupFunction = (host, _, done) => {
  dns.lookup(host, { family: 4 }, (error, address) => {
    if (error || isIP(address) !== 4 || blocked.check(address))
      return done(new Error('Unavailable media host'), '', 4)
    done(null, address, 4)
  })
}

async function download(media: Media, hosts: string[]) {
  const url = new URL(media.url)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    isIP(url.hostname) ||
    !/^[a-z0-9.-]+\.[a-z]+$/.test(url.hostname) ||
    !hosts.includes(url.hostname) ||
    (media.mime && !types.includes(media.mime.toLowerCase()))
  )
    throw new Error('Unsupported media')

  const signal = AbortSignal.timeout(8000)
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    https
      .get(url, { agent: false, family: 4, lookup, signal, rejectUnauthorized: true }, resolve)
      .on('error', reject)
  })
  const type = response.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (
    response.statusCode !== 200 ||
    Number(response.headers['content-length']) > maxBytes ||
    (type && type !== 'application/octet-stream' && !types.includes(type))
  ) {
    response.destroy()
    throw new Error('Unsupported response')
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of response) {
    size += chunk.length
    if (size > maxBytes) throw new Error('Photo too large')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  const header = bytes.toString('hex', 0, 12)
  if (!/^(ffd8ff|89504e470d0a1a0a|52494646........57454250)/.test(header))
    throw new Error('Not a photo')
  const image = sharp(bytes, imageOptions)
  const meta = await image.metadata()
  const mime = `image/${meta.format}`
  if (
    !types.includes(mime) ||
    (meta.pages ?? 1) !== 1 ||
    (media.mime && media.mime.toLowerCase() !== mime) ||
    (type && types.includes(type) && type !== mime)
  )
    throw new Error('Invalid photo')
  return image
    .rotate()
    .resize({ width: 3200, height: 2400, fit: 'inside', withoutEnlargement: true })
    .timeout({ seconds: 5 })
    .webp({ quality: 86 })
    .toBuffer()
}

function setup(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS text_photo_events(event TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS text_photos(
      owner TEXT NOT NULL, ref TEXT NOT NULL, source TEXT NOT NULL,
      preview TEXT, code TEXT, expires INTEGER, PRIMARY KEY(owner,ref),
      FOREIGN KEY(owner,source) REFERENCES memories(owner,id) ON DELETE CASCADE
    )`)
}

// Always synchronous: never hold a shared connection transaction across a download or encode.
function atomic(db: DatabaseSync, change: () => string) {
  db.exec('SAVEPOINT text_photo')
  try {
    return change()
  } catch (error) {
    db.exec('ROLLBACK TO text_photo')
    throw error
  } finally {
    db.exec('RELEASE text_photo')
  }
}

async function capture(db: DatabaseSync, owner: string, event: string, note: string, media: Media) {
  const duplicate = 'Already processed. Send REVIEW PHOTO to check your journal.'
  if (db.prepare('SELECT 1 FROM text_photo_events WHERE event=?').get(event)) return duplicate
  // Only exact operator-approved Linq delivery hosts. No assumed CDN or wildcard defaults.
  const hosts = (process.env.LINQ_MEDIA_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
  if (!hosts.length) return 'Not saved. Photo uploads by text are unavailable on this server.'
  const photo = await download(media, hosts).catch(() => null)
  if (!photo)
    return 'Not saved. I couldn’t read this attachment. Try sending one JPEG, PNG or WebP up to 8 MiB and 24 MP with SAVE PHOTO.'

  return atomic(db, () => {
    // Retain just a receipt hash even after deletion: retries must never bring photos back.
    if (!db.prepare('INSERT OR IGNORE INTO text_photo_events VALUES(?)').run(event).changes)
      return duplicate
    const total = db
      .prepare('SELECT coalesce(sum(length(photo)),0) AS bytes FROM memories WHERE owner=?')
      .get(owner)
    if (Number(total?.bytes) + photo.length > 250 * 1024 * 1024)
      return 'Not saved. Your journal is full. Send REVIEW PHOTO to manage it.'
    // Reserved FK principal: ':' is invalid in web usernames. No signup, login or session.
    db.prepare(
      'INSERT OR IGNORE INTO accounts(username,salt,verifier) VALUES(?,hex(randomblob(16)),randomblob(64))',
    ).run(owner)
    const source = randomUUID()
    const ref = randomBytes(5).toString('hex').toUpperCase()
    const details = { title: '', place: '', period: '', note, wide: false, saved: Date.now() }
    db.prepare('INSERT INTO memories(id,owner,details,photo,mime) VALUES(?,?,?,?,?)').run(
      source,
      owner,
      JSON.stringify(details),
      photo,
      'image/webp',
    )
    db.prepare('INSERT INTO text_photos(owner,ref,source) VALUES(?,?,?)').run(owner, ref, source)
    return `Saved privately. Reply REVIEW PHOTO ${ref} for details or DELETE PHOTO ${ref} to remove.`
  })
}

function listPhotos(db: DatabaseSync, owner: string, page: number) {
  const rows = db
    .prepare(
      `SELECT p.ref, json_extract(m.details,'$.saved') AS saved, s.id AS published
    FROM text_photos p JOIN memories m ON p.owner=m.owner AND p.source=m.id
    LEFT JOIN stories s ON s.owner=p.owner AND s.source=p.source
    WHERE p.owner=? ORDER BY p.rowid DESC LIMIT 9 OFFSET ?`,
    )
    .all(owner, (page - 1) * 8)
  if (!rows.length) return 'No photos here. Attach one with SAVE PHOTO to save it privately.'
  const lines = rows
    .slice(0, 8)
    .map(
      ({ ref, saved, published }) =>
        `${ref} · ${new Date(Number(saved)).toISOString().slice(0, 10)} · ${published ? 'public' : 'private'}`,
    )
  lines.push('Send REVIEW PHOTO followed by an ID.')
  if (rows.length > 8) lines.push(`Older: REVIEW PHOTO PAGE ${page + 1}`)
  return lines.join('\n')
}

function review(db: DatabaseSync, owner: string, ref: string) {
  const row = db
    .prepare(
      `SELECT m.details,s.content FROM text_photos p
    JOIN memories m ON p.owner=m.owner AND p.source=m.id
    LEFT JOIN stories s ON s.owner=p.owner AND s.source=p.source
    WHERE p.owner=? AND p.ref=?`,
    )
    .get(owner, ref)
  if (!row) return missing
  const { saved, note } = JSON.parse(String(row.details))
  const post = row.content && JSON.parse(String(row.content))
  const status = post
    ? `Public: ${post.title} at ${post.place}.\nUNPUBLISH PHOTO ${ref}`
    : `Private. To preview sharing: PUBLISH PHOTO ${ref} | Central Park | Your public title`
  return `Photo ${ref} · ${new Date(saved).toUTCString()}\nPrivate note: ${note || '—'}\n${status}\nDELETE PHOTO ${ref}`
}

const missing = 'Photo not found. Send REVIEW PHOTO to see your IDs.'

function preview(db: DatabaseSync, owner: string, ref: string, fields: string) {
  const row = db
    .prepare(
      `SELECT s.id,json_extract(m.details,'$.saved') AS saved FROM text_photos p
    JOIN memories m ON p.owner=m.owner AND p.source=m.id
    LEFT JOIN stories s ON p.owner=s.owner AND p.source=s.source
    WHERE p.owner=? AND p.ref=?`,
    )
    .get(owner, ref)
  if (!row) return missing
  if (row.id) return `Already public. To change it, first send UNPUBLISH PHOTO ${ref}.`
  const [place, title, extra] = fields.split('|').map((s) => s.trim())
  const named = locations.find((p) => p.place.toLowerCase() === place.toLowerCase())
  if (!named || !title || title.length > 80 || extra !== undefined || unsafeText.test(title)) {
    db.prepare(
      'UPDATE text_photos SET preview=NULL,code=NULL,expires=NULL WHERE owner=? AND ref=?',
    ).run(owner, ref)
    return `Use PUBLISH PHOTO ${ref} | Central Park | Your public title (1–80 characters, no links or phone numbers). NYC places: ${locations.map((p) => p.place).join(', ')}.`
  }
  const content: PublicDetails = { ...named, title, note: '', kind: 'place', tags: [], wide: false }
  const code = randomBytes(4).toString('hex').toUpperCase()
  db.prepare('UPDATE text_photos SET preview=?,code=?,expires=? WHERE owner=? AND ref=?').run(
    JSON.stringify(content),
    code,
    Date.now() + 10 * 60_000,
    owner,
    ref,
  )
  return `Public preview: photo ${ref} (saved ${new Date(Number(row.saved)).toUTCString()}) · ${named.place} · “${title}”. Anyone can see and copy the image, including faces and signs. Your private note stays private. Check the photo in this chat. To publish within 10 minutes, send CONFIRM PHOTO ${ref} ${code}. To cancel: UNPUBLISH PHOTO ${ref}.`
}

async function confirm(db: DatabaseSync, owner: string, ref: string, code: string) {
  const stale = `No matching active preview. Send REVIEW PHOTO ${ref} to start again.`
  const row = db
    .prepare(
      `SELECT m.photo FROM text_photos p JOIN memories m ON p.owner=m.owner AND p.source=m.id
    WHERE p.owner=? AND p.ref=? AND code=? AND expires>?`,
    )
    .get(owner, ref, code, Date.now())
  if (!row) return stale
  const display = await sharp(row.photo as Uint8Array, imageOptions)
    .resize({ width: 1600, height: 1200, fit: 'inside', withoutEnlargement: true })
    .timeout({ seconds: 5 })
    .webp({ quality: 80 })
    .toBuffer()
  // A newer preview, cancellation or deletion during encoding invalidates this confirmation.
  const result = db
    .prepare(
      `INSERT OR IGNORE INTO stories(id,owner,source,content,display,submissionId)
    SELECT ?,owner,source,preview,?,? FROM text_photos WHERE owner=? AND ref=? AND code=? AND expires>?`,
    )
    .run(randomUUID(), display, randomUUID(), owner, ref, code, Date.now())
  if (!result.changes) return stale
  db.prepare(
    'UPDATE text_photos SET preview=NULL,code=NULL,expires=NULL WHERE owner=? AND ref=? AND code=?',
  ).run(owner, ref, code)
  return `Published photo ${ref}. To remove it from public view, send UNPUBLISH PHOTO ${ref}.`
}

function remove(db: DatabaseSync, owner: string, ref: string, erase: boolean) {
  return atomic(db, () => {
    const row = db
      .prepare(
        `UPDATE text_photos SET preview=NULL,code=NULL,expires=NULL
      WHERE owner=? AND ref=? RETURNING source`,
      )
      .get(owner, ref)
    if (!row) return missing
    db.prepare('DELETE FROM stories WHERE owner=? AND source=?').run(owner, row.source)
    if (!erase)
      return `Photo ${ref} is private. Any pending preview was canceled. Others may have saved copies.`
    db.prepare('DELETE FROM memories WHERE owner=? AND id=?').run(owner, row.source)
    db.prepare(
      'DELETE FROM accounts WHERE username=? AND NOT EXISTS (SELECT 1 FROM memories WHERE owner=?)',
    ).run(owner, owner)
    return `Deleted photo ${ref} and its public version from Yesternest. This cannot remove copies from chats or devices.`
  })
}

export async function textPhoto(
  db: DatabaseSync,
  actor: string,
  message: string,
  eventId: string,
  media?: Media,
): Promise<string | undefined> {
  const text = message.trim()
  const save = /^SAVE PHOTO(?: *\| *([\s\S]*))?$/i.exec(text)
  const note = save?.[1]?.trim() ?? ''
  if (save && (note.length > 400 || unsafeText.test(note) || save[1] === ''))
    return 'Not saved. Use SAVE PHOTO or SAVE PHOTO | private note (one line, 1–400 characters, no links or phone numbers).'
  const owner = `:text-photo:${digest(actor)}`
  if (media && save && actor && eventId) {
    setup(db)
    return capture(db, owner, digest(JSON.stringify([actor, eventId])), note, media)
  }
  if (media || save)
    return 'Not saved. Attach one JPEG, PNG or WebP with SAVE PHOTO or SAVE PHOTO | private note to save privately.'
  if (/^(?:PUBLISH|CONFIRM|UNPUBLISH|DELETE) PHOTO$/i.test(text))
    return 'Send REVIEW PHOTO to choose an ID, then REVIEW PHOTO followed by that ID for controls.'
  const list = /^REVIEW PHOTO(?: PAGE ([1-9]\d{0,5}))?$/i.exec(text)
  const item = /^(REVIEW|UNPUBLISH|DELETE) PHOTO ([A-F0-9]{10})$/i.exec(text)
  const publish = /^PUBLISH PHOTO ([A-F0-9]{10})(?: *\| *([\s\S]*))?$/i.exec(text)
  const confirmation = /^CONFIRM PHOTO ([A-F0-9]{10}) ([A-F0-9]{8})$/i.exec(text)
  if (!list && !item && !publish && !confirmation) return undefined
  if (!actor || !eventId) return 'Unable to verify this message.'
  setup(db)
  if (list) return listPhotos(db, owner, Number(list[1] ?? 1))
  if (publish) return preview(db, owner, publish[1].toUpperCase(), publish[2] ?? '')
  if (confirmation)
    return confirm(db, owner, confirmation[1].toUpperCase(), confirmation[2].toUpperCase())
  const action = item![1].toUpperCase(),
    ref = item![2].toUpperCase()
  if (action === 'REVIEW') return review(db, owner, ref)
  return remove(db, owner, ref, action === 'DELETE')
}
