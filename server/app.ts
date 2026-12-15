import express, { type ErrorRequestHandler } from 'express'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ZodError } from 'zod'
import { sessions } from './session.ts'
import { memories } from './memories.ts'
import { stories } from './stories.ts'
import { concierge } from './concierge.ts'
import { counterTag } from './counter.ts'

const data = process.env.YN_DATA || '.data'
if (data !== ':memory:') mkdirSync(data, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(data === ':memory:' ? data : join(data, 'journal.sqlite'))
db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000')
export const app = express()
app.disable('x-powered-by')
app.use((_req, res, next) => {
  res
    .set('X-Content-Type-Options', 'nosniff')
    .set('Referrer-Policy', 'strict-origin')
    .set('X-Frame-Options', 'DENY')
  next()
})
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})
// Only the public tester and signed provider webhook bypass journal session checks.
const sessionRoutes = sessions(db)
const memoryRoutes = memories(db)
const storyRoutes = stories(db)
app.use('/api', concierge(db))
app.use('/api', sessionRoutes)
app.use('/api/memories', memoryRoutes)
app.use('/api', storyRoutes)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' })
})
const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  const status =
    error instanceof ZodError ? 400 : error.status === 413 ? 413 : error.status === 400 ? 400 : 500
  res.status(status).json({
    error:
      status === 413
        ? 'This file is too large.'
        : status === 400
          ? 'Please check the fields and try again.'
          : 'Something went wrong. Try again.',
  })
}
app.use(errors)
const counter = process.env.NODE_ENV === 'production' && counterTag(process.env.MS_PROJECT_ID)
if (counter) {
  const home = readFileSync('dist/index.html', 'utf8').replace('</body>', counter + '</body>')
  app.get(['/', '/index.html'], (_req, res) => res.type('html').send(home))
}
app.use(express.static('dist'))
if (import.meta.main) app.listen(Number(process.env.PORT || 4282), process.env.HOST || '127.0.0.1')
