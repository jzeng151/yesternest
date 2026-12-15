import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { examples } from '../src/places.ts'
import { hangout } from '../server/hangouts.ts'

const friday = new Date('2026-03-06T20:00:00Z')

test('new routes use the meeting point from the plan exactly once', (t) => {
  assert.match(chat(t)('web:a', 'GROUP', 'gantry') ?? '', /Meet at Gantry Plaza/)
})

test('different requested dates do not fill the same group, including across DST', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const send = (actor: string, message: string, when: string) =>
    hangout(db, actor, message, 'river', friday, when) ?? ''
  assert.match(send('web:first', 'GROUP', 'Saturday morning'), /Sat, Mar 7.*AM/)
  send('web:first', 'CREATE', 'Saturday morning')
  assert.match(send('web:second', 'GROUP', 'Sunday morning'), /Sun, Mar 8.*AM.*0 of 5.*CREATE/)
  assert.match(send('web:third', 'GROUP', 'Saturday morning'), /Sat, Mar 7.*AM.*1 of 5.*JOIN/)
})

function chat(t: TestContext) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  return (actor: string, message: string, story?: string, at = friday) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const reply = hangout(db, actor, message, story, at)
      db.exec('COMMIT')
      return reply
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}

test('only curated plans can start a group; unrelated messages stay with the planner', (t) => {
  const send = chat(t)
  for (const message of [
    'a walk for my group',
    'create a plan',
    'join me at 9 Fake St',
    'leave Brooklyn at 4',
  ]) {
    assert.equal(send('web:a', message, 'river'), undefined)
  }
  for (const id of [undefined, '9 Fake St', 'constructor', '__proto__']) {
    const reply = send('web:a', 'group', id) ?? ''
    assert.match(reply, /plan/i)
    assert.doesNotMatch(reply, /Fake|CREATE|JOIN/)
  }
})

test('GROUP offers a real public activity for each story, without signing anyone up', (t) => {
  const send = chat(t)
  for (const story of examples) {
    const reply = send('web:a', ' Group! ', story.id) ?? ''
    assert.match(reply, /Sat, Mar 7.*1:00 PM.*NYC/)
    assert.match(reply, /Meet .*walk/i)
    assert.match(reply, /0 of 5.*CREATE.*PASS/)
    assert.doesNotMatch(reply, /web:|linq:/)
  }
  assert.match(send('web:b', 'GROUP', 'garden') ?? '', /0 of 5/)
  assert.match(send('web:a', 'STATUS') ?? '', /not joined.*Garden/i)
})

test('only explicit matching confirmations count, once, in the same story and pool', (t) => {
  const send = chat(t)
  assert.match(send('linq:one', 'CREATE', 'river') ?? '', /GROUP/)
  send('linq:one', 'GROUP', 'river')
  assert.match(send('linq:one', 'JOIN') ?? '', /Not joined.*CREATE/)
  assert.equal(send('linq:one', 'yes'), undefined)
  assert.equal(send('linq:one', 'create?'), undefined)
  assert.match(send('linq:one', 'create') ?? '', /Created.*Pier 1.*1 of 5.*LEAVE/)
  assert.match(send('linq:one', 'CREATE') ?? '', /1 of 5/)
  assert.match(send('web:one', 'GROUP', 'river') ?? '', /0 of 5.*CREATE/)
  assert.match(send('linq:two', 'GROUP', 'lights') ?? '', /0 of 5.*CREATE/)
  const offer = send('linq:two', 'GROUP', 'river') ?? ''
  assert.match(offer, /Pier 1.*1 of 5.*JOIN/)
  assert.doesNotMatch(offer, /linq:|one|two/)
  assert.match(send('linq:two', 'CREATE') ?? '', /Not joined.*JOIN/)
  assert.match(send('linq:two', 'join!') ?? '', /Joined.*2 of 5/)
  assert.match(send('linq:two', 'JOIN') ?? '', /2 of 5/)
  assert.match(send('linq:two', 'GROUP', 'pond') ?? '', /Pier 1.*2 of 5.*LEAVE/)
  assert.match(send('linq:one', 'STATUS') ?? '', /2 of 5/)
})

test('competing offers cannot take a sixth seat; next group gets a separate date', (t) => {
  const send = chat(t)
  send('web:a', 'GROUP', 'pond')
  send('web:a', 'CREATE')
  send('web:late', 'GROUP', 'pond')
  for (const id of ['b', 'c', 'd', 'e']) {
    send(`web:${id}`, 'GROUP', 'pond')
    assert.match(send(`web:${id}`, 'JOIN') ?? '', /Joined/)
  }
  assert.match(send('web:late', 'JOIN') ?? '', /full.*GROUP/i)
  assert.match(send('web:a', 'STATUS') ?? '', /5 of 5/)
  assert.match(send('web:late', 'GROUP', 'pond') ?? '', /Sun, Mar 8.*2:00 PM.*0 of 5.*CREATE/)
  assert.match(send('web:late', 'CREATE') ?? '', /1 of 5/)
  assert.match(send('web:f', 'GROUP', 'pond') ?? '', /Sun, Mar 8.*1 of 5.*JOIN/)
})

test('offers expire at 30 minutes or the walk start, whichever comes first', (t) => {
  const send = chat(t)
  send('web:a', 'GROUP', 'bridge')
  send('web:a', 'CREATE')
  send('web:b', 'GROUP', 'river')
  const expired = new Date('2026-03-06T20:30:00Z')
  assert.match(send('web:b', 'CREATE', undefined, expired) ?? '', /No upcoming/)
  const before = new Date('2026-03-07T17:59:00Z')
  assert.match(send('web:b', 'GROUP', 'bridge', before) ?? '', /JOIN/)
  const start = new Date('2026-03-07T18:00:00Z')
  assert.match(send('web:b', 'JOIN', undefined, start) ?? '', /No upcoming/)
  assert.match(send('web:a', 'STATUS', undefined, start) ?? '', /No upcoming/)
  assert.match(send('web:a', 'GROUP', 'bridge', start) ?? '', /Sun, Mar 8.*2:00 PM.*CREATE/)
})

test('a second creator must explicitly opt into the newly existing group', (t) => {
  const send = chat(t)
  for (const id of ['web:a', 'web:b']) {
    assert.match(send(id, 'GROUP', 'sky') ?? '', /CREATE/)
  }
  send('web:a', 'CREATE')
  assert.match(send('web:b', 'CREATE') ?? '', /Not joined.*1 of 5.*JOIN/)
  assert.match(send('web:a', 'STATUS') ?? '', /1 of 5/)
  assert.match(send('web:b', 'JOIN') ?? '', /Joined.*2 of 5/)
})

test('leave releases a seat, and old invitations cannot join a replacement group', (t) => {
  const send = chat(t)
  send('web:a', 'GROUP', 'coney')
  send('web:a', 'CREATE')
  send('web:b', 'GROUP', 'coney')
  assert.match(send('web:a', 'LEAVE') ?? '', /left/i)
  assert.match(send('web:a', 'LEAVE') ?? '', /No upcoming/)
  assert.match(send('web:c', 'GROUP', 'coney') ?? '', /0 of 5.*CREATE/)
  send('web:c', 'CREATE')
  assert.match(send('web:b', 'JOIN') ?? '', /no longer available/i)
  assert.match(send('web:c', 'STATUS') ?? '', /1 of 5/)
  send('web:b', 'GROUP', 'coney')
  send('web:b', 'JOIN')
  send('web:c', 'LEAVE')
  assert.match(send('web:b', 'STATUS') ?? '', /1 of 5/)
})

test('declines cancel only the offer; explicit opt-outs also release confirmed seats', (t) => {
  const send = chat(t)
  for (const decline of ['PASS', 'No thanks!', 'NO', 'cancel', 'LEAVE', 'stop', 'opt out']) {
    send('web:a', 'GROUP', 'garden')
    assert.match(send('web:a', decline) ?? '', /No seat/)
    assert.match(send('web:a', 'CREATE') ?? '', /No upcoming/)
  }
  for (const leave of ['leave the group', 'stop', 'unsubscribe', 'cancel']) {
    send('web:a', 'GROUP', 'garden')
    send('web:a', 'CREATE')
    send('web:a', 'no')
    assert.match(send('web:a', 'STATUS') ?? '', /1 of 5/)
    assert.match(send('web:a', leave) ?? '', /left/i)
    assert.match(send('web:a', 'STATUS') ?? '', /No upcoming/)
  }
  assert.equal(send('web:a', 'no'), undefined)
})

test('natural language can find a group or check status, but questions never confirm', (t) => {
  const send = chat(t)
  for (const ask of [
    'find company',
    'Can I join a group?',
    'find me a group',
    'any groups?',
    'hang out',
  ]) {
    assert.match(send('linq:abc', ask, 'bench') ?? '', /Central Park.*CREATE/)
  }
  for (const text of ['should I create?', 'do not create', 'Create at my house', 'JOIN?']) {
    assert.equal(send('linq:abc', text, 'bench'), undefined)
  }
  assert.match(send('linq:abc', 'my group') ?? '', /Not joined/)
  assert.match(send('linq:abc', 'create the group') ?? '', /Created/)
  assert.match(send('linq:def', 'find a group', 'bench') ?? '', /JOIN/)
  assert.match(send('linq:def', 'join the group') ?? '', /Joined/)
  assert.match(send('linq:def', 'group status?') ?? '', /2 of 5/)
})

test('a different current plan never confirms the old invitation', (t) => {
  const send = chat(t)
  send('web:a', 'GROUP', 'pond')
  assert.match(send('web:a', 'CREATE', 'bench') ?? '', /changed.*GROUP/)
  assert.match(send('web:a', 'CREATE') ?? '', /No upcoming/)
  send('web:a', 'GROUP', 'bench')
  assert.match(send('web:a', 'GROUP', 'private') ?? '', /plan first/)
  assert.match(send('web:a', 'CREATE') ?? '', /No upcoming/)
})

test('same key in each channel can independently confirm a public walk', (t) => {
  const send = chat(t)
  for (const actor of ['web:token', 'linq:token']) {
    const offer = send(actor, 'GROUP', 'river') ?? ''
    assert.match(offer, /public/i)
    assert.match(offer, /CREATE.*30 min/)
    assert.match(send(actor, 'CREATE') ?? '', /1 of 5/)
  }
  send('web:token', 'LEAVE')
  assert.match(send('linq:token', 'STATUS') ?? '', /1 of 5/)
  assert.match(send('web:other', 'GROUP', 'river') ?? '', /0 of 5/)
})
