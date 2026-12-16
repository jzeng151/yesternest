import { createHmac } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { examples, type Outing, type Story } from '../src/places.ts'
import { plan } from './planner.ts'
import { hangout, parseCommand } from './hangouts.ts'
import { hints } from './hints.ts'

export const messageInput = z.object({
  message: z.string().trim().min(1).max(1000),
  storyId: z
    .string()
    .regex(/^[a-z0-9-]{1,36}$/)
    .optional(),
  planKey: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
})
export type Answer = { reply: string; photo?: string; planKey?: string; outing?: Outing }
type Turn = { input: string; reply: string; at: string }
const welcome =
  'Welcome to Yesternest. What would you like to do in NYC? Try “A quiet Saturday by the water in Brooklyn” and I’ll send a photo and a plan. No need to share your address.'
const help =
  'Describe an NYC outing, or say ANOTHER for a different idea. GROUP looks for company, STATUS checks your plans and LEAVE cancels your spot.'
export const secondsInWeek = 7 * 24 * 60 * 60

export function conversation(
  db: DatabaseSync,
  stories: () => Story[],
  atomic: <T>(fn: () => T) => T,
  env: NodeJS.ProcessEnv = process.env,
) {
  db.exec(`CREATE TABLE IF NOT EXISTS chat_key (id INTEGER PRIMARY KEY, value BLOB NOT NULL);
    INSERT OR IGNORE INTO chat_key VALUES (1, randomblob(32));
    CREATE TABLE IF NOT EXISTS chats (actor TEXT PRIMARY KEY, story TEXT NOT NULL, route TEXT NOT NULL, timing TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS chat_expiry ON chats(expires);
    CREATE TABLE IF NOT EXISTS turns (input TEXT NOT NULL, reply TEXT NOT NULL, at TEXT NOT NULL);`)
  const key = db.prepare('SELECT value FROM chat_key WHERE id=1').get()!.value as Uint8Array
  const actorId = (channel: 'web' | 'linq', value: string) =>
    channel +
    ':' +
    createHmac('sha256', key)
      .update(channel + ':' + value)
      .digest('hex')
  const ai = Boolean(env.NEBIUS_API_KEY && env.NEBIUS_MODEL)

  // Tabs share the chat cookie, not the displayed plan. Compare the actual
  // destination and time, which can change without changing the photograph.
  const planKey = (actor: string, route: string, timing: string) =>
    createHmac('sha256', key)
      .update(JSON.stringify([actor, route, timing]))
      .digest('hex')

  function turns() {
    return db.prepare('SELECT input,reply,at FROM turns ORDER BY rowid').all() as Turn[]
  }

  // Public evidence is made from fixed labels, never by trying to scrub arbitrary prose.
  function record(input: string, reply: string, answer: Answer) {
    db.prepare('INSERT INTO turns VALUES (?,?,?)').run(input, reply, new Date().toISOString())
    db.exec(
      'DELETE FROM turns WHERE rowid NOT IN (SELECT rowid FROM turns ORDER BY rowid DESC LIMIT 5)',
    )
    return answer
  }

  // One SQLite-backed instance. Serialize just this actor's turns, including
  // provider lookups, without holding a write lock while awaiting network I/O.
  const queues = new Map<string, Promise<Answer>>()
  async function inOrder(actor: string, next: () => Promise<Answer>) {
    const previous = queues.get(actor)
    const pending = previous ? previous.then(next, next) : next()
    queues.set(actor, pending)
    try {
      return await pending
    } finally {
      if (queues.get(actor) === pending) queues.delete(actor)
    }
  }

  async function respond(
    actor: string,
    message: string,
    selected?: string,
    expectedPlan?: string,
  ): Promise<Answer> {
    const now = Date.now()
    db.prepare('DELETE FROM chats WHERE expires<=?').run(now)
    if (/^(?:start|hello|hi|hey)[!. ]*$/i.test(message)) {
      return record('START', welcome, {
        reply: welcome + (ai ? ' Nebius helps match planning requests.' : ''),
      })
    }
    if (/^help[!. ]*$/i.test(message)) return record('HELP', help, { reply: help })
    const previous = db.prepare('SELECT story,route,timing FROM chats WHERE actor=?').get(actor) as
      { story: string; route: string; timing: string } | undefined
    // Group actions are explicit commands, never inferred by the model.
    if (!selected) {
      const command = parseCommand(message)
      const currentPlan =
        command && previous && actor.startsWith('web:')
          ? planKey(actor, previous.route, previous.timing)
          : undefined
      if (
        expectedPlan &&
        (command === 'GROUP' || command === 'JOIN' || command === 'CREATE') &&
        expectedPlan !== currentPlan
      ) {
        return {
          reply:
            'This plan is no longer current. Ask for the outing again before checking for a group.',
        }
      }
      const group = atomic(() =>
        hangout(db, actor, message, previous?.route, new Date(now), previous?.timing),
      )
      // A tab can start with GROUP or STATUS, without seeing the original plan.
      if (group)
        return record('Group request', 'Group details hidden', {
          reply: group,
          planKey: currentPlan,
        })
    }
    if (
      !selected &&
      previous &&
      /^(what time|when|what time should (i|we) go)[?.!]*$/i.test(message)
    ) {
      return record('Timing request', 'Suggested time sent', {
        reply: `For the outing I suggest: ${previous.timing} (NYC time). Send STATUS for a confirmed group time.`,
      })
    }
    const tags = ai && !selected ? await hints(message, env) : []
    // Resolve publications again on every turn so withdrawn stories disappear immediately.
    const available = [...examples, ...stories()]
    if (selected && !available.some((s) => s.id === selected)) {
      return { reply: 'That memory is no longer available. What would you like to try instead?' }
    }
    const result = plan(
      selected ? 'Experience this' : message,
      available,
      selected ?? previous?.story,
      tags,
      selected ? undefined : previous?.route,
    )
    db.prepare(
      'INSERT OR REPLACE INTO chats (actor,story,route,timing,expires) VALUES (?,?,?,?,?)',
    ).run(actor, result.storyId, result.routeId, result.when, now + secondsInWeek * 1000)
    const example = examples.find((s) => s.id === result.storyId)
    const answer = {
      reply: result.reply + '\n\nReply ANOTHER for a different plan or GROUP to find company.',
      photo: result.photo,
      outing: actor.startsWith('web:') ? result.outing : undefined,
      planKey: actor.startsWith('web:') ? planKey(actor, result.routeId, result.when) : undefined,
    }
    return record(
      selected ? 'Experience this' : 'NYC outing request',
      example ? `Plan inspired by “${example.title}”` : 'Plan inspired by a public memory',
      answer,
    )
  }

  return { respond, actorId, inOrder, turns, record }
}
