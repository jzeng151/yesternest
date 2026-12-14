import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import express, { type RequestHandler } from 'express'
import { parseCookie } from 'cookie'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'

const credentials = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{3,32}$/),
  password: z.string().min(12).max(128),
})
const digest = (v: string) => createHash('sha256').update(v).digest('hex')
const derive = (p: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(p, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
const ttl = 30 * 86400 * 1000
const name = process.env.NODE_ENV === 'production' ? '__Host-yn' : 'yn'
const cookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}

export function sessions(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (username TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions (key TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(username), expires INTEGER NOT NULL)`)
  const api = express.Router()
  const throttle = rateLimit({
    windowMs: 60000,
    // Browser tests register multiple isolated accounts from the same loopback address.
    limit: process.env.NODE_ENV === 'test' && process.env.YN_DATA === ':memory:' ? 60 : 15,
    message: { error: 'Try again in one minute.' },
  })
  api.use((req, res, next) => {
    const key = digest(parseCookie(req.headers.cookie || '')[name] || '')
    res.locals.key = key
    res.locals.owner =
      db.prepare('SELECT owner FROM sessions WHERE key=? AND expires>?').get(key, Date.now())
        ?.owner ?? null
    if (
      !['GET', 'HEAD'].includes(req.method) &&
      (!req.get('X-Yesternest') || req.get('Sec-Fetch-Site') === 'cross-site')
    ) {
      res.status(403).json({ error: 'Use the journal to make changes.' })
      return
    }
    next()
  })
  api.get('/session', (_, res) => {
    res.json({ username: res.locals.owner })
  })
  function authenticate(create: boolean): RequestHandler {
    return async (req, res) => {
      const { username, password } = credentials.parse(req.body)
      const row = db.prepare('SELECT salt,verifier FROM accounts WHERE username=?').get(username)
      const salt = String(row?.salt ?? randomBytes(16).toString('hex'))
      const key = await derive(password, salt)
      if (create) {
        const created = db
          .prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?)')
          .run(username, salt, key)
        if (!created.changes) {
          res.status(409).json({ error: 'Choose a different username.' })
          return
        }
      } else if (!row || !timingSafeEqual(key, row.verifier as Uint8Array)) {
        res.status(401).json({ error: 'Check your username and password.' })
        return
      }
      const token = randomBytes(32).toString('hex')
      db.prepare('DELETE FROM sessions WHERE expires<=? OR key=?').run(Date.now(), res.locals.key)
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
        digest(token),
        username,
        Date.now() + ttl,
      )
      res
        .cookie(name, token, { ...cookie, maxAge: ttl })
        .status(create ? 201 : 200)
        .json({ username })
    }
  }
  api.post('/login', throttle, express.json({ limit: '2kb' }), authenticate(false))
  api.post('/register', throttle, express.json({ limit: '2kb' }), authenticate(true))
  api.post('/logout', requireOwner, (_, res) => {
    db.prepare('DELETE FROM sessions WHERE key=?').run(res.locals.key)
    res.clearCookie(name, cookie).sendStatus(204)
  })
  return api
}
export const requireOwner: RequestHandler = (req, res, next) => {
  if (!res.locals.owner) {
    res.status(401).json({ error: 'Sign in again to access your account.' })
    return
  }
  if (req.get('X-Yesternest') && req.get('X-Yesternest') !== res.locals.owner) {
    res.status(403).json({ error: 'Your account changed. Reload before continuing.' })
    return
  }
  next()
}
