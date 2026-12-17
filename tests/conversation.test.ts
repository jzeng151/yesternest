import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { examples, type Story } from '../src/places.ts'
import { conversation } from '../server/conversation.ts'

test('saved outings anchor relative times to the New York day of the request', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const chat = conversation(
    db,
    () => [],
    (fn) => fn(),
    {},
  )
  const actor = chat.actorId('web', 'visitor')
  // Still March 7 in New York, just before the spring daylight saving change.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-08T04:30:00Z') })
  const first = await chat.respond(actor, 'Tomorrow at 5 pm')
  assert.match(first.reply, /Tomorrow 5 pm/)
  assert.match(first.outing?.timing ?? '', /^Mar 8, 2026 · 5 pm/)
  t.mock.timers.setTime(Date.parse('2026-03-08T05:30:00Z'))
  const next = await chat.respond(actor, 'Tomorrow at 5 pm')
  assert.match(next.outing?.timing ?? '', /^Mar 9, 2026 · 5 pm/)
  const today = await chat.respond(actor, 'Today at 5 pm')
  assert.deepEqual(today.outing, first.outing)
  assert.equal((await chat.respond(actor, 'GROUP')).outing, undefined)
})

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

test('a browser group check belongs to the displayed place, time and visitor', async (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const chat = conversation(
    db,
    () => [],
    (fn) => fn(),
    {},
  )
  const visitor = chat.actorId('web', 'first')
  const second = chat.actorId('web', 'second')
  const morning = await chat.respond(visitor, 'Brooklyn Bridge Park on Saturday morning')
  const evening = await chat.respond(visitor, 'Brooklyn Bridge Park on Saturday at sunset')
  const another = await chat.respond(second, 'Brooklyn Bridge Park on Saturday at sunset')
  assert.ok(morning.planKey && evening.planKey && another.planKey)
  assert.notEqual(morning.planKey, evening.planKey)
  assert.notEqual(another.planKey, evening.planKey)
  const reply = async (command: string, key: string) =>
    (await chat.respond(visitor, command, undefined, key)).reply
  assert.match(await reply('GROUP', another.planKey), /no longer current/)
  assert.match(await reply('GROUP', evening.planKey), /Not joined/)
  for (const command of ['GROUP', 'CREATE', 'JOIN']) {
    assert.match(await reply(command, morning.planKey), /no longer current/)
  }
  assert.match(await reply('CREATE', evening.planKey), /^Created\. Public meetup: Sat,/)
  assert.ok(!JSON.stringify(chat.turns()).includes(evening.planKey))
  const phone = await chat.respond(chat.actorId('linq', 'first'), 'Brooklyn Bridge Park')
  assert.equal(phone.planKey, undefined)
})
