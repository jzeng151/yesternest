import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Camera, ImagePlus, Plus } from 'lucide-react'
import { localDelete, localList, localSave, photoMemory, nameOf, type Memory } from './journal'
import { useMedia, Sheet, message } from './ui'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/newsreader/index.css'
import './style.css'

import { Viewer } from './Viewer'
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
    [capture, toggle] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    const onRoute = () => go(location.hash)
    addEventListener('hashchange', onRoute)
    localList()
      .then(set)
      .catch((e) => fail(message(e)))
    return () => removeEventListener('hashchange', onRoute)
  }, [])
  async function save(m: Memory) {
    await localSave(m)
    set((prev) => [m, ...prev.filter((item) => item.id !== m.id)])
    location.hash = '/memory/' + m.id
  }
  const current = items.find((m) => route === '#/memory/' + m.id)
  if (current)
    return (
      <Viewer
        key={current.id}
        m={current}
        back={() => (location.hash = '/journal')}
        edits={{
          save: (next) => save({ ...current, ...next }),
          status: 'Saved in this browser only.',
          remove: async () => {
            await localDelete(current.id)
            set((p) => p.filter((m) => m.id !== current.id))
            location.hash = '/journal'
          },
        }}
      />
    )
  return (
    <>
      <header>
        <a className="brand" href="#/">
          Yesternest
        </a>
        <button className="primary" onClick={() => toggle(true)}>
          <Plus />
          Capture
        </button>
      </header>
      <main className="wrap">
        <h1>My journal</h1>
        {error && <p role="alert">{error}</p>}
        {!items.length && <p>Your journal is empty</p>}
        <div className="grid">
          {items.map((m) => (
            <Card key={m.id} m={m} />
          ))}
        </div>
      </main>
      {capture && <Capture close={() => toggle(false)} save={save} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
