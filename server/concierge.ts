import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { parseCookie } from 'cookie'
import express from 'express'
import sharp from 'sharp'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { examples } from '../src/places.ts'
import { publishedStories } from './stories.ts'
import { conversation, secondsInWeek } from './conversation.ts'
import { configuredNumber, linq } from './linq.ts'
import { textPhoto } from './textPhotos.ts'
import { countSender } from './counter.ts'

const input = z.object({
  message: z.string().trim().min(1).max(1000),
  storyId: z
    .string()
    .regex(/^[a-z0-9-]{1,36}$/)
    .optional(),
})

export function concierge(db: DatabaseSync) {
  const api = express.Router()
  function atomic<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const { respond, actorId, inOrder, turns, record } = conversation(
    db,
    () => publishedStories(db),
    atomic,
  )
  const ai = Boolean(process.env.NEBIUS_API_KEY && process.env.NEBIUS_MODEL)
  const number = configuredNumber()

  api.get('/health', (_req, res) => {
    res.json({ ok: true, number, ai })
  })
  api.get('/turns', (_req, res) => {
    res.json({ turns: turns() })
  })
  // Linq does not list WebP as a supported attachment format. Never derive a
  // filesystem path from the request or use a private journal original here.
  api.get('/linq/photos/:id.jpg', rateLimit({ windowMs: 60000, limit: 120 }), async (req, res) => {
    const id = req.params.id
    const example = examples.find((s) => s.id === id)
    const source = example
      ? 'public' + example.photo
      : db.prepare('SELECT display FROM stories WHERE id=?').get(id)?.display
    if (!source || !(typeof source === 'string' || source instanceof Uint8Array))
      return res.sendStatus(404)
    const jpeg = await sharp(source)
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer()
    if (!example && !db.prepare('SELECT 1 FROM stories WHERE id=?').get(id))
      return res.sendStatus(404)
    res.type('image/jpeg').send(jpeg)
  })

  const production = process.env.NODE_ENV === 'production'
  const name = production ? '__Host-yn-chat' : 'yn-chat'
  const throttle = rateLimit({
    windowMs: 60000,
    limit: 60,
    message: { error: 'Try again in one minute.' },
  })
  api.post('/brain', throttle, express.json({ limit: '8kb' }), async (req, res) => {
    if (req.get('Sec-Fetch-Site') === 'cross-site') {
      res.status(403).json({ error: 'Open the tester on Yesternest.' })
      return
    }
    const { message, storyId } = input.parse(req.body)
    const existing = parseCookie(req.headers.cookie || '')[name]
    const token =
      existing && /^[a-f0-9]{64}$/.test(existing) ? existing : randomBytes(32).toString('hex')
    res.cookie(name, token, {
      httpOnly: true,
      secure: production,
      sameSite: 'strict',
      path: '/',
      maxAge: secondsInWeek * 1000,
    })
    const actor = actorId('web', token)
    res.json(await inOrder(actor, () => respond(actor, message, storyId)))
  })
  api.use(
    '/linq',
    linq(db, async (sender, message, eventId, media?: { url: string; mime?: string }) => {
      const actor = actorId('linq', sender)
      void countSender(sender).then((ok) => {
        if (ok === false) console.warn('Shipmas counter unavailable')
      })
      return inOrder(actor, async () => {
        const photo = await textPhoto(db, actor, message, eventId, media)
        if (photo) return record('Photo request', 'Private details hidden', { reply: photo })
        const answer = await respond(actor, message.trim().slice(0, 1000))
        if (/^help$/i.test(message) && process.env.LINQ_MEDIA_HOSTS) {
          answer.reply +=
            '\nAttach a photo with SAVE PHOTO | private note. Send REVIEW PHOTO to manage it.'
        }
        return answer
      })
    }),
  )
  return api
}
