import assert from 'node:assert/strict'
import dns from 'node:dns'
import { EventEmitter } from 'node:events'
import https from 'node:https'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { DatabaseSync } from 'node:sqlite'
import test, { type TestContext } from 'node:test'
import { sessions } from '../server/session.ts'
import { memories } from '../server/memories.ts'
import { publishedStories, stories } from '../server/stories.ts'
import { textPhoto } from '../server/textPhotos.ts'

const media = { url: 'https://media.example.org/picture?token=private', mime: 'image/jpeg' }
function journal(t: TestContext) {
  const db = new DatabaseSync(':memory:')
  sessions(db)
  memories(db)
  stories(db)
  const previous = process.env.LINQ_MEDIA_HOSTS
  process.env.LINQ_MEDIA_HOSTS = 'other.example.org, MEDIA.example.org'
  t.after(() => {
    db.close()
    if (previous === undefined) delete process.env.LINQ_MEDIA_HOSTS
    else process.env.LINQ_MEDIA_HOSTS = previous
  })
  return db
}

test('ordinary DMs pass through and unsolicited photos never leave the provider', async (t) => {
  const db = journal(t)
  const get = t.mock.method(https, 'get', () => assert.fail('no network without consent'))
  for (const message of [
    'hello',
    'please publish photo',
    'review photos nearby',
    'delete photo albums',
    'save photo for later',
  ]) {
    assert.equal(await textPhoto(db, 'alice', message, 'e'), undefined)
  }
  for (const message of ['', 'for my friends', 'PUBLISH PHOTO', 'SAVE PHOTO maybe']) {
    assert.match((await textPhoto(db, 'alice', message, 'e', media))!, /SAVE PHOTO/)
  }
  assert.match((await textPhoto(db, 'alice', 'SAVE PHOTO', 'e'))!, /attach/i)
  assert.equal(get.mock.callCount(), 0)
  assert.deepEqual(db.prepare('SELECT * FROM accounts').all(), [])
})

async function fixture() {
  return sharp({ create: { width: 64, height: 48, channels: 3, background: 'red' } })
    .jpeg()
    .withExif({ IFD0: { Artist: 'private' } })
    .toBuffer()
}

function provider(t: TestContext, body: Buffer[], statusCode = 200, type = media.mime) {
  return t.mock.method(
    https,
    'get',
    (_url: URL, _options: https.RequestOptions, respond: Function) => {
      const response = Object.assign(Readable.from(body), {
        statusCode,
        headers: { 'content-type': type },
      })
      queueMicrotask(() => respond(response))
      return new EventEmitter()
    },
  )
}

test('opt-in stores one sanitized private WebP, separate from any matching web username', async (t) => {
  const db = journal(t)
  db.prepare('INSERT INTO accounts VALUES(?,?,?)').run('alice', 'salt', Buffer.alloc(64))
  const get = provider(t, [await fixture()])
  const save = () => textPhoto(db, 'alice', 'save photo | family only', 'event+12125551212', media)
  const reply = (await save())!
  assert.match(reply, /private/i)
  assert.match(reply, /REVIEW PHOTO [A-F0-9]{10}/)
  assert.doesNotMatch(reply, /token|https|1212555/)
  await save()
  assert.equal(get.mock.callCount(), 1)
  const rows = db.prepare('SELECT * FROM memories').all()
  assert.equal(rows.length, 1)
  assert.doesNotMatch(String(rows[0].owner), /^[a-z0-9_-]{3,32}$/)
  assert.equal(JSON.parse(String(rows[0].details)).note, 'family only')
  const meta = await sharp(rows[0].photo as Uint8Array).metadata()
  assert.equal(meta.exif, undefined)
  assert.equal(meta.format, 'webp')
  assert.equal(meta.width, 64)
  assert.deepEqual(db.prepare('SELECT * FROM stories').all(), [])
  assert.deepEqual(db.prepare('SELECT * FROM sessions').all(), [])
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
})

test('a missing allowlist, aliases, URL credentials, IP literals and non-HTTPS transports fail closed', async (t) => {
  const db = journal(t)
  const get = provider(t, [await fixture()])
  delete process.env.LINQ_MEDIA_HOSTS
  const save = async (url: string, mime = media.mime) => {
    const result = (await textPhoto(db, 'alice', 'SAVE PHOTO', url, { url, mime }))!
    assert.match(result, /not saved/i)
    assert.doesNotMatch(result, /private|secret|https:/)
  }
  await save(media.url)
  process.env.LINQ_MEDIA_HOSTS = 'media.example.org,127.0.0.1,[::1],*.example.org'
  for (const url of [
    'http://media.example.org/',
    'https://media.example.org.evil.org/',
    'https://secret:password@media.example.org/',
    'https://media.example.org:8080/',
    'https://other.example.org/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'not a URL',
  ])
    await save(url)
  await save(media.url, 'image/svg+xml')
  assert.equal(get.mock.callCount(), 0)
})

test('the HTTPS socket checks its own DNS address; no provider credentials, redirects or unbounded waits', async (t) => {
  const db = journal(t)
  const get = provider(t, [await fixture()], 302)
  assert.match((await textPhoto(db, 'alice', 'SAVE PHOTO', 'e', media))!, /not saved/i)
  assert.equal(get.mock.callCount(), 1)
  const options = get.mock.calls[0].arguments[1] as https.RequestOptions
  assert.equal(options.agent, false)
  assert.equal(options.rejectUnauthorized, true)
  assert.equal(options.auth, undefined)
  assert.equal(options.headers, undefined)
  assert.ok(options.signal instanceof AbortSignal)
  let address = ''
  t.mock.method(dns, 'lookup', (_host: string, _options: object, done: Function) =>
    done(null, address, 4),
  )
  for (address of [
    '10.0.0.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.31.0.1',
    '192.168.1.1',
    '100.64.5.1',
    '::ffff:127.0.0.1',
    '1.1.1.1',
  ]) {
    const allowed = await new Promise((resolve) =>
      options.lookup!('media.example.org', {}, (err, ip) => resolve(err ? null : ip)),
    )
    assert.equal(allowed, address === '1.1.1.1' ? address : null)
  }
})

test('malformed, truncated, mislabeled and oversized streams never become memories', async (t) => {
  const db = journal(t)
  const photo = await fixture()
  for (const [body, type] of [
    [[Buffer.from('<svg/>')], media.mime],
    [[photo.subarray(0, 30)], media.mime],
    [[photo], 'image/png'],
    [[photo, Buffer.alloc(8 * 1024 * 1024)], media.mime],
  ] as [Buffer[], string][]) {
    const get = provider(t, body, 200, type)
    assert.match((await textPhoto(db, 'alice', 'SAVE PHOTO', 'e', media))!, /not saved/i)
    get.mock.restore()
  }
  assert.deepEqual(db.prepare('SELECT * FROM accounts').all(), [])
})

async function savePhoto(db: DatabaseSync, event = 'e') {
  const reply = (await textPhoto(db, 'alice', 'SAVE PHOTO | family only', event, media))!
  return reply.match(/REVIEW PHOTO ([A-F0-9]{10})/)![1]
}

test('review lists only the sender’s IDs and shows a selected entry with sharing and deletion controls', async (t) => {
  const db = journal(t)
  provider(t, [await fixture()])
  const ref = await savePhoto(db)
  const second = await savePhoto(db, 'second')
  const list = (await textPhoto(db, 'alice', 'REVIEW PHOTO', 'r'))!
  assert.ok(list.includes(ref) && list.includes(second))
  assert.doesNotMatch(list, /family only|https:/)
  const entry = (await textPhoto(db, 'alice', `REVIEW PHOTO ${ref}`, 'r2'))!
  for (const label of ['family only', 'private', `PUBLISH PHOTO ${ref}`, `DELETE PHOTO ${ref}`])
    assert.ok(entry.toLowerCase().includes(label.toLowerCase()))
  assert.doesNotMatch(entry, /https:/)
  assert.doesNotMatch((await textPhoto(db, 'bob', 'REVIEW PHOTO', 'r'))!, new RegExp(ref))
  assert.match((await textPhoto(db, 'bob', `REVIEW PHOTO ${ref}`, 'r2'))!, /not found/i)
})

async function preview(db: DatabaseSync, ref: string, title = 'Autumn light') {
  const reply = (await textPhoto(
    db,
    'alice',
    `PUBLISH PHOTO ${ref} | central park | ${title}`,
    title,
  ))!
  assert.match(reply, /preview/i)
  assert.ok(reply.includes('Central Park') && reply.includes(title) && reply.includes(ref))
  assert.doesNotMatch(reply, /family only|https:/)
  const confirm = reply.match(/CONFIRM PHOTO [A-F0-9]{10} [A-F0-9]{8}/)![0]
  assert.ok(confirm.includes(ref))
  return confirm
}

test('only a current, actor- and photo-bound preview can publish a separate public story', async (t) => {
  const db = journal(t)
  provider(t, [await fixture()])
  const ref = await savePhoto(db)
  const other = await savePhoto(db, 'second')
  for (const fields of ['', ' | Central Park', ' | Home | Stairs', ' | 40.70,-74 | Bench']) {
    const reply = (await textPhoto(db, 'alice', `PUBLISH PHOTO ${ref}${fields}`, fields || 'bad'))!
    assert.doesNotMatch(reply, /CONFIRM PHOTO/)
    assert.match(reply, /Central Park/)
  }
  const old = await preview(db, ref, 'First title')
  const confirm = await preview(db, ref)
  await textPhoto(db, 'alice', old, 'stale')
  await textPhoto(db, 'alice', confirm.replace(ref, other), 'other')
  await textPhoto(db, 'bob', confirm, 'intruder')
  await textPhoto(db, 'alice', confirm, 'attachment', media)
  assert.deepEqual(db.prepare('SELECT * FROM stories').all(), [])
  assert.match((await textPhoto(db, 'alice', confirm, 'confirmed'))!, /published/i)
  assert.match((await textPhoto(db, 'alice', `REVIEW PHOTO ${ref}`, 'check'))!, /UNPUBLISH PHOTO/)
  const stories = db.prepare('SELECT id,content,display FROM stories').all()
  assert.equal(stories.length, 1)
  const feed = publishedStories(db)
  assert.equal(feed[0].photo, `/api/stories/${stories[0].id}/photo`)
  assert.doesNotMatch(JSON.stringify(feed), /family only|token|text-photo|alice|\/api\/memories/)
  assert.deepEqual(JSON.parse(String(stories[0].content)), {
    title: 'Autumn light',
    note: '',
    wide: false,
    tags: [],
    kind: 'place',
    place: 'Central Park',
    lat: 40.7812,
    lng: -73.9665,
  })
  const meta = await sharp(stories[0].display as Uint8Array).metadata()
  assert.equal(meta.format, 'webp')
  assert.equal(meta.exif, undefined)
  assert.notDeepEqual(
    stories[0].display,
    db.prepare('SELECT photo FROM memories LIMIT 1').get()!.photo,
  )
})

test('unpublishing cancels even an in-flight confirmation; deleting removes both copies permanently', async (t) => {
  const db = journal(t)
  const get = provider(t, [await fixture()])
  const ref = await savePhoto(db)
  const unpublish = `UNPUBLISH PHOTO ${ref}`
  const remove = `DELETE PHOTO ${ref}`
  const pending = await preview(db, ref)
  const running = textPhoto(db, 'alice', pending, 'running')
  assert.match((await textPhoto(db, 'alice', unpublish, 'cancel'))!, /private/i)
  await running
  assert.deepEqual(db.prepare('SELECT * FROM stories').all(), [])
  const confirmed = await preview(db, ref, 'Golden hour')
  await textPhoto(db, 'alice', confirmed, 'publish')
  for (const text of [unpublish, remove])
    assert.match((await textPhoto(db, 'bob', text, text))!, /not found/i)
  assert.equal(db.prepare('SELECT id FROM stories').all().length, 1)
  await textPhoto(db, 'alice', unpublish, 'revoke')
  await textPhoto(db, 'alice', confirmed, 'replay')
  assert.deepEqual(db.prepare('SELECT * FROM stories').all(), [])
  assert.equal(db.prepare('SELECT id FROM memories').all().length, 1)
  await textPhoto(db, 'alice', await preview(db, ref, 'Early light'), 'publish again')
  assert.equal(db.prepare('SELECT id FROM stories').all().length, 1)
  assert.match((await textPhoto(db, 'alice', remove, 'remove'))!, /deleted/i)
  await textPhoto(db, 'alice', 'SAVE PHOTO | family only', 'e', media)
  assert.equal(get.mock.callCount(), 1)
  for (const table of ['memories', 'stories', 'publication_revisions', 'text_photos', 'accounts'])
    assert.deepEqual(db.prepare(`SELECT * FROM ${table}`).all(), [])
})

test('bare dedicated commands explain how to choose a photo without mutating it', async (t) => {
  const db = journal(t)
  provider(t, [await fixture()])
  await savePhoto(db)
  for (const command of ['PUBLISH PHOTO', 'UNPUBLISH PHOTO', 'DELETE PHOTO', 'CONFIRM PHOTO'])
    assert.match((await textPhoto(db, 'alice', command, command))!, /REVIEW PHOTO/)
  assert.equal(db.prepare('SELECT id FROM memories').all().length, 1)
  assert.deepEqual(db.prepare('SELECT * FROM stories').all(), [])
})

test('expired previews and incomplete corrections invalidate earlier consent', async (t) => {
  const db = journal(t)
  provider(t, [await fixture()])
  const ref = await savePhoto(db)
  const expired = await preview(db, ref)
  db.prepare('UPDATE text_photos SET expires=0 WHERE ref=?').run(ref)
  await textPhoto(db, 'alice', expired, 'expired')
  assert.deepEqual(publishedStories(db), [])
  const previous = await preview(db, ref, 'Next title')
  await textPhoto(db, 'alice', `PUBLISH PHOTO ${ref} | Central Park |`, 'typo')
  await textPhoto(db, 'alice', previous, 'old')
  assert.deepEqual(publishedStories(db), [])
})

test('invalid private-note commands never reach planning, fetch media or echo signed links', async (t) => {
  const db = journal(t)
  const get = provider(t, [await fixture()])
  for (const note of [media.url, 'x'.repeat(401), 'first\nsecond', '+12125551212']) {
    const text = `SAVE PHOTO | ${note}`
    for (const attachment of [undefined, media]) {
      const result = (await textPhoto(db, 'alice', text, 'event', attachment))!
      assert.match(result, /not saved/i)
      assert.doesNotMatch(result, /token|1212555/)
    }
  }
  assert.equal(get.mock.callCount(), 0)
})

test('a disabled deployment explains that capture is unavailable without touching the provider', async (t) => {
  const db = journal(t)
  const get = provider(t, [await fixture()])
  process.env.LINQ_MEDIA_HOSTS = ' , '
  assert.match((await textPhoto(db, 'alice', 'SAVE PHOTO', 'e', media))!, /unavailable/i)
  assert.equal(get.mock.callCount(), 0)
})

test('delivery failures with credentials in the error never leak, and the same event can be retried', async (t) => {
  const db = journal(t)
  const failed = t.mock.method(https, 'get', () => {
    const request = new EventEmitter()
    queueMicrotask(() => request.emit('error', new Error(media.url)))
    return request
  })
  const reply = (await textPhoto(db, 'alice', 'SAVE PHOTO', 'e', media))!
  assert.match(reply, /not saved/i)
  assert.doesNotMatch(reply, /private|token|https/)
  failed.mock.restore()
  provider(t, [await fixture()])
  await savePhoto(db)
  assert.equal(db.prepare('SELECT id FROM memories').all().length, 1)
})
