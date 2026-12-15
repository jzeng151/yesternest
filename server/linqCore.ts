import { Buffer } from 'node:buffer'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

type Media = { url: string; mime?: string }
export type Respond = (
  sender: string,
  message: string,
  eventId: string,
  media?: Media,
) => Promise<{ reply: string; photo?: string }>

const received = z.object({
  api_version: z.literal('v3'),
  webhook_version: z.literal('2026-02-03'),
  event_type: z.literal('message.received'),
  event_id: z.guid(),
  data: z.object({
    id: z.guid(),
    direction: z.literal('inbound'),
    chat: z.object({
      id: z.guid(),
      is_group: z.literal(false),
      owner_handle: z.object({ handle: z.string(), is_me: z.literal(true) }),
    }),
    sender_handle: z.object({ handle: z.union([z.e164(), z.email()]), is_me: z.literal(false) }),
    parts: z.array(
      z.object({
        type: z.string(),
        value: z.string().optional(),
        url: z.string().optional(),
        mime_type: z.string().nullish(),
      }),
    ),
  }),
})

// Buffer.from alone silently ignores junk. Accept only canonical standard or
// URL-safe encodings, with complete padding or with padding omitted.
function decode64(value: string) {
  if (!value || (/[+\/]/.test(value) && /[-_]/.test(value))) return null
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/')
  const bytes = Buffer.from(normalized, 'base64')
  const encoded = bytes.toString('base64')
  return normalized === encoded || normalized === encoded.replace(/=+$/, '') ? bytes : null
}

function configuration(env: NodeJS.ProcessEnv) {
  const { LINQ_PHONE_NUMBER: line, LINQ_API_KEY: token, LINQ_WEBHOOK_SECRET: secret } = env
  if (!line || !z.e164().safeParse(line).success || !token || !/^[\w.~+\/-]+=*$/.test(token))
    return null
  if (!secret?.startsWith('whsec_')) return null
  const key = decode64(secret.slice(6))
  if (!key || key.length < 16) return null
  return { line, token, key }
}

export function configuredNumber(env: NodeJS.ProcessEnv = process.env): string | null {
  return configuration(env)?.line ?? null
}

function publicPhoto(origin: string | undefined, path?: string) {
  const base = URL.parse(origin || '')
  if (!base || base.protocol !== 'https:' || base.username || base.password) return
  const name =
    path?.match(/^\/photos\/([\w-]+)\.webp$/)?.[1] ??
    path?.match(/^\/api\/stories\/([\w-]+)\/photo$/)?.[1]
  if (name) return new URL(`/api/linq/photos/${name}.jpg`, base).href
}

// Linq's 400/5004–5007 are pre-send file rejections. Network errors, 5xx,
// generic validation failures and rate limits must never trigger a new send key.
async function send(chat: string, token: string, key: string, reply: string, url?: string) {
  const parts = [{ type: 'text', value: reply }, ...(url ? [{ type: 'media', url }] : [])]
  const result = await fetch(`https://api.linqapp.com/api/partner/v3/chats/${chat}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { idempotency_key: key, parts } }),
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  })
  if (url && result.status === 400) {
    const failure = z.object({
      success: z.literal(false),
      error: z.object({ code: z.literal([5004, 5005, 5006, 5007]) }),
    })
    if (failure.safeParse(await result.json()).success) return 'invalid-media'
  } else {
    await result.body?.cancel()
  }
  if (!result.ok) throw new Error('Linq send failed')
  return 'sent'
}

function verified(headers: Headers, body: Uint8Array, key: Buffer) {
  const id = headers.get('webhook-id')
  const stamp = headers.get('webhook-timestamp')
  const signatures = headers.get('webhook-signature')
  if (!(body instanceof Uint8Array) || !id || !stamp || !/^\d+$/.test(stamp) || !signatures)
    return false
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(stamp)) > 300) return false
  const expected = createHmac('sha256', key).update(`${id}.${stamp}.`).update(body).digest()
  return signatures.split(' ').some((value) => {
    const actual = value.startsWith('v1,') && decode64(value.slice(3))
    return !!actual && actual.length === expected.length && timingSafeEqual(actual, expected)
  })
}

export function createLinq(
  db: DatabaseSync,
  respond: Respond,
  env: NodeJS.ProcessEnv = process.env,
) {
  // NULL means sent. A crashed worker's claim expires so Linq can retry.
  db.exec(`CREATE TABLE IF NOT EXISTS linq_deliveries (
    event_id TEXT PRIMARY KEY, lease_until INTEGER
  ); CREATE TABLE IF NOT EXISTS linq_processed (event_id TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS linq_text_only (event_id TEXT PRIMARY KEY)`)
  // Retain unsent replies briefly in memory only: they may contain private notes.
  // A persisted receipt prevents replaying e.g. LEAVE against a *new* group
  // after a failed send, even if the server has since restarted.
  const pending = new Map<string, Awaited<ReturnType<Respond>>>()
  const processed = db.prepare('SELECT 1 FROM linq_processed WHERE event_id=?')
  const remember = db.prepare('INSERT INTO linq_processed VALUES (?)')
  const forget = db.prepare('DELETE FROM linq_processed WHERE event_id=?')
  // Commit the key switch before sending text. A retry after a lost response
  // or restart must not try the original photo again, even if it now works.
  const textOnly = db.prepare('SELECT 1 FROM linq_text_only WHERE event_id=?')
  const switchToText = db.prepare('INSERT INTO linq_text_only VALUES (?)')
  const clearText = db.prepare('DELETE FROM linq_text_only WHERE event_id=?')
  const claim = db.prepare(`INSERT INTO linq_deliveries VALUES (?, ?)
    ON CONFLICT(event_id) DO UPDATE SET lease_until=excluded.lease_until
    WHERE lease_until <= ?`)
  const done = db.prepare('SELECT 1 FROM linq_deliveries WHERE event_id=? AND lease_until IS NULL')
  const finish = db.prepare(
    'UPDATE linq_deliveries SET lease_until=NULL WHERE event_id=? AND lease_until=?',
  )
  const release = db.prepare('DELETE FROM linq_deliveries WHERE event_id=? AND lease_until=?')

  return async (headers: Headers, body: Uint8Array): Promise<number> => {
    const config = configuration(env)
    if (!config) return 503
    const { line, token, key } = config
    if (!verified(headers, body, key)) return 401
    let payload: unknown
    try {
      payload = JSON.parse(Buffer.from(body).toString('utf8'))
    } catch {
      return 400
    }
    const event = received.safeParse(payload)
    if (!event.success) return 204
    const { event_id: id, data } = event.data
    const sender = data.sender_handle.handle
    if (data.chat.owner_handle.handle !== line || sender === line) return 204
    const text = data.parts
      .filter((p) => p.type === 'text')
      .map((p) => p.value)
      .join('\n')
      .trim()
    const attachments = data.parts.filter((p) => p.type === 'media')
    const multiple = attachments.length > 1
    const part = attachments[0]
    const media =
      part?.url && URL.parse(part.url)?.protocol === 'https:'
        ? { url: part.url, mime: part.mime_type ?? undefined }
        : undefined
    if (!text && !part) return 204
    const now = Date.now()
    const lease = now + 60_000
    if (!claim.run(id, lease, now).changes) return done.get(id) ? 200 : 503
    try {
      const firstAttempt = !processed.get(id)
      let answer = pending.get(id)
      if (!answer) {
        if (!firstAttempt) {
          answer = {
            reply:
              'I processed your last message but lost the reply. Send STATUS for a group or REVIEW PHOTO for your journal.',
          }
        } else {
          if (multiple) {
            answer = {
              reply:
                'Please send one photo at a time, with an optional caption. No photos were saved.',
            }
          } else if (part && !media) {
            answer = { reply: 'Nothing saved. I couldn’t read that attachment.' }
          } else {
            answer = await respond(sender, text, id, media)
          }
          remember.run(id)
          pending.set(id, answer)
          setTimeout(() => pending.delete(id), 5 * 60_000).unref?.()
        }
      }
      const { reply, photo } = answer
      if (textOnly.get(id)) {
        await send(data.chat.id, token, `${id}:text`, reply)
      } else {
        const url = publicPhoto(env.PUBLIC_URL, photo)
        const result = await send(data.chat.id, token, id, reply, url)
        if (result === 'invalid-media') {
          // A previous attempt might have succeeded despite a timeout.
          if (!firstAttempt) throw new Error('Prior send outcome unknown')
          switchToText.run(id)
          await send(data.chat.id, token, `${id}:text`, reply)
        }
      }
      finish.run(id, lease)
      pending.delete(id)
      forget.run(id)
      clearText.run(id)
      return 200
    } catch {
      release.run(id, lease)
      return 502
    }
  }
}
