import express from 'express'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { z } from 'zod'
import { requireOwner } from './session.ts'
import { imageOptions } from './memories.ts'
import { catalog, locations, rounded, tagKey, type PublicDetails } from '../src/catalog.ts'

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

// Rebuild from current publications: revoked and private-only labels never suggest tags.
function sharedTags(db: DatabaseSync) {
  const rows = db.prepare('SELECT content FROM stories ORDER BY rowid').all()
  return catalog(rows.flatMap((row) => (JSON.parse(String(row.content)) as PublicDetails).tags))
}
export function publishedStories(db: DatabaseSync) {
  const rows = db.prepare('SELECT id,content FROM stories ORDER BY rowid DESC').all()
  return rows.map(({ id, content }) => ({
    id: String(id),
    ...(JSON.parse(String(content)) as PublicDetails),
    period: '',
    saved: 0,
    photo: `/api/stories/${id}/photo`,
  }))
}
export function stories(db: DatabaseSync) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS stories(id TEXT PRIMARY KEY,owner TEXT NOT NULL,source TEXT NOT NULL,content TEXT NOT NULL,display BLOB NOT NULL,UNIQUE(owner,source),FOREIGN KEY(owner,source) REFERENCES memories(owner,id) ON DELETE CASCADE);
     CREATE TABLE IF NOT EXISTS publication_revisions(
       owner TEXT NOT NULL, source TEXT NOT NULL, revision TEXT NOT NULL DEFAULT (hex(randomblob(16))),
       PRIMARY KEY(owner,source), FOREIGN KEY(owner,source) REFERENCES memories(owner,id) ON DELETE CASCADE
     );
     CREATE TRIGGER IF NOT EXISTS prepare_publication AFTER INSERT ON memories BEGIN
       INSERT INTO publication_revisions(owner,source) VALUES(new.owner,new.id);
     END;
     INSERT OR IGNORE INTO publication_revisions(owner,source) SELECT owner,id FROM memories;
     CREATE TRIGGER IF NOT EXISTS revoke_publication AFTER DELETE ON stories BEGIN
       UPDATE publication_revisions SET revision=hex(randomblob(16)) WHERE owner=old.owner AND source=old.source;
     END;`,
  )
  if (!db.prepare("SELECT 1 FROM pragma_table_info('stories') WHERE name='submissionId'").get())
    db.exec('ALTER TABLE stories ADD COLUMN submissionId TEXT')
  const api = express.Router()
  api.get('/stories', (_, res) => {
    res.json(publishedStories(db))
  })
  api.get('/stories/:id/photo', (req, res) => {
    const row = db.prepare('SELECT display FROM stories WHERE id=?').get(req.params.id)
    if (!row) {
      res.sendStatus(404)
      return
    }
    res.type('image/webp').send(Buffer.from(row.display as Uint8Array))
  })
  api.get('/publications', requireOwner, (_, res) => {
    res.json(db.prepare('SELECT id,source FROM stories WHERE owner=?').all(res.locals.owner))
  })
  const path = '/memories/:id/publish'
  api.get(path, requireOwner, (req, res) => {
    const current = db
      .prepare(
        `SELECT revision, id, submissionId, json_extract(content,'$.kind') AS kind
         FROM publication_revisions LEFT JOIN stories USING(owner,source) WHERE owner=? AND source=?`,
      )
      .get(res.locals.owner, req.params.id)
    if (current) res.json(current)
    else res.sendStatus(404)
  })
  api.delete(path, requireOwner, (req, res) => {
    // Invalidate a pending request only if nothing has become public in the meantime.
    if (req.query.pending !== undefined) {
      const revision = z.string().length(32).parse(req.query.pending)
      const canceled = db
        .prepare(
          `UPDATE publication_revisions SET revision=hex(randomblob(16))
        WHERE owner=? AND source=? AND revision=? AND NOT EXISTS (
          SELECT 1 FROM stories WHERE owner=publication_revisions.owner AND source=publication_revisions.source
        )`,
        )
        .run(res.locals.owner, req.params.id, revision)
      res.sendStatus(canceled.changes ? 204 : 409)
      return
    }
    const version = z.uuid().parse(req.query.version)
    const deleted = db
      .prepare('DELETE FROM stories WHERE owner=? AND source=? AND id=?')
      .run(res.locals.owner, req.params.id, version)
    if (!deleted.changes) {
      res.status(409).json({ error: 'This publication has changed. Check the current link.' })
      return
    }
    res.sendStatus(204)
  })
  api.post(path, requireOwner, express.json({ limit: '16kb' }), async (req, res) => {
    const { revision, submissionId, ...post } = fields.parse(req.body),
      owner = res.locals.owner,
      source = req.params.id
    if (post.kind === 'place') {
      const named = locations.find((p) => p.place === post.place)
      if (!named) {
        res.status(400).json({ error: 'Choose a listed place or drop a pin.' })
        return
      }
      Object.assign(post, named)
    } else if (post.kind === 'area') Object.assign(post, rounded(post))
    const memory = db
      .prepare('SELECT photo FROM memories WHERE owner=? AND id=?')
      .get(owner, source)
    if (!memory) {
      res.sendStatus(404)
      return
    }
    // Re-encode from pixels, dropping EXIF, GPS, the original filename and non-selected frames.
    const display = await sharp(memory.photo as Uint8Array, imageOptions)
      .rotate()
      .resize({ width: 3200, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer()
    const existing = sharedTags(db)
    const unique = new Map<string, string>()
    for (const t of post.tags) {
      const key = tagKey(t)
      if (!unique.has(key)) unique.set(key, existing.get(key) ?? t)
    }
    post.tags = [...unique.values()]
    const id = randomUUID()
    const result = db
      .prepare(
        `INSERT OR IGNORE INTO stories(id,owner,source,content,display,submissionId)
         SELECT ?,owner,source,?,?,? FROM publication_revisions WHERE owner=? AND source=? AND revision=?`,
      )
      .run(id, JSON.stringify(post), display, submissionId, owner, source, revision)
    if (!result.changes) {
      res.status(409).json({ error: 'Publication changed. Reload to check the current version.' })
      return
    }
    res.status(201).json({ id })
  })
  return api
}
