import { useEffect, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Bookmark,
  MapPin,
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
        <img src="/mark.svg" alt="" />
        Yesternest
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
        {children}
        <button className="primary" onClick={add}>
          <Plus />
          Capture
        </button>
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
      <img alt="" src={m.photo} fetchPriority="high" />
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
}: {
  stories: Story[]
  savedOnly: boolean
  hidden: boolean
}) {
  const [saved, store] = useState(() => bookmarks(stories)),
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
      [m.title, m.place, ...m.tags].join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <main hidden={hidden} className="wrap explore">
      {!savedOnly && <Feature />}
      <div className="section-title">
        <h1>{savedOnly ? 'Saved places' : 'Explore New York'}</h1>
        <label className="search">
          <Search />
          <input
            type="search"
            value={search}
            placeholder="Search places or tags"
            aria-label="Search places or tags"
            onChange={(e) => find(e.target.value)}
          />
        </label>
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
      <div className="grid stories">
        {visible.map((m) => (
          <article key={m.id} className="card">
            <a aria-label={m.title} href={'#/visit/' + m.id}>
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
      <footer>
        NYC collection ·{' '}
        <a className="line" href="/photos/CREDITS.md" target="_blank" rel="noreferrer">
          Photo credits
        </a>
      </footer>
    </main>
  )
}
