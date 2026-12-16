import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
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
import { Rooftop } from './rooftop/Rooftop'
import { MotionSwitch } from './rooftop/Motion'
export function Header({
  tab,
  add,
  children,
}: {
  tab: string
  add: () => void
  children?: ReactNode
}) {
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
          <a key={String(path)} href={'#/' + path} aria-current={path === tab ? 'page' : undefined}>
            <Icon />
            {String(label)}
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
function legacyBookmarks(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem('reading') || '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}
// A write touches only one story, so two tabs can't replace each other's bookmarks.
const bookmarkKey = (id: string) => `reading:${id}`
function bookmarks(stories: Story[]) {
  const legacy = legacyBookmarks()
  try {
    return stories
      .map((m) => m.id)
      .filter((id) => {
        const value = localStorage.getItem(bookmarkKey(id))
        return value === null ? legacy.includes(id) : value === '1'
      })
  } catch {
    return legacy
  }
}
export function Explore({
  stories,
  savedOnly,
  hidden,
  requested,
  onHandled,
}: {
  stories: Story[]
  savedOnly: boolean
  hidden: boolean
  requested?: { id: string; title: string }
  onHandled: () => void
}) {
  const collection = useRef<HTMLHeadingElement>(null)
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
        <Collection stories={stories} savedOnly={savedOnly} heading={collection} />
        {!savedOnly && (
          <Planner ref={planner} requested={requested} onHandled={onHandled}>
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
  savedOnly,
  heading,
}: {
  stories: Story[]
  savedOnly: boolean
  heading: Ref<HTMLHeadingElement>
}) {
  const [saved, store] = useState(() => bookmarks(stories)),
    [map, setMap] = useState(false),
    [tag, choose] = useState('All'),
    [search, find] = useState(''),
    [err, fail] = useState('')
  useEffect(() => {
    const sync = () => store(bookmarks(stories))
    addEventListener('storage', sync)
    sync()
    return () => removeEventListener('storage', sync)
  }, [stories])
  function toggle(id: string) {
    try {
      localStorage.setItem(bookmarkKey(id), saved.includes(id) ? '0' : '1')
      store(bookmarks(stories))
      fail('')
    } catch {
      fail('This browser isn’t allowing bookmarks.')
    }
  }
  const visible = stories.filter(
    (m) =>
      (!savedOnly || saved.includes(m.id)) &&
      (tag === 'All' || m.tags.includes(tag)) &&
      tagKey(search)
        .split(' ')
        .every((word) => tagKey([m.title, m.place, ...m.tags].join(' ')).includes(word)),
  )
  return (
    <>
      <div className="section-title">
        {savedOnly ? (
          <h1>Saved places</h1>
        ) : (
          <h2 ref={heading} tabIndex={-1}>
            Explore New York
          </h2>
        )}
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
      {err && <p role="alert">{err}</p>}
      {map && visible.length > 0 ? (
        <Suspense fallback={<p>Loading map…</p>}>
          <PlaceMap stories={visible} />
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
                aria-label={(saved.includes(m.id) ? 'Unsave ' : 'Save ') + m.place}
                aria-pressed={saved.includes(m.id)}
                onClick={() => toggle(m.id)}
              >
                <Bookmark fill={saved.includes(m.id) ? 'currentColor' : 'none'} />
              </button>
            </article>
          ))}
        </div>
      )}
      {!visible.length && (
        <div className="empty">
          {savedOnly && !saved.length ? (
            <>
              <h2>No saved places yet</h2>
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
