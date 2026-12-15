import type { DatabaseSync } from 'node:sqlite'
import { parseCookie, stringifySetCookie } from 'cookie'
import { z } from 'zod'
import { atomic } from './sql.ts'

const credentials = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{3,32}$/),
  password: z.string().min(12).max(128),
})
const encoder = new TextEncoder()
const lifetime = 30 * 86400
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
const random = (size: number) => hex(crypto.getRandomValues(new Uint8Array(size)))
const digest = async (s: string) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(s))))

export function initAuth(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (
    username TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier BLOB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    key TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(username), expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires)`)
}

function cookie(url: URL) {
  const local =
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  return {
    name: local ? 'yn' : '__Host-yn',
    secure: !local,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
  }
}

export async function sessionKey(request: Request, url: URL) {
  const token = parseCookie(request.headers.get('Cookie') ?? '')[cookie(url).name]
  return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : ''
}

export function ownerOf(db: DatabaseSync, key: string) {
  if (!key) return null
  const row = db
    .prepare('SELECT owner FROM sessions WHERE key=? AND expires>?')
    .get(key, Date.now())
  return row ? String(row.owner) : null
}

export async function authenticate(db: DatabaseSync, url: URL, oldKey: string, data: unknown) {
  const create = url.pathname === '/api/register'
  const { username, password } = credentials.parse(data)
  const row = db.prepare('SELECT salt,verifier FROM accounts WHERE username=?').get(username)
  const salt = String(row?.salt ?? random(16))
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  // workerd caps PBKDF2 at 100,000 rounds. HMAC verification keeps comparison in Web Crypto.
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100_000, hash: 'SHA-256' },
    material,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign', 'verify'],
  )
  const challenge = encoder.encode('yesternest:' + username)
  if (!create) {
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      (row?.verifier as Uint8Array<ArrayBuffer>) ?? new Uint8Array(32),
      challenge,
    )
    if (!row || !valid)
      return Response.json({ error: 'Check your username and password.' }, { status: 401 })
  }
  const verifier = create ? new Uint8Array(await crypto.subtle.sign('HMAC', key, challenge)) : null
  const token = random(32)
  const hash = await digest(token)
  return atomic(db, () => {
    if (verifier) {
      const created = db
        .prepare('INSERT OR IGNORE INTO accounts(username,salt,verifier) VALUES(?,?,?)')
        .run(username, salt, verifier)
      if (!created.changes)
        return Response.json({ error: 'Choose a different username.' }, { status: 409 })
    }
    const now = Date.now()
    db.prepare('DELETE FROM sessions WHERE expires<=? OR key=?').run(now, oldKey)
    db.prepare('INSERT INTO sessions(key,owner,expires) VALUES(?,?,?)').run(
      hash,
      username,
      now + lifetime * 1000,
    )
    return Response.json(
      { username },
      {
        status: create ? 201 : 200,
        headers: {
          'Set-Cookie': stringifySetCookie({ ...cookie(url), value: token, maxAge: lifetime }),
        },
      },
    )
  })
}

export function logout(db: DatabaseSync, url: URL, key: string) {
  db.prepare('DELETE FROM sessions WHERE key=?').run(key)
  return new Response(null, {
    status: 204,
    headers: { 'Set-Cookie': stringifySetCookie({ ...cookie(url), value: '', maxAge: 0 }) },
  })
}
