import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { examples, type Story } from '../src/places.ts'
import { conversation } from '../server/conversation.ts'

test('a restarted conversation remembers the actor but rechecks withdrawn publications', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const story: Story = { ...examples[0], id: 'shared', kind: 'place', photo: '/shared.jpg' }
  const published = [story]
  const open = () =>
    conversation(
      db,
      () => published,
      (fn) => fn(),
      {},
    )
  const first = open()
  const actor = first.actorId('web', 'visitor')
  const plan = await first.respond(actor, 'Experience this', story.id)
  assert.equal(plan.photo, story.photo)
  published.pop()

  const next = open()
  assert.equal(next.actorId('web', 'visitor'), actor)
  assert.notEqual(next.actorId('linq', 'visitor'), actor)
  assert.match((await next.respond(actor, 'when?')).reply, /For the outing I suggest/)
  assert.match(
    (await next.respond(actor, 'Experience this', story.id)).reply,
    /no longer available/,
  )
  assert.deepEqual(
    next.turns().map((turn) => turn.reply),
    ['Plan inspired by a public memory', 'Suggested time sent'],
  )
  assert.equal((await next.respond(actor, 'Experience this', 'coney')).photo, '/photos/coney.webp')
})
