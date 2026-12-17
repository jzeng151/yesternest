import { locations } from '../src/catalog.ts'
import type { Story } from '../src/places.ts'

type Route = {
  place: string
  borough: string
  start: string
  walk: string
  visit?: { path: string; note: string }
  when: string
  minutes: number
  themes: string[]
  ticket?: boolean
}

// Only these public landmarks can become directions. Memory text is never a route.
const routes: Record<string, Route> = {
  river: {
    place: 'Brooklyn Bridge Park',
    borough: 'Brooklyn',
    start: 'Pier 1 at Old Fulton St',
    walk: 'Follow the water south toward Pier 2. Stop at the old pilings and line them up with the skyline.',
    when: '30 min before sunset',
    minutes: 45,
    themes: ['water', 'sunset', 'photo', 'skyline', 'walk'],
  },
  bench: {
    place: 'Central Park',
    borough: 'Manhattan',
    start: 'W 72nd & Central Park West',
    walk: 'Find a bench and listen for three different sounds.',
    visit: {
      path: 'Follow the Strawberry Fields path to the Imagine mosaic (about 0.13 mi round trip).',
      note: 'Benches surround the mosaic. The field just northeast overlooks the Lake.',
    },
    when: 'Weekday morning',
    minutes: 30,
    themes: ['quiet', 'rest', 'read', 'park', 'fall'],
  },
  pond: {
    place: 'The Ramble, Central Park',
    borough: 'Manhattan',
    start: 'the north end of Bow Bridge',
    walk: 'Listen for birds on the way back through the trees.',
    visit: {
      path: 'Take the paths through the Ramble to Oak Bridge (about 0.5 mi round trip).',
      note: 'From Oak Bridge you can see the Midtown skyline across the Lake.',
    },
    when: 'Early morning',
    minutes: 40,
    themes: ['quiet', 'park', 'fall', 'birds', 'walk', 'lake'],
  },
  bridge: {
    place: 'Brooklyn Bridge',
    borough: 'Brooklyn',
    start: 'Tillary St & Boerum Place',
    walk: 'Take the pedestrian ramp toward Manhattan. Watch the cables fan out as you approach the first tower, then retrace your steps.',
    when: 'Early morning',
    minutes: 45,
    themes: ['bridge', 'architecture', 'walk'],
  },
  coney: {
    place: 'Coney Island',
    borough: 'Brooklyn',
    start: 'the boardwalk at W 10th St',
    walk: 'Head west toward the Parachute Jump. Pause on a bench facing the surf before turning back.',
    when: 'Weekday morning',
    minutes: 35,
    themes: ['quiet', 'water', 'beach', 'sunset', 'walk'],
  },
  lights: {
    place: 'Brooklyn Bridge Park',
    borough: 'Brooklyn',
    start: 'the foot of Old Fulton St',
    walk: 'Head toward Fulton Ferry Landing. Trace the bridge lights across the river and look for their reflections below.',
    when: 'At dusk',
    minutes: 30,
    themes: ['water', 'night', 'architecture', 'photo', 'bridge'],
  },
  sky: {
    place: 'One World Observatory',
    borough: 'Manhattan',
    start: 'the entrance on West St at Vesey St',
    walk: 'Upstairs, find the tip of Manhattan. Follow the Hudson north with your eyes and pick out a street you know.',
    when: 'Late afternoon',
    minutes: 60,
    themes: ['skyline', 'above', 'architecture', 'indoor'],
    ticket: true,
  },
  gantry: {
    place: 'Gantry Plaza State Park',
    borough: 'Queens',
    start: 'the river end of 49th Ave',
    walk: 'Follow the promenade to the steel gantries. Frame the Manhattan skyline between the uprights.',
    when: 'At dusk',
    minutes: 30,
    themes: ['water', 'skyline', 'photo', 'sunset'],
  },
  field: {
    place: 'Van Cortlandt Park',
    borough: 'The Bronx',
    start: 'Broadway & W 242nd St',
    walk: 'Follow the edge of the Parade Ground. Pause where the open field meets the trees, then return the same way.',
    when: 'Late morning',
    minutes: 35,
    themes: ['park', 'quiet', 'walk'],
  },
  prospect: {
    place: 'Prospect Park',
    borough: 'Brooklyn',
    start: 'the Grand Army Plaza entrance',
    walk: 'Follow the path to Long Meadow. Pick a spot at the tree line and watch the shadows move over the grass.',
    when: 'Morning',
    minutes: 40,
    themes: ['park', 'quiet', 'walk', 'read'],
  },
  harbor: {
    place: 'Snug Harbor',
    borough: 'Staten Island',
    start: 'the Richmond Terrace north gate',
    walk: 'Follow the front lawn past the row of columned buildings. Compare the doorways, then turn back. Skip ticketed attractions.',
    when: 'Late morning',
    minutes: 40,
    themes: ['architecture', 'garden', 'walk'],
  },
  astoria: {
    place: 'Astoria Park',
    borough: 'Queens',
    start: 'Shore Blvd & Astoria Park South',
    walk: 'Follow the river path north and compare the arches of Hell Gate Bridge with the suspension cables of the next bridge.',
    when: 'Late afternoon',
    minutes: 40,
    themes: ['park', 'water', 'bridge'],
  },
  rockaway: {
    place: 'Rockaway Beach',
    borough: 'Queens',
    start: 'Beach 97th St at the boardwalk',
    walk: 'Follow the boardwalk toward Beach 105th St. Stop halfway for a minute of wave sounds before heading back.',
    when: 'Morning',
    minutes: 30,
    themes: ['water', 'beach', 'quiet'],
  },
  highline: {
    place: 'The High Line',
    borough: 'Manhattan',
    start: 'the W 14th St entrance near Tenth Ave',
    walk: 'Head north toward the Tenth Avenue Square overlook. Watch the traffic flow beneath you, then double back.',
    when: 'Late afternoon',
    minutes: 35,
    themes: ['walk', 'architecture', 'park', 'skyline'],
  },
  garden: {
    place: 'New York Botanical Garden',
    borough: 'The Bronx',
    start: 'the Main Entrance on Southern Blvd',
    walk: 'Look for the glass dome of the Conservatory. Follow signs toward it and sketch one pattern from the gardens.',
    when: 'Late morning',
    minutes: 75,
    themes: ['park', 'garden', 'birds'],
    ticket: true,
  },
}

const interests: Record<string, RegExp> = {
  rest: /\b(burn(t|ed)? ?out|drained|tired|exhausted|overwhelmed|reset|stressed|low energy|unwind|decompress|fried|overstimulated|anxious|need a break)\b/,
  quiet: /\b(quiet(er)?|peaceful|calm|silence|alone|solitude|relax|uncrowded)\b/,
  read: /\b(read(ing)?|books?|novel|journal(ing)?)\b/,
  water: /\b(water(front)?|river(side)?|coast|shore|waves|ocean)\b/,
  beach: /\b(beach|boardwalk|surf|coney)\b/,
  sunset: /\b(sunset|golden hour|last light|sundown)\b/,
  night: /\b(night(time)?|after dark|lights|tonight|blue hour|dusk)\b/,
  photo: /\b(photo(graphy|s)?|camera|pictures?|shoot|portraits?)\b/,
  park: /\b(parks?|nature|trees|greenery)\b/,
  fall: /\b(autumn|fall|foliage|leaves)\b/,
  birds: /\b(bird(s|song|ing|watching)?|wildlife)\b/,
  lake: /\b(lake|pond|ramble)\b/,
  walk: /\b(walk(ing)?|hike|stroll|wander)\b/,
  architecture: /\b(architecture|buildings?|skyscrapers?)\b/,
  bridge: /\b(bridges?|cables)\b/,
  skyline: /\b(skyline|views?|panorama)\b/,
  above: /\b(above|observatory|high up)\b/,
  garden: /\b(gardens?|flowers?|botanical)\b/,
  indoor: /\b(indoors?|inside|rain(y|ing)?)\b/,
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const landmarks = Object.values(routes).map((route) => ({
  route,
  point: locations.find((p) => p.place === route.place.split(',')[0])!,
}))

function routeFor(story: Story) {
  if (!story.kind && Object.hasOwn(routes, story.id)) return routes[story.id]
  const named = landmarks.find(({ point }) => point.place === story.place)
  if (named && story.kind !== 'pin' && story.kind !== 'area') return named.route
  // Approximate local distances are only used to pick a public landmark, never for directions.
  let nearest = routes.river
  let distance = Infinity
  for (const { point, route } of landmarks) {
    const d = Math.hypot(point.lat - story.lat, (point.lng - story.lng) * 0.76)
    if (d < distance) {
      nearest = route
      distance = d
    }
  }
  return nearest
}

const editorial = new Set(['river', 'bench', 'pond', 'bridge', 'coney', 'lights', 'sky', 'garden'])

function label(story: Story, requested: boolean) {
  const generic = 'a shared NYC memory'
  if (!requested && (story.kind || !editorial.has(story.id))) return generic
  const title = story.title
    .replace(/[\p{C}“”]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const clean = title.normalize('NFKC')
  if (
    !clean ||
    /[@＠]|https?:|www\.|[\p{L}\p{N}]\s*[.。]\s*\p{L}{2,}|ignore previous|meet (?:me|at)|\b(?:call|text|dm|email|contact|whatsapp|telegram)\b/iu.test(
      clean,
    ) ||
    clean.replace(/\P{N}/gu, '').length >= 5
  )
    return generic
  return `“${title}”`
}

function score(story: Story, route: Route, text: string) {
  if (!text) return 0
  let points = text.includes(normalize(route.borough).replace(/^the /, '')) ? 20 : 0
  if (text.includes(normalize(route.place))) points += 30 + route.place.length * 2
  for (const theme of route.themes) if (interests[theme].test(text)) points += 5
  const tags = story.tags.map(normalize).filter((t) => ` ${text} `.includes(` ${t} `))
  return points + Math.min(tags.length, 3) * 3
}

function select(text: string, stories: Story[], previous: string | undefined, hints: string[]) {
  const last = stories.find((story) => story.id === previous)
  const another =
    /\b(another|different|second choice|second option|something else|other option|next one|elsewhere)\b/.test(
      text,
    ) || /^(next|second|try again)$/.test(text)
  if (last && !another && /\b(experience|recreate|relive|same)\b/.test(text)) return last
  const named = stories.find((story) => text && normalize(story.title) === text)
  if (named && !/^(try another|another|next|something else)$/.test(text)) return named

  const prior = last && routeFor(last)
  const keywords = normalize(hints.join(' '))
  let best = stories[0]
  let high = -Infinity
  for (const story of stories) {
    if (another && story === last && stories.length > 1) continue
    const route = routeFor(story)
    // Hints break close calls. Even several can't outweigh an explicit activity.
    let points = score(story, route, text) + Math.min(4, score(story, route, keywords) / 8)
    if (story.kind) points -= 0.25
    if (prior && another) {
      if (route.borough === prior.borough) points += 3
      if (route.place === prior.place) points -= 2
      points += route.themes.filter((theme) => prior.themes.includes(theme)).length
    } else if (story === last) points += 4
    if (points > high) {
      best = story
      high = points
    }
  }
  return best
}

function duration(text: string, fallback: number) {
  if (/\b(1 5 hours?|one and a half hours?|(?:an|1) hour and a half)\b/.test(text)) return 90
  const amount = text.match(/\b(\d{1,3}) ?(min(?:ute)?s?|m|h(?:ou)?rs?|h)\b/)
  if (amount && Number(amount[1])) {
    const minutes = Number(amount[1]) * (amount[2].startsWith('h') ? 60 : 1)
    return Math.min(minutes, 120)
  }
  if (/\bhalf (?:an? )?hour\b/.test(text)) return 30
  if (/\b(an|one) hour\b/.test(text)) return 60
  if (/\b(short(er)?|quick|brief)\b/.test(text) || interests.rest.test(text)) return 15
  return fallback
}

function when(message: string, text: string, fallback: string) {
  const clock = message.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b/i)
  const clock24 = message.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)
  const day = text.match(
    /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend)\b/,
  )?.[0]
  const period = text.match(
    /\b(after work|after school|after dark|sunrise|dawn|morning|noon|lunchtime|afternoon|evening|tonight|dusk|right now)\b/,
  )?.[0]
  let time = fallback
  if (clock)
    time = `${Number(clock[1])}${clock[2] ? ':' + clock[2] : ''} ${clock[3].toLowerCase()}m`
  else if (clock24) time = `${clock24[1]}:${clock24[2]}`
  else if (interests.sunset.test(text)) time = 'Just before sunset'
  else if (period) time = period
  else if (interests.night.test(text)) time = 'At dusk'
  if (day) time = `${day} ${time.replace(/^Weekday /, '').toLowerCase()}`
  return time[0].toUpperCase() + time.slice(1)
}

// Pin relative suggestions to the day they were made, not the day Saved is opened.
// Advance the New York calendar date, not the instant, across daylight saving changes.
function savedTime(time: string) {
  const relative = time.match(/^(today|tomorrow|tonight|right now)\b */i)
  if (!relative) return time
  const now = new Date()
  const timeZone = 'America/New_York'
  const parts = new Intl.DateTimeFormat('en-US', { timeZone }).formatToParts(now)
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const day = new Date(Date.UTC(part('year'), part('month') - 1, part('day')))
  const word = relative[1].toLowerCase()
  if (word === 'tomorrow') day.setUTCDate(day.getUTCDate() + 1)
  const date = day.toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'medium' })
  if (word === 'tonight') return `${date} · Evening`
  if (word === 'right now')
    return `${date} · ${now.toLocaleTimeString('en-US', { timeZone, timeStyle: 'short' })}`
  return `${date} · ${time.slice(relative[0].length)}`
}

function library(place: string, borough: string, start: string): Route {
  return {
    place,
    borough,
    start,
    when: 'Early afternoon',
    minutes: 35,
    themes: ['indoor', 'read'],
    walk: 'Browse the art shelves. Pick a photo book and find a city detail you recognize.',
  }
}

// Fixed route identities double as the only accepted group and follow-up destinations.
const destinations = {
  ...routes,
  brooklynLibrary: library(
    'Brooklyn Public Library, Central Library',
    'Brooklyn',
    '10 Grand Army Plaza',
  ),
  manhattanLibrary: library('Stavros Niarchos Foundation Library', 'Manhattan', '455 Fifth Ave'),
  queensLibrary: library('Queens Public Library, Central Library', 'Queens', '89-11 Merrick Blvd'),
  bronxLibrary: library('Bronx Library Center', 'The Bronx', '310 E Kingsbridge Rd'),
  statenLibrary: library('St. George Library Center', 'Staten Island', '5 Central Ave'),
  hudson: {
    ...routes.river,
    place: 'Hudson River Park',
    borough: 'Manhattan',
    start: 'Pier 45 at Christopher St',
    walk: 'Follow the pier toward the Hudson. Turn back for a second view of the Village rooftops.',
  },
  tower: {
    ...routes.sky,
    place: 'One World Trade Center',
    start: 'West St & Vesey St',
    ticket: false,
    walk: 'Stay outside. Look up at the tower from the sidewalk, then follow Vesey St west for a river view.',
  },
}
const byId = new Map<string, Route>(Object.entries(destinations))
const routeIds = new Map(Array.from(byId, ([id, route]) => [route, id] as const))

export function groupStart(routeId: string): string | undefined {
  const route = byId.get(routeId)
  if (route && !editorial.has(routeId)) return `at ${route.place}, ${route.start}`
}

// If the archive has no local match, borrow the mood, not the location.
function destination(route: Route, text: string, budget: boolean) {
  if (interests.indoor.test(text) || /\b(library|libraries)\b/.test(text)) {
    if (/\b(queens|lic|astoria|rockaway|gantry|long island city)\b/.test(text))
      return destinations.queensLibrary
    if (/\b(brooklyn|coney|prospect park|dumbo)\b/.test(text)) return destinations.brooklynLibrary
    if (text.includes('bronx')) return destinations.bronxLibrary
    if (text.includes('staten island')) return destinations.statenLibrary
    if (!budget && text.includes('observatory')) return routes.sky
    return destinations.manhattanLibrary
  }
  const local = [
    routes.prospect,
    routes.harbor,
    routes.astoria,
    routes.rockaway,
    routes.highline,
    routes.gantry,
    routes.field,
  ].find((r) => text.includes(normalize(r.place).replace(/^the /, '')))
  if (local) return local
  if (/\b(queens|long island city|lic|gantry)\b/.test(text) && route.borough !== 'Queens')
    return routes.gantry
  if (text.includes('staten island')) return routes.harbor
  if (route.borough === 'Manhattan' && !route.ticket && /\b(sunset|waterfront|hudson)\b/.test(text))
    return destinations.hudson
  return route
}

function activityFor(text: string, route: Route, brief: boolean) {
  let activity = route.walk
  if (brief) {
    if (route === routes.coney)
      activity = 'Sit facing the surf and listen for a break between waves.'
    else if (route.themes.includes('water'))
      activity =
        'Stay by the water. Pick a spot on the skyline and watch the river change below it.'
    else activity = 'Take a seat nearby. Put your phone away and listen for three different sounds.'
  }
  if (interests.read.test(text)) {
    const seat = route === routes.bench && !brief ? 'Pick a bench.' : 'Find a seat nearby.'
    activity = `${seat} Read a few pages and bookmark one line worth keeping.`
  } else if (interests.photo.test(text)) {
    activity = brief
      ? 'Stay in one spot. Frame a wide photo, then zoom in on one detail.'
      : `${activity} Take one wide photo and one close-up.`
  } else if (/\b(sketch(ing)?|draw(ing)?|art)\b/.test(text))
    activity += ' Sketch the outline without lifting your pen.'
  else if (/\b(date|partner|couple|romantic|friends?)\b/.test(text))
    activity += ' Each pick a favorite detail, then trade places.'
  else if (/\b(kids?|family|children)\b/.test(text))
    activity += ' Take turns trying to spot three things the same color.'
  if (/\b(coffee|picnic|tea)\b/.test(text))
    activity += ' Bring your own ' + (text.includes('coffee') ? 'coffee.' : 'snack and drink.')
  return activity
}

export function plan(
  message: string,
  stories: Story[],
  previous?: string,
  hints: string[] = [],
  previousRouteId?: string,
) {
  const text = normalize(message)
  const lastRoute = previousRouteId && byId.get(previousRouteId)
  const newRequest =
    /\b(another|different|experience|recreate|relive|brooklyn|manhattan|bronx|queens|staten island)\b/.test(
      text,
    )
  const refine =
    lastRoute &&
    !newRequest &&
    /\b(when|what time|shorter|longer|cheaper|minutes?|mins?|hours?|earlier|later|indoors?|inside|tomorrow|how much|what about|can we|make it)\b/.test(
      text,
    )
  const last = refine ? stories.find((s) => s.id === previous) : undefined
  const story = last ?? (stories.length ? select(text, stories, previous, hints) : undefined)
  const source = story ? routeFor(story) : routes.river
  const limited =
    /\b(wheelchair|mobility|accessible|step free|no stairs|walker|stroller|seated|bad knees|can t walk|cannot walk|(?:little|minimal|less|no|without|not much) walking)\b/.test(
      text,
    )
  const budget =
    /\$\s*\d/.test(message) ||
    /\b(free|budget|cheap|dollars?|bucks|no money|no cost|affordable|broke)\b/.test(text)
  const keepRoute =
    lastRoute && !newRequest && story && story.id === previous && normalize(story.title) !== text
  const base = keepRoute && lastRoute ? lastRoute : source
  const locationText =
    last && interests.indoor.test(text) ? `${text} ${normalize(base.borough)}` : text
  let route = destination(base, locationText, budget)
  const minutes = duration(text, route.minutes)
  const brief = minutes < 25 || limited || interests.rest.test(text)
  let alternative = ''
  const redirect = limited || (brief && !keepRoute)
  if (route.ticket && (redirect || budget)) {
    alternative = 'Skip admission. '
    route =
      route === routes.garden
        ? routes.field
        : interests.indoor.test(text)
          ? destinations.manhattanLibrary
          : destinations.tower
  }
  if (redirect) {
    if (route === routes.pond) route = routes.bench
    if (route === routes.bridge || route === routes.lights) route = routes.river
  }
  const fromShare =
    story?.kind &&
    (normalize(story.title) === text || /^(experience|recreate|relive) this$/.test(text))
  // Tags can select a suggested activity or time of day, never provide directions or copy.
  const themes = fromShare ? normalize(story.tags.join(' ')) : text
  const time = when(message, themes, route.when)
  if (route === routes.lights && /morning|daylight|sunrise|\bam\b/i.test(time)) route = routes.river
  const check =
    route.place.includes('Library') ||
    route === routes.highline ||
    route === routes.harbor ||
    interests.night.test(themes) ||
    /\b(late|early|now)\b/.test(text)
  const cost = route.ticket
    ? 'Check hours & ticket prices first'
    : check
      ? 'Free except transit; check hours'
      : 'Free except transit'
  let activity = activityFor(themes, route, brief)
  if (limited) activity += ' Check step-free access before heading out.'
  const credit = route.place !== source.place && story && !story.kind ? ` at ${source.place}` : ''
  const requested =
    !!story &&
    (message.trim().toLowerCase() === story.title.trim().toLowerCase() ||
      (text === 'experience this' && story.id === previous))
  const attribution = story ? `\nInspired by ${label(story, requested)}${credit}` : ''
  const details = `${minutes} min · ${cost}`
  const visit = !brief && route.visit
  let directions = `${alternative}Start at ${route.start}. `
  if (visit) directions += `${visit.path} `
  directions += activity
  if (visit) {
    directions += `\n\nStill true today: ${visit.note}`
    if (time === route.when) directions += ' For a quieter visit, try 7–9 am.'
  }
  const outing = {
    destination: `${route.place}, ${route.borough}`,
    timing: `${savedTime(time)} · ${details}`,
    directions,
  }
  return {
    reply: `${outing.destination} · ${time} · ${details}\n${outing.directions}${attribution}`,
    outing,
    routeId: routeIds.get(route)!,
    when: time,
    storyId: story?.id ?? '',
    photo: story?.photo ?? '',
  }
}
