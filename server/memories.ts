import express from 'express'
import type { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { z } from 'zod'
import { requireOwner } from './session.ts'

const details = z.object({
  title: z.string().max(80),
  place: z.string().max(100),
  period: z.string().max(60),
  note: z.string().max(4000),
  wide: z.boolean(),
  saved: z.number().int().nonnegative(),
})
const imageTypes = new Set(['jpeg', 'png', 'webp'])
export const imageOptions = { limitInputPixels: 60_000_000, failOn: 'error' as const }
export function memories(db: DatabaseSync) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS memories(id TEXT NOT NULL,owner TEXT NOT NULL REFERENCES accounts(username),details TEXT NOT NULL,photo BLOB NOT NULL,mime TEXT NOT NULL, PRIMARY KEY(owner,id))`,
  )
  const api = express.Router()
  api.use(requireOwner)
  api.get('/', (_, res) => {
    const rows = db
      .prepare('SELECT id,details FROM memories WHERE owner=? ORDER BY rowid DESC')
      .all(res.locals.owner)
    res.json(
      rows.map(({ id, details }) => ({
        id,
        ...JSON.parse(String(details)),
        photo: `/api/memories/${id}/photo`,
      })),
    )
  })
  api.get('/:id/photo', (req, res) => {
    const row = db
      .prepare('SELECT photo,mime FROM memories WHERE owner=? AND id=?')
      .get(res.locals.owner, req.params.id)
    if (!row) {
      res.sendStatus(404)
      return
    }
    res.type(String(row.mime)).send(Buffer.from(row.photo as Uint8Array))
  })
  api.put('/:id', express.json({ limit: '28mb' }), async (req, res) => {
    const owner = res.locals.owner,
      id = z.uuid().parse(req.params.id),
      meta = JSON.stringify(details.parse(req.body))
    const image = Buffer.from(z.string().parse(req.body.image), 'base64')
    if (!image.length || image.length > 20 * 1024 * 1024) {
      res.sendStatus(413)
      return
    }
    const info = await sharp(image, imageOptions)
      .metadata()
      .catch(() => null)
    if (!info || !imageTypes.has(info.format)) {
      res.status(415).json({ error: 'Use a JPEG, WebP or PNG under 60 megapixels.' })
      return
    }
    // Replaying the same transfer is safe; never overwrite an edit made since the first response.
    const existing = db
      .prepare('SELECT details,photo FROM memories WHERE owner=? AND id=?')
      .get(owner, id)
    if (existing) {
      if (existing.details !== meta || !image.equals(existing.photo as Uint8Array)) {
        res
          .status(409)
          .json({ error: 'This memory differs from the account copy. Your local copy is intact.' })
        return
      }
    } else {
      const bytes = Number(
        db
          .prepare('SELECT coalesce(sum(length(photo)),0) AS size FROM memories WHERE owner=?')
          .get(owner)?.size,
      )
      if (bytes + image.length > 250 * 1024 * 1024) {
        res.status(413).json({ error: 'This account has reached its photo limit.' })
        return
      }
      db.prepare('INSERT INTO memories VALUES(?,?,?,?,?)').run(
        id,
        owner,
        meta,
        image,
        'image/' + info.format,
      )
    }
    res.status(existing ? 200 : 201).json({ id })
  })
  api.patch('/:id', express.json({ limit: '32kb' }), (req, res) => {
    const updated = db
      .prepare('UPDATE memories SET details=? WHERE owner=? AND id=?')
      .run(JSON.stringify(details.parse(req.body)), res.locals.owner, req.params.id)
    res.sendStatus(updated.changes ? 204 : 404)
  })
  api.delete('/:id', (req, res) => {
    const removed = db
      .prepare('DELETE FROM memories WHERE owner=? AND id=?')
      .run(res.locals.owner, req.params.id)
    res.sendStatus(removed.changes ? 204 : 404)
  })
  return api
}
