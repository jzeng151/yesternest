import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Camera, ImagePlus, BookOpen } from 'lucide-react'
import {
  localDelete,
  localInsert,
  localList,
  localUpdate,
  photoMemory,
  nameOf,
  type Memory,
} from './journal'
import { useMedia, Sheet, message } from './ui'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/newsreader/index.css'
import './style.css'

import { Viewer } from './Viewer'
import { Header, Explore } from './Explore'
import { examples } from './places'
function Capture({ close, save }: { close: () => void; save: (m: Memory) => Promise<void> }) {
  const [error, fail] = useState(''),
    [busy, lock] = useState(false)
  async function pick(file?: File) {
    if (!file || busy) return
    lock(true)
    fail('')
    try {
      await save(await photoMemory(file))
      close()
    } catch (e) {
      fail(message(e))
      lock(false)
    }
  }
  return (
    <Sheet title="Capture a memory" close={close} locked={busy}>
      <p>Start with one photo. Add a panorama if you’d like to look around later.</p>
      <div className="choices">
        {['Choose photo', 'Take photo'].map((label, i) => (
          <label key={label} className="pick">
            {i ? <Camera /> : <ImagePlus />}
            {label}
            <input
              disabled={busy}
              type="file"
              aria-label={label}
              accept="image/jpeg,image/png,image/webp"
              capture={i ? 'environment' : undefined}
              onChange={(e) => {
                void pick(e.currentTarget.files?.[0])
                e.currentTarget.value = ''
              }}
            />
          </label>
        ))}
      </div>
      <p className="small">Private to this browser. Clearing site data removes local memories.</p>
      {busy && <p role="status">Saving…</p>}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
function Card({ m }: { m: Memory }) {
  const src = useMedia(m.photo)
  return (
    <button
      className="card"
      aria-label={nameOf(m)}
      onClick={() => (location.hash = '/memory/' + m.id)}
    >
      <img src={src || undefined} alt="" />
      <strong>{nameOf(m)}</strong>
      <small>{m.period}</small>
    </button>
  )
}
function App() {
  const [route, go] = useState(location.hash),
    [items, set] = useState<Memory[]>([]),
    [hydrated, setHydrated] = useState(false),
    [capture, toggle] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    const onRoute = () => go(location.hash)
    addEventListener('hashchange', onRoute)
    localList()
      .then((memories) => {
        set(memories)
        setHydrated(true)
      })
      .catch((e) => fail(message(e)))
    return () => removeEventListener('hashchange', onRoute)
  }, [])
  async function add(m: Memory) {
    await localInsert(m)
    set((prev) => [m, ...prev])
    location.hash = '/memory/' + m.id
  }
  const current = items.find((m) => route === '#/memory/' + m.id)
  const tab = route.slice(2).split('/')[0]
  const stories = [...examples.slice(1), examples[0]]
  const story = stories.find((m) => route === '#/visit/' + m.id)
  const [from, remember] = useState('')
  useEffect(() => {
    if (!story) remember(tab)
  }, [tab, story])
  const journal = tab === 'journal' || tab === 'memory'
  return (
    <>
      {!story && !current && <Header tab={journal ? 'journal' : tab} add={() => toggle(true)} />}
      {current ? (
        <Viewer
          key={current.id}
          m={current}
          back={() => (location.hash = '/journal')}
          edits={{
            save: async (next) => {
              const updated = { ...current, ...next }
              await localUpdate(updated)
              set((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
            },
            status: 'Saved in this browser only.',
            remove: async () => {
              await localDelete(current.id)
              set((p) => p.filter((m) => m.id !== current.id))
              location.hash = '/journal'
            },
          }}
        />
      ) : journal ? (
        <main className="wrap">
          <div className="section-title">
            <h1>My journal</h1>
          </div>
          {error && <p role="alert">{error}</p>}
          {hydrated && !items.length && !error && (
            <div className="empty">
              <BookOpen />
              <h2>Your journal is empty</h2>
              <p>
                Save a photo of a place you want to revisit.
                <br />
                Your memories stay in this browser.
              </p>
              <button className="primary" onClick={() => toggle(true)}>
                Add your first photo
              </button>
            </div>
          )}
          <div className="grid">
            {items.map((m) => (
              <Card key={m.id} m={m} />
            ))}
          </div>
        </main>
      ) : (
        <Explore
          key={story ? from : tab}
          hidden={!!story}
          stories={stories}
          savedOnly={(story ? from : tab) === 'saved'}
        />
      )}
      {story && (
        <Viewer
          key={story.id}
          m={story}
          back={() => (location.hash = from === 'saved' ? '/saved' : '/')}
        />
      )}
      {capture && <Capture close={() => toggle(false)} save={add} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
