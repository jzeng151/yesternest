import { lazy, Suspense, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import type { Saved } from './useSaved'
import { catalog, tagKey } from './catalog'
const PlaceMap = lazy(() => import('./MapView').then((m) => ({ default: m.PlaceMap })))
import {
  ArrowRight,
  ArrowLeft,
  Bookmark,
  MapPin,
  Map as MapIcon,
  Sunset,
  Trees,
  Building2,
  Waves,
  Moon,
  Search,
  LayoutGrid,
  X,
  Compass,
  BookOpen,
  Plus,
} from 'lucide-react'
import { type Story, examples } from './places'
import './explore.css'
import { Planner } from './Planner'
import { SavedHeader, SavedOutings } from './Saved'
import { Rooftop } from './rooftop/Rooftop'
import { MotionSwitch } from './rooftop/Motion'
export function Header({
  tab,
  saved,
  add,
  children,
}: {
  tab: string
  saved: Saved
  add: () => void
  children?: ReactNode
}) {
  const savedCount = saved.memoryCount + saved.outings.length
  const savedPath = !saved.memoryCount && saved.outings.length ? 'saved/outings' : 'saved'
  return (
    <header>
      <a className="brand" href="#/">
        <img src="/twig/wordmark.svg" alt="Yesternest" width="574" height="100" />
      </a>
      <nav>
        {(
          [
            ['', 'Explore', Compass],
            ['journal', 'My journal', BookOpen],
            ['saved', 'Saved', Bookmark],
          ] as const
        ).map(([path, label, Icon]) => (
          <a
            key={path}
            href={'#/' + (path === 'saved' ? savedPath : path)}
            aria-current={path === tab ? 'page' : undefined}
          >
            <Icon />
            {path === 'saved' && savedCount ? `Saved (${savedCount})` : label}
          </a>
        ))}
      </nav>
      <div className="tools">
        {tab !== 'journal' && tab !== 'saved' && <MotionSwitch />}
        <button className="primary" onClick={add}>
          <Plus />
          Capture
        </button>
        {children}
      </div>
    </header>
  )
}
const filters = [
  ['All', LayoutGrid],
  ['Waterfront', Waves],
  ['Parks', Trees],
  ['Golden hour', Sunset],
  ['Architecture', Building2],
  ['Night', Moon],
] as const
const featured = [examples[0], examples[1], examples[3]]
function Feature() {
  const [slide, set] = useState(0),
    m = featured[slide]
  return (
    <section className="feature" aria-label="Featured memories">
      <img alt="" src={m.photo} loading="lazy" />
      <div className="feature-copy" aria-live="polite">
        <div className="eyebrow">
          <span />
          Featured memory
        </div>
        <h2>{m.title}</h2>
        <div className="location">
          <MapPin />
          {m.place}
          <i />
          {m.period}
        </div>
        <a className="light" href={'#/visit/' + m.id}>
          Open memory <ArrowRight />
        </a>
      </div>
      <div className="slider">
        <div className="steps" aria-hidden="true">
          {featured.map((f, i) => (
            <span key={f.id} className={i === slide ? 'on' : ''} />
          ))}
        </div>
        {[ArrowLeft, ArrowRight].map((Icon, i) => (
          <button
            className="icon"
            key={i}
            aria-label={i ? 'Next feature' : 'Previous feature'}
            onClick={() => set((slide + (i ? 1 : -1) + featured.length) % featured.length)}
          >
            <Icon />
          </button>
        ))}
      </div>
    </section>
  )
}
type CollectionState = 'waiting' | 'ready' | 'error'

export function Explore({
  stories,
  state,
  saved,
  view,
  hidden,
  requested,
  onHandled,
}: {
  stories: Story[]
  state: CollectionState
  saved: Saved
  view: 'explore' | 'memories' | 'outings'
  hidden: boolean
  requested?: { id: string; title: string }
  onHandled: () => void
}) {
  const collection = useRef<HTMLHeadingElement>(null)
  const savedOnly = view !== 'explore'
  const showOutings = view === 'outings'
  const planner = useRef<{ focus: () => void }>(null)
  return (
    <main hidden={hidden} className="explore">
      {!savedOnly && !hidden && (
        <Rooftop
          explore={() => {
            collection.current?.focus({ preventScroll: true })
            collection.current?.scrollIntoView({ block: 'start' })
          }}
          plan={() => planner.current?.focus()}
        />
      )}
      <div className="wrap">
        {savedOnly && <SavedHeader saved={saved} showOutings={showOutings} />}
        {showOutings ? (
          <SavedOutings saved={saved} />
        ) : (
          <Collection
            stories={savedOnly ? saved.memories : stories}
            state={state}
            saved={saved}
            savedOnly={savedOnly}
            heading={collection}
          />
        )}
        {!savedOnly && (
          <Planner ref={planner} saved={saved} requested={requested} onHandled={onHandled}>
            <Feature />
          </Planner>
        )}
        <footer>
          NYC collection ·{' '}
          <a className="line" href="/photos/CREDITS.md" target="_blank" rel="noreferrer">
            Photo credits
          </a>
        </footer>
      </div>
    </main>
  )
}

function Collection({
  stories,
  state,
  saved,
  savedOnly,
  heading,
}: {
  stories: Story[]
  state: CollectionState
  saved: Saved
  savedOnly: boolean
  heading: Ref<HTMLHeadingElement>
}) {
  const [map, setMap] = useState(false),
    [tag, choose] = useState('All'),
    [search, find] = useState(''),
    [confirmation, confirm] = useState(''),
    [failedId, fail] = useState('')
  const feedback = useRef<HTMLAnchorElement>(null)
  useLayoutEffect(() => {
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [confirmation])
  function toggle(id: string) {
    try {
      saved.toggleMemory(id)
      confirm(saved.bookmarks.has(id) ? '' : id)
      fail('')
    } catch {
      confirm('')
      fail(id)
    }
  }
  const words = tagKey(search).split(' ')
  const visible = stories.filter(
    (m) =>
      (tag === 'All' || m.tags.includes(tag)) &&
      words.every((word) => tagKey([m.title, m.place, ...m.tags].join(' ')).includes(word)),
  )
  const groups = new Map<string, Story[]>()
  for (const story of visible) {
    const key = `${story.lat},${story.lng}`
    const group = groups.get(key)
    if (group) group.push(story)
    else groups.set(key, [story])
  }
  const total = stories.length
  const missingBookmarks = savedOnly && !total && saved.memoryCount > 0
  const filtered = tag !== 'All' || !!tagKey(search)
  return (
    <>
      <div className="section-title">
        <div>
          {!savedOnly && (
            <h2 ref={heading} tabIndex={-1}>
              Explore New York
            </h2>
          )}
          <p className="collection-size" role="status" aria-label="Collection size">
            {state === 'waiting' ? (
              'Loading memories…'
            ) : missingBookmarks ? (
              'Your bookmarked memories couldn’t load.'
            ) : (
              <>
                {filtered && `Showing ${visible.length} of `}
                {total} {total === 1 ? 'memory' : 'memories'}
                {groups.size === 1
                  ? ' at 1 place'
                  : groups.size > 1 && ` across ${groups.size} places`}
                {state === 'error' && ' · Editorial collection only'}
              </>
            )}
          </p>
        </div>
        <label className="search">
          <Search />
          <input
            type="search"
            value={search}
            placeholder="Search places or tags"
            aria-label="Search places or tags"
            list="catalog"
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <datalist id="catalog">
          {search.trim() &&
            [...catalog(stories.flatMap((m) => m.tags)).values()]
              .filter((t) => tagKey(t).includes(tagKey(search)))
              .map((t) => <option key={t} value={t} />)}
        </datalist>
        <div className="views">
          <button aria-label="Feed" aria-pressed={!map} onClick={() => setMap(false)}>
            <LayoutGrid />
            <span>Feed</span>
          </button>
          <button aria-label="Map" aria-pressed={map} onClick={() => setMap(true)}>
            <MapIcon />
            <span>Map</span>
          </button>
        </div>
      </div>
      <div className="filters">
        {filters.map(([t, Icon]) => (
          <button key={t} aria-pressed={tag === t} onClick={() => choose(t)}>
            <Icon />
            {t}
          </button>
        ))}
      </div>
      {map && visible.length > 0 ? (
        <Suspense fallback={<p>Loading map…</p>}>
          <PlaceMap stories={visible} groups={groups} />
        </Suspense>
      ) : (
        <div className="grid stories">
          {visible.map((m) => (
            <article key={m.id} className="card">
              <a href={'#/visit/' + m.id}>
                <div className="print">
                  <img src={m.photo} alt="" loading="lazy" />
                  {m.wide && <span className="wide">Wide view</span>}
                </div>
                <strong>{m.title}</strong>
                <small>
                  <MapPin />
                  {m.place}
                </small>
              </a>
              <button
                className="mark icon"
                aria-label={(saved.bookmarks.has(m.id) ? 'Unsave ' : 'Save ') + m.place}
                aria-pressed={saved.bookmarks.has(m.id)}
                onClick={() => toggle(m.id)}
              >
                <Bookmark fill={saved.bookmarks.has(m.id) ? 'currentColor' : 'none'} />
              </button>
              {failedId === m.id && <p role="alert">This browser isn’t allowing bookmarks.</p>}
              <div className="save-feedback" role="status">
                {confirmation === m.id && saved.bookmarks.has(m.id) && (
                  <>
                    Saved to your collection.{' '}
                    <a ref={feedback} href="#/saved">
                      View saved
                    </a>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {!visible.length && state !== 'waiting' && !missingBookmarks && (
        <div className="empty">
          {savedOnly && !total ? (
            <>
              <h2>No saved memories yet</h2>
              <p>Use the bookmark on a memory to keep it here in this browser.</p>
              <a className="primary" href="#/">
                Explore New York
              </a>
            </>
          ) : (
            <>
              <p>No memories match this search.</p>
              <button
                className="primary"
                onClick={() => {
                  choose('All')
                  find('')
                }}
              >
                <X />
                Clear filters
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
