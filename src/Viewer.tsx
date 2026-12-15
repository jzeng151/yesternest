import { useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Pause,
  MoveHorizontal,
} from 'lucide-react'
import { nameOf, type View, type Details } from './journal'
import { Sheet, message, useMedia } from './ui'
import './viewer.css'
export type Edits = {
  save: (next: Details) => Promise<void>
  remove: () => Promise<void>
  status: string
  locked?: boolean
  actions?: ReactNode
}

function Entry({
  m,
  edits,
  close,
  photo,
}: {
  m: View
  edits?: Edits
  close: () => void
  photo: string | undefined
}) {
  const [draft, change] = useState<Details>(m),
    [confirm, ask] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState('')
  async function apply(deleting: boolean) {
    if (!edits || busy) return
    lock(true)
    try {
      if (deleting) await edits.remove()
      else
        await edits.save({
          ...draft,
          title: draft.title.trim(),
          place: draft.place.trim(),
          period: draft.period.trim(),
        })
      close()
    } catch (e) {
      fail(message(e))
      lock(false)
    }
  }
  return (
    <Sheet title={edits ? 'Journal' : nameOf(m)} close={close} locked={busy}>
      {!edits ? (
        <>
          <p>{[m.place, m.period].filter(Boolean).join(' · ')}</p>
          <p className="prose">{m.note}</p>
          <div className="tags">
            {m.tags?.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          {m.credit && (
            <p className="small">
              Photo: {m.credit} ·{' '}
              <a className="line" href="/photos/CREDITS.md" target="_blank" rel="noreferrer">
                Credits
              </a>
            </p>
          )}
        </>
      ) : confirm ? (
        <>
          <p>Delete this memory and its photo? This can’t be undone.</p>
          <div className="choices">
            <button disabled={busy} className="primary" onClick={() => ask(false)}>
              Cancel
            </button>
            <button className="danger" disabled={busy} onClick={() => apply(true)}>
              Confirm deletion
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void apply(false)
          }}
        >
          <fieldset disabled={busy}>
            <label>
              Title
              <input
                maxLength={80}
                value={draft.title}
                placeholder="An evening by the river"
                onChange={(e) => change({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Place
              <input
                maxLength={100}
                placeholder="Park, street or neighborhood"
                value={draft.place}
                onChange={(e) => change({ ...draft, place: e.target.value })}
              />
            </label>
            <label>
              When
              <input
                maxLength={60}
                value={draft.period}
                placeholder="A date, season or year"
                onChange={(e) => change({ ...draft, period: e.target.value })}
              />
            </label>
            <label>
              Note
              <textarea
                placeholder="What can’t the photo tell you?"
                maxLength={4000}
                rows={4}
                value={draft.note}
                onChange={(e) => change({ ...draft, note: e.target.value })}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.wide}
                onChange={(e) => change({ ...draft, wide: e.target.checked })}
              />
              Panorama
            </label>
            <button className="primary">{busy ? 'Saving…' : 'Save changes'}</button>
            <div className="bottom-links">
              <a href={photo} download="memory">
                <Download />
                Original
              </a>
              <button type="button" className="danger" onClick={() => ask(true)}>
                Delete memory
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
function Panorama({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null),
    origin = useRef(0)
  function step(direction: number) {
    box.current?.scrollBy({ left: direction * innerWidth * 0.45, behavior: 'instant' })
  }
  return (
    <>
      <div
        ref={box}
        className="pan"
        role="region"
        aria-label="Panorama"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') {
            e.currentTarget.setPointerCapture(e.pointerId)
            origin.current = e.clientX + e.currentTarget.scrollLeft
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' && e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.scrollLeft = origin.current - e.clientX
        }}
      >
        <img
          draggable={false}
          src={src}
          alt={title}
          onLoad={() => {
            const el = box.current!
            el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
          }}
        />
      </div>
      <button className="float left" aria-label="Pan left" onClick={() => step(-1)}>
        <ChevronLeft />
      </button>
      <button className="float right" aria-label="Pan right" onClick={() => step(1)}>
        <ChevronRight />
      </button>
    </>
  )
}
export function Viewer({
  m,
  edits,
  back,
  experience,
}: {
  m: View
  edits?: Edits
  back: () => void
  experience?: () => void
}) {
  const src = useMedia(m.photo),
    audio = useMedia(m.audio)
  const [journal, set] = useState(false),
    [playing, toggle] = useState(false)
  const player = useRef<HTMLAudioElement>(null)
  return (
    <main className="viewer">
      {src &&
        (m.wide ? <Panorama src={src} title={nameOf(m)} /> : <img src={src} alt={nameOf(m)} />)}
      <div className="view-head">
        <button aria-label="Back" onClick={back}>
          <ArrowLeft />
        </button>
        {edits ? (
          <span>{edits.status}</span>
        ) : m.wide ? (
          <span>
            <MoveHorizontal /> Drag to explore
          </span>
        ) : null}
      </div>
      <section className="view-foot">
        <div>
          <h1>{nameOf(m)}</h1>
          <small>{[m.title && m.place, m.period].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="choices">
          {experience && (
            <button className="primary" onClick={experience}>
              Experience this
            </button>
          )}
          {audio && (
            <>
              <audio
                ref={player}
                src={audio}
                onPlay={() => toggle(true)}
                onPause={() => toggle(false)}
              />
              <button
                className="light"
                onClick={() => (playing ? player.current?.pause() : player.current?.play())}
              >
                {playing ? <Pause /> : <Headphones />}
                {playing ? 'Pause' : 'Listen'}
              </button>
            </>
          )}
          <button className="light" disabled={edits?.locked} onClick={() => set(true)}>
            <BookOpen />
            Journal
          </button>
          {edits?.actions}
        </div>
      </section>
      {journal && <Entry photo={src} m={m} edits={edits} close={() => set(false)} />}
    </main>
  )
}
