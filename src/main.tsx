import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, updateDetails } from './api'
import { useAccount } from './useAccount'
import { useSaved } from './useSaved'
import { AccountButton, SaveToAccount } from './Account'
import { Camera, ImagePlus, BookOpen } from 'lucide-react'
import {
  localDelete,
  localInsert,
  localList,
  localUpdate,
  memoryMoves,
  photoMemory,
  nameOf,
  type Memory,
  type View,
} from './journal'
import { useMedia, Sheet, message } from './ui'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/newsreader/standard.css'
import './style.css'

import { Viewer } from './Viewer'
import { Header, Explore } from './Explore'
import { MotionProvider } from './rooftop/Motion'
import { examples, type Story } from './places'
import { Sharing } from './Sharing'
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
function Card({ m, account = false }: { m: View; account?: boolean }) {
  const src = useMedia(m.photo)
  return (
    <button
      className="card"
      aria-label={nameOf(m)}
      onClick={() => (location.hash = (account ? '/account/' : '/memory/') + m.id)}
    >
      <img src={src || undefined} alt="" />
      <strong>{nameOf(m)}</strong>
      <small>
        {m.period}
        {account && ' · Account'}
      </small>
    </button>
  )
}
function App() {
  const { cloud, setCloud, ready, accountError, session, guardView, move, moving } = useAccount()
  const [navigation, go] = useState({ route: location.hash }),
    { route } = navigation,
    [items, set] = useState<Memory[]>([]),
    [hydrated, setHydrated] = useState(false),
    [capture, toggle] = useState(false),
    [error, fail] = useState('')
  useEffect(() => {
    const onRoute = () => go({ route: location.hash })
    addEventListener('hashchange', onRoute)
    const moves = memoryMoves()
    moves.onmessage = ({ data: id }: MessageEvent<string>) => {
      set((prev) => prev.filter((m) => m.id !== id))
    }
    localList()
      .then((memories) => {
        set(memories)
        setHydrated(true)
      })
      .catch((e) => fail(message(e)))
    return () => {
      moves.close()
      removeEventListener('hashchange', onRoute)
    }
  }, [])
  async function add(m: Memory) {
    await localInsert(m)
    set((prev) => [m, ...prev])
    location.hash = '/memory/' + m.id
  }
  const current = items.find((m) => route === '#/memory/' + m.id)
  const tab = route.slice(2).split('/')[0]
  const [publicItems, load] = useState<Story[]>([])
  const [stale, refresh] = useState(0)
  const [checked, report] = useState<{
    navigation: typeof navigation
    state: 'ready' | 'error'
    availableIds?: Set<string>
  }>()
  const state = checked?.navigation === navigation ? checked.state : 'waiting'
  useEffect(() => {
    let live = true
    api<Story[]>('stories')
      .then((rows) => {
        if (live) {
          load(rows)
          const availableIds = new Set([...rows, ...examples].map((story) => story.id))
          report({ navigation, state: 'ready', availableIds })
        }
      })
      .catch(() => {
        if (live) {
          load([])
          // Keep only the last known availability for Saved, never stale public content.
          report((last) => ({ navigation, state: 'error', availableIds: last?.availableIds }))
        }
      })
    return () => {
      live = false
    }
  }, [stale, navigation])
  const stories = [...publicItems, ...examples.slice(1), examples[0]]
  const saved = useSaved(stories, checked?.availableIds)
  const visiting = tab === 'visit'
  const story = (state === 'ready' ? stories : examples).find((m) => route === '#/visit/' + m.id)
  const [from, remember] = useState('')
  const [requested, requestPlan] = useState<{ id: string; title: string }>()
  useEffect(() => {
    if (tab !== 'visit') remember(tab)
  }, [tab])
  const feed = visiting ? from : tab
  const accountMemory = cloud.memories.find((m) => route === '#/account/' + m.id)
  const owner = cloud.username
  const journal = tab === 'journal' || tab === 'memory' || tab === 'account'
  return (
    <>
      {!visiting && !current && !accountMemory && (
        <Header tab={journal ? 'journal' : tab} saved={saved} add={() => toggle(true)}>
          {(ready || owner) && <AccountButton owner={owner} onChange={session} />}
        </Header>
      )}
      {current ? (
        <Viewer
          key={current.id}
          m={current}
          back={() => (location.hash = '/journal')}
          edits={{
            save: async (next) => {
              const updated = await localUpdate(next)
              set((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
            },
            status: 'Saved in this browser only.',
            locked: moving,
            actions: ready && (
              <SaveToAccount
                key={owner}
                owner={owner}
                onChange={session}
                busy={moving}
                move={() =>
                  move(current, () => {
                    set((prev) => prev.filter((m) => m.id !== current.id))
                    location.hash = '/account/' + current.id
                  })
                }
              />
            ),
            remove: async () => {
              await localDelete(current.id)
              set((p) => p.filter((m) => m.id !== current.id))
              location.hash = '/journal'
            },
          }}
        />
      ) : accountMemory && owner ? (
        <Viewer
          key={'account-' + owner + '-' + accountMemory.id}
          m={accountMemory}
          back={() => (location.hash = '/journal')}
          edits={{
            status: 'Saved to your account.',
            actions: (
              <Sharing
                owner={owner}
                memory={accountMemory}
                tags={stories.flatMap((m) => m.tags)}
                refresh={() => refresh((n) => n + 1)}
              />
            ),
            save: async (next) => {
              const active = guardView()
              await updateDetails(owner, next)
              if (!active()) return
              setCloud((prev) => ({
                ...prev,
                memories: prev.memories.map((m) => (m.id === next.id ? { ...m, ...next } : m)),
              }))
            },
            remove: async () => {
              const active = guardView()
              await api('memories/' + accountMemory.id, 'DELETE', owner)
              if (!active()) return
              setCloud((prev) => ({
                ...prev,
                memories: prev.memories.filter((m) => m.id !== accountMemory.id),
              }))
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
          {ready &&
            hydrated &&
            !items.length &&
            !cloud.memories.length &&
            !error &&
            !accountError && (
              <div className="empty">
                <BookOpen />
                <h2>Your journal is empty</h2>
                <p>
                  Save a photo of a place you want to revisit.
                  <br />
                  New memories stay in this browser until you save them to an account.
                </p>
                <button className="primary" onClick={() => toggle(true)}>
                  Add your first photo
                </button>
              </div>
            )}
          <div className="grid">
            {cloud.memories.map((m) => (
              <Card key={'account-' + m.id} m={m} account />
            ))}
            {items.map((m) => (
              <Card key={m.id} m={m} />
            ))}
          </div>
        </main>
      ) : (
        <>
          {!visiting && state === 'error' && (
            <p role="alert" className="wrap">
              Public memories could not load.{' '}
              <button onClick={() => refresh((n) => n + 1)}>Retry</button>
            </p>
          )}
          <Explore
            key={feed}
            hidden={visiting}
            stories={stories}
            state={state}
            saved={saved}
            view={
              feed !== 'saved' ? 'explore' : route === '#/saved/outings' ? 'outings' : 'memories'
            }
            requested={!visiting ? requested : undefined}
            onHandled={() => requestPlan(undefined)}
          />
        </>
      )}
      {visiting && !story && (
        <main className="wrap empty">
          <h2>
            {state === 'waiting'
              ? 'Opening memory…'
              : state === 'error'
                ? 'Could not load this memory.'
                : 'This memory is unavailable.'}
          </h2>
          <a className="primary" href={from === 'saved' ? '#/saved' : '#/'}>
            {from === 'saved' ? 'Saved memories' : 'Explore New York'}
          </a>
        </main>
      )}
      {story && (
        <Viewer
          key={story.id}
          m={story}
          experience={() => {
            requestPlan({ id: story.id, title: story.title })
            location.hash = '/'
          }}
          back={() => (location.hash = from === 'saved' ? '/saved' : '/')}
        />
      )}
      {accountError && (
        <p className="notice" role="alert">
          {accountError}
        </p>
      )}
      {capture && <Capture close={() => toggle(false)} save={add} />}
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionProvider>
    <App />
  </MotionProvider>,
)
