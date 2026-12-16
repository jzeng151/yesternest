import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { groupStart } from './planner.ts'

// Only fixed public landmarks, never a pin, address or story text from a user.
const walks = new Map([
  ['river', 'at Brooklyn Bridge Park, Pier 1 entrance on Old Fulton St, for a waterfront walk'],
  ['pond', 'at Central Park’s Bethesda Fountain for a lakeside walk toward the Ramble'],
  ['bridge', 'at Centre St and Chambers St, City Hall Park corner, for a Brooklyn Bridge walk'],
  ['coney', 'at the Coney Island boardwalk end of Stillwell Ave for a beach walk'],
  ['bench', 'at the Shakespeare statue on Central Park’s Mall for a tree-lined walk'],
  [
    'sky',
    'outside the Oculus entrance on Church St for an architecture walk toward One World Trade Center',
  ],
  ['lights', 'at Brooklyn Bridge Park’s Pier 1 entrance on Old Fulton St for a bridge photo walk'],
  [
    'garden',
    'outside the NY Botanical Garden’s Mosholu Gate for a public walk along Southern Blvd',
  ],
])

const nyc = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

// Public daytime slots stay on the same New York and UTC date year-round.
// Propose a concrete time for approval; don't imply a forecast or a booking.
function walkSlot(when: string) {
  const day = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ].findIndex((name) => when.toLowerCase().includes(name.toLowerCase()))
  const hour = /morning|dawn|sunrise|\bam\b/i.test(when)
    ? 15
    : /sunset|dusk|dark|evening|after work|tonight/i.test(when)
      ? 20
      : 18
  const matches = (time: number) => {
    const date = new Date(time)
    const weekday = date.getUTCDay()
    if (date.getUTCHours() !== hour) return false
    if (day !== -1) return weekday === day
    if (/weekend/i.test(when)) return weekday === 0 || weekday === 6
    if (/weekday/i.test(when)) return weekday !== 0 && weekday !== 6
    return true
  }
  function next(now: number) {
    const start = new Date(now)
    start.setUTCHours(hour, 0, 0, 0)
    while (start.getTime() < now + 12 * 3_600_000 || !matches(start.getTime())) {
      start.setUTCDate(start.getUTCDate() + 1)
    }
    return start.getTime()
  }
  return { matches, next }
}

function details(story: string, starts: number) {
  const start = walks.get(story) ?? groupStart(story)
  return `Public meetup: ${nyc.format(starts)} NYC time. Meet ${start}.`
}

export function parseCommand(message: string) {
  const text = message
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!]+$/, '')
  if (/^(?:PASS|NO|NO,? THANKS|NO THANK YOU)$/.test(text)) return 'PASS'
  if (/^(?:LEAVE(?: (?:THE )?GROUP)?|CANCEL|STOP|QUIT|END|UNSUBSCRIBE|OPT OUT)$/.test(text))
    return 'LEAVE'
  if (
    /^(?:GROUP|GROUPS|ANY GROUPS|HANG ?OUT|FIND (?:ME )?(?:A GROUP|COMPANY)|(?:CAN I )?JOIN A GROUP)\??$/.test(
      text,
    )
  )
    return 'GROUP'
  if (/^(?:STATUS|MY GROUP|GROUP STATUS)\??$/.test(text)) return 'STATUS'
  if (/^JOIN(?: THE GROUP)?$/.test(text)) return 'JOIN'
  if (/^CREATE(?: THE GROUP)?$/.test(text)) return 'CREATE'
}

type Seat = {
  story: string
  starts: number
  expires: number
  room: string | null
  confirmed: number
}

const capacity = 5

function offer(
  db: DatabaseSync,
  actor: string,
  pool: string,
  story: string,
  time: number,
  when: string,
): Seat {
  const slot = walkSlot(when)
  const groups = db
    .prepare(
      `SELECT room, starts, COUNT(*) AS seats FROM hangouts
      WHERE pool=? AND story=? AND confirmed=1 GROUP BY starts, room ORDER BY starts`,
    )
    .all(pool, story)
    .filter((row) => slot.matches(Number(row.starts)))
  const group = groups.find((row) => Number(row.seats) < capacity)
  // Don't direct a second group to an already full time slot.
  const last = Number(groups.at(-1)?.starts ?? time)
  const starts = group ? Number(group.starts) : slot.next(Math.max(time, last))
  const room = group ? String(group.room) : null
  const expires = Math.min(starts, time + 30 * 60_000)
  db.prepare(
    `INSERT OR REPLACE INTO hangouts(actor, pool, story, starts, expires, room, confirmed)
    VALUES(?,?,?,?,?,?,0)`,
  ).run(actor, pool, story, starts, expires, room)
  return { story, starts, expires, room, confirmed: 0 }
}

// The caller wraps each message in a transaction. An actor has at most one
// offer or seat. A group exists only while it has confirmed members.
export function hangout(
  db: DatabaseSync,
  actor: string,
  message: string,
  storyId?: string,
  now = new Date(),
  when = '',
): string | undefined {
  const command = parseCommand(message)
  if (!command) return undefined
  const pool = actor.split(':', 1)[0]
  const time = now.getTime()
  db.exec(`CREATE TABLE IF NOT EXISTS hangouts(
    actor TEXT PRIMARY KEY, pool TEXT NOT NULL, story TEXT NOT NULL,
    starts INTEGER NOT NULL, expires INTEGER NOT NULL, room TEXT, confirmed INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS hangouts_expiry ON hangouts(expires);
  CREATE INDEX IF NOT EXISTS hangouts_walk ON hangouts(pool, story, starts, room) WHERE confirmed=1;`)
  db.prepare('DELETE FROM hangouts WHERE expires <= ?').run(time)
  const clear = () => db.prepare('DELETE FROM hangouts WHERE actor=?').run(actor)
  let seat = db.prepare('SELECT * FROM hangouts WHERE actor=?').get(actor) as Seat | undefined
  if (command === 'GROUP' && !seat?.confirmed) {
    if (!storyId || (!walks.has(storyId) && !groupStart(storyId))) {
      clear()
      return 'Ask for an NYC plan first, then reply GROUP.'
    }
    seat = offer(db, actor, pool, storyId, time, when)
  }
  if (command === 'PASS' && (!seat || seat.confirmed)) return undefined
  if (!seat) return 'No upcoming group or active offer. Reply GROUP after a plan.'
  if (command === 'LEAVE' || command === 'PASS') {
    clear()
    return seat.confirmed ? 'You left the group.' : 'Offer dismissed. No seat taken.'
  }
  const { story, starts } = seat
  if (
    !seat.confirmed &&
    storyId !== undefined &&
    (storyId !== story || (when && !walkSlot(when).matches(starts)))
  ) {
    clear()
    return 'Your plan changed. Reply GROUP to check the new plan.'
  }
  const plan = details(story, starts)
  const current = db
    .prepare(
      `SELECT room, COUNT(*) AS n FROM hangouts
      WHERE pool=? AND story=? AND starts=? AND confirmed=1 GROUP BY room`,
    )
    .get(pool, story, starts)
  const count = Number(current?.n ?? 0)
  const room = current ? String(current.room) : null
  if (seat.confirmed)
    return `You’re in. ${plan} ${count} of ${capacity} signed up. Reply LEAVE to give up your seat.`
  if (seat.room && room !== seat.room) {
    clear()
    return 'That group is no longer available. Reply GROUP to check again.'
  }
  if (count >= capacity) {
    clear()
    return 'That group is full. Reply GROUP to try another time.'
  }
  // If another person created the group first, present it for a fresh JOIN.
  const action = room ? 'JOIN' : 'CREATE'
  if (room !== seat.room) db.prepare('UPDATE hangouts SET room=? WHERE actor=?').run(room, actor)
  if (command !== action || room !== seat.room) {
    const minutes = Math.floor((seat.expires - time) / 60_000)
    const deadline = minutes ? `within ${minutes} min` : 'now'
    return `Not joined. ${plan} ${count} of ${capacity} signed up. Reply ${action} ${deadline} or PASS.`
  }
  db.prepare('UPDATE hangouts SET confirmed=1, room=?, expires=starts WHERE actor=?').run(
    room ?? randomUUID(),
    actor,
  )
  return `${room ? 'Joined' : 'Created'}. ${plan} ${count + 1} of ${capacity} signed up. Reply STATUS or LEAVE.`
}
