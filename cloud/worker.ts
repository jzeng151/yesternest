import { Buffer } from 'node:buffer'
import { atomic, database } from './sql.ts'
import { counterTag, countSender } from '../server/counter.ts'
import { parseCookie } from 'cookie'
import { z } from 'zod'
import { examples } from '../src/places.ts'
import { configuredNumber, createLinq } from '../server/linqCore.ts'
import { conversation } from '../server/conversation.ts'
import { initJournal, journal, publicJpeg, publishedStories } from './journal.ts'

interface Env {
  NYC: DurableObjectNamespace
  ASSETS: Fetcher
  IMAGES: ImagesBinding
  API_LIMIT: RateLimit
  LOGIN_LIMIT: RateLimit
  LINQ_PHONE_NUMBER?: string
  LINQ_API_KEY?: string
  LINQ_WEBHOOK_SECRET?: string
  PUBLIC_URL?: string
  MS_PROJECT_ID?: string
  MS_INGEST_KEY?: string
  NEBIUS_API_KEY?: string
  NEBIUS_MODEL?: string
}

const messageInput = z.object({
  message: z.string().trim().min(1).max(1000),
  storyId: z
    .string()
    .regex(/^[a-z0-9-]{1,36}$/)
    .optional(),
})
const problem = (status: number, error: string) => Response.json({ error }, { status })

// A single city object keeps membership, webhook receipts and publications in
// one persistent SQLite database, separate from all local/tunnel data.
export class CityJournal {
  readonly db
  readonly chat
  readonly receive
  readonly env: Env
  readonly settings: NodeJS.ProcessEnv
  constructor(ctx: DurableObjectState, env: Env) {
    this.env = env
    const settings: NodeJS.ProcessEnv = (this.settings = {
      NODE_ENV: 'production',
      LINQ_API_KEY: env.LINQ_API_KEY,
      LINQ_PHONE_NUMBER: env.LINQ_PHONE_NUMBER,
      LINQ_WEBHOOK_SECRET: env.LINQ_WEBHOOK_SECRET,
      PUBLIC_URL: env.PUBLIC_URL,
      MS_PROJECT_ID: env.MS_PROJECT_ID,
      MS_INGEST_KEY: env.MS_INGEST_KEY,
      NEBIUS_API_KEY: env.NEBIUS_API_KEY,
      NEBIUS_MODEL: env.NEBIUS_MODEL,
    })
    const db = (this.db = database(ctx.storage))
    initJournal(db)
    const chat = (this.chat = conversation(
      db,
      () => publishedStories(db),
      (fn) => atomic(db, fn),
      settings,
    ))
    this.receive = createLinq(
      db,
      async (sender, message, _id, media) => {
        if (settings.MS_PROJECT_ID && settings.MS_INGEST_KEY)
          ctx.waitUntil(countSender(sender, settings))
        const actor = chat.actorId('linq', sender)
        return chat.inOrder(actor, async () => {
          if (
            media ||
            /^(?:save|review|publish|unpublish|confirm|delete)\s+photo\b/i.test(message)
          ) {
            return chat.record('Photo request', 'Private details hidden', {
              reply:
                'Nothing saved. Text photo uploads are off. Use Capture on Yesternest for a private journal entry.',
            })
          }
          return chat.respond(actor, message.trim().slice(0, 1000))
        })
      },
      settings,
    )
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const path = url.pathname
    const { db, chat, settings } = this
    try {
      if (req.method === 'GET' && path === '/api/health')
        return Response.json({
          ok: true,
          number: configuredNumber(settings),
          ai: !!(settings.NEBIUS_API_KEY && settings.NEBIUS_MODEL),
        })
      if (req.method === 'GET' && path === '/api/turns')
        return Response.json({ turns: chat.turns() })
      const jpg = path.match(/^\/api\/linq\/photos\/([\w-]+)\.jpg$/)
      if (jpg && (req.method === 'GET' || req.method === 'HEAD'))
        return await publicJpeg(db, jpg[1], this.env.IMAGES)
      if (req.method === 'POST' && (path === '/api/linq/webhook' || path === '/api/brain')) {
        const webhook = path === '/api/linq/webhook'
        if (!/^application\/json(?:;|$)/i.test(req.headers.get('content-type') ?? ''))
          return problem(415, 'JSON required.')
        const limit = webhook ? 102400 : 8192
        if (Number(req.headers.get('content-length')) > limit)
          return problem(413, 'Message too large.')
        if (!req.body) return problem(400, 'Missing message.')
        const buffer = new Uint8Array(limit)
        let used = 0
        for await (const chunk of req.body) {
          if (used + chunk.length > limit) return problem(413, 'Message too large.')
          buffer.set(chunk, used)
          used += chunk.length
        }
        const body = buffer.subarray(0, used)
        if (webhook) return new Response(null, { status: await this.receive(req.headers, body) })
        if (req.headers.get('sec-fetch-site') === 'cross-site')
          return problem(403, 'Use Yesternest to send a message.')
        const { message, storyId } = messageInput.parse(JSON.parse(new TextDecoder().decode(body)))
        const secure = url.protocol === 'https:'
        const name = secure ? '__Host-yn-chat' : 'yn-chat'
        const existing = parseCookie(req.headers.get('cookie') ?? '')[name]
        const token =
          existing && /^[a-f0-9]{64}$/.test(existing)
            ? existing
            : Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex')
        const actor = chat.actorId('web', token)
        const answer = await chat.inOrder(actor, () => chat.respond(actor, message, storyId))
        return Response.json(answer, {
          headers: {
            'Set-Cookie': `${name}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${secure ? '; Secure' : ''}`,
          },
        })
      }
      return await journal(req, db, this.env.IMAGES)
    } catch (error) {
      if (error instanceof z.ZodError || error instanceof SyntaxError)
        return problem(400, 'Please check the fields and try again.')
      console.error('Journal request failed', error instanceof Error ? error.name : 'unknown')
      return problem(500, 'Something went wrong. Try again.')
    }
  }
}

const editorial = new Set(examples.map((s) => `/api/linq/photos/${s.id}.jpg`))
export default {
  async fetch(req: Request, env: Env) {
    const { pathname } = new URL(req.url)
    if (!pathname.startsWith('/api/') || editorial.has(pathname)) {
      const asset = await env.ASSETS.fetch(req)
      const tag = counterTag(env.MS_PROJECT_ID)
      if (tag && asset.headers.get('Content-Type')?.startsWith('text/html')) {
        return new HTMLRewriter()
          .on('body', {
            element(el) {
              el.append(tag, { html: true })
            },
          })
          .transform(asset)
      }
      return asset
    }
    if (pathname !== '/api/linq/webhook' && req.method !== 'GET' && req.method !== 'HEAD') {
      const key = req.headers.get('cf-connecting-ip') ?? 'local'
      const limit =
        pathname === '/api/register' || pathname === '/api/login' ? env.LOGIN_LIMIT : env.API_LIMIT
      if (!(await limit.limit({ key })).success)
        return problem(429, 'Please try again in a minute.')
    }
    const response = await env.NYC.getByName('nyc').fetch(req)
    const result = new Response(response.body, response)
    result.headers.set('Cache-Control', 'private, no-store')
    result.headers.set('X-Content-Type-Options', 'nosniff')
    return result
  },
} satisfies ExportedHandler<Env>
