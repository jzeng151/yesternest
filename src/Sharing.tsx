import { lazy, Suspense, useState, useEffect } from 'react'
import { Share2, X } from 'lucide-react'
import { api } from './api'
import { Sheet } from './ui'
import { catalog, locations, tagKey, rounded, type PublicDetails, type Point } from './catalog'
import type { View } from './journal'
import './sharing.css'
const Picker = lazy(() => import('./MapView').then((m) => ({ default: m.Picker })))

type Props = { owner: string; memory: View; tags: string[]; refresh: () => void }
export function Sharing(props: Props) {
  const [open, set] = useState(false)
  return (
    <>
      <button className="light" onClick={() => set(true)}>
        <Share2 />
        Share
      </button>
      {open && <Publisher {...props} close={() => set(false)} />}
    </>
  )
}
function Tags({
  labels,
  value,
  change,
}: {
  labels: string[]
  value: string[]
  change: (next: string[]) => void
}) {
  const [query, search] = useState('')
  const options = catalog(labels),
    key = tagKey(query),
    exact = options.get(key)
  const candidates = [...options]
    .filter(([k, label]) => k.includes(key) && !value.includes(label))
    .sort(([a], [b]) => Number(b === key) - Number(a === key))
  function add(tag: string) {
    if (!value.includes(tag) && value.length < 12) change([...value, tag])
    search('')
  }
  return (
    <div className="tag-picker">
      <label>
        Search tags
        <input
          value={query}
          maxLength={36}
          onChange={(e) => search(e.target.value)}
          placeholder="Try quiet, sunset or waterfront"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (exact) add(exact)
            }
          }}
        />
      </label>
      <div className="tags">
        {value.map((tag) => (
          <button
            type="button"
            key={tag}
            className="selected"
            onClick={() => change(value.filter((t) => t !== tag))}
          >
            {tag}
            <X />
          </button>
        ))}
        {value.length < 12 &&
          key &&
          candidates.slice(0, 6).map(([k, t]) => (
            <button type="button" key={k} onClick={() => add(t)}>
              {t}
            </button>
          ))}
        {value.length < 12 &&
          key &&
          !exact &&
          !value.some((t) => tagKey(t) === key) &&
          (/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _'’-]*$/u.test(query.trim()) ? (
            <button type="button" onClick={() => add(query.trim())}>
              Create “{query.trim()}”
            </button>
          ) : (
            <small>
              Start with a letter or number. Use spaces, hyphens, underscores or apostrophes.
            </small>
          ))}
      </div>
    </div>
  )
}
type Publication = {
  revision: string
  id: string | null
  submissionId: string | null
  kind: PublicDetails['kind'] | null
}
const precision = { pin: 'Exact pin', area: 'Approximate area', place: 'Named place' }

function Publisher({ owner, memory: m, tags, refresh, close }: Props & { close: () => void }) {
  const [post, update] = useState<PublicDetails>({
    title: '',
    place: '',
    kind: 'place',
    note: '',
    tags: [],
    lat: 0,
    lng: 0,
    wide: m.wide,
  })
  const path = 'memories/' + m.id + '/publish'
  const pendingKey = 'publishing:' + owner + ':' + m.id
  const [status, setStatus] = useState<Publication | null>(),
    [check, recheck] = useState({ removing: '' }),
    [unresolved, setUnresolved] = useState(''),
    [warning, warn] = useState(''),
    [locating, locate] = useState(false),
    [preview, show] = useState(false),
    [busy, lock] = useState(true),
    [error, fail] = useState(''),
    [copied, copy] = useState(false)
  const id = status?.id
  function clearPending(marker: string) {
    if (sessionStorage.getItem(pendingKey) === marker) sessionStorage.removeItem(pendingKey)
  }
  useEffect(() => {
    let live = true
    async function readStatus() {
      const pending = sessionStorage.getItem(pendingKey)
      const current = await api<Publication>(path, 'GET', owner)
      return { pending, current }
    }
    readStatus()
      .then(({ pending, current }) => {
        if (!live) return
        const [revision, submissionId] = pending?.split(':') ?? []
        if (pending || check.removing) refresh()
        if (pending && !current.id && current.revision === revision) {
          setUnresolved(pending)
          warn('Sharing status unknown. This memory may still become public. Check again shortly.')
          return
        }
        if (pending) clearPending(pending)
        if (check.removing && !current.id) return close()
        if (pending && !current.id) {
          warn('This memory was unpublished. Reopen Share to start a new version.')
          setStatus(null)
          return
        }
        setStatus(current)
        if (
          (pending && (current.revision !== revision || current.submissionId !== submissionId)) ||
          (check.removing && current.id !== check.removing)
        ) {
          const location = current.kind ? ` Location: ${precision[current.kind]}.` : ''
          warn(`A different version is public.${location} Review the link or unpublish it.`)
        } else if (check.removing) warn('This version is still public. Try unpublishing again.')
      })
      .catch(() => {
        if (live)
          warn('Sharing status unknown. This memory may be public. Check again when online.')
      })
      .finally(() => {
        if (live) lock(false)
      })
    return () => {
      live = false
    }
  }, [owner, path, pendingKey, check])
  const link = location.origin + location.pathname + '#/visit/' + id
  const ready = post.title.trim() && post.place.trim() && post.lat
  function pick(point: Point) {
    update({ ...post, ...(post.kind === 'area' ? rounded(point) : point) })
  }
  function checkStatus(removing = '') {
    setStatus(undefined)
    setUnresolved('')
    warn('')
    lock(true)
    recheck({ removing })
  }
  async function cancelPending() {
    lock(true)
    try {
      const [revision] = unresolved.split(':')
      await api(path + '?pending=' + encodeURIComponent(revision), 'DELETE', owner)
      clearPending(unresolved)
      close()
    } catch {
      // The publication might have won the race; show its actual state.
      checkStatus()
    }
  }
  async function submit() {
    if (!status || busy) return
    lock(true)
    fail('')
    try {
      if (id) {
        await api(path + '?version=' + id, 'DELETE', owner)
        refresh()
        close()
      } else {
        const submissionId = crypto.randomUUID()
        const { revision } = status
        const pending = revision + ':' + submissionId
        sessionStorage.setItem(pendingKey, pending)
        const result = await api<{ id: string }>(path, 'POST', owner, {
          ...post,
          revision,
          submissionId,
        })
        clearPending(pending)
        setStatus({ revision, submissionId, id: result.id, kind: post.kind })
        refresh()
      }
      lock(false)
    } catch {
      checkStatus(id || '')
    }
  }
  return (
    <Sheet
      title={
        !status
          ? 'Sharing status'
          : id
            ? 'Public memory'
            : preview
              ? 'Public preview'
              : 'Share a version'
      }
      locked={busy}
      close={close}
    >
      {warning && <p role="alert">{warning}</p>}
      {!status ? (
        busy ? (
          <p>Checking sharing status…</p>
        ) : (
          status === undefined && (
            <div className="choices">
              <button className="primary" onClick={() => checkStatus(check.removing)}>
                Check status
              </button>
              {unresolved && (
                <button className="danger" onClick={cancelPending}>
                  Cancel pending publication
                </button>
              )}
            </div>
          )
        )
      ) : id ? (
        <>
          {!warning && <p>This version is public. Your journal stays private.</p>}
          <a className="line" href={link}>
            View public memory
          </a>
          <div className="bottom-links">
            <button
              disabled={busy}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link)
                  copy(true)
                } catch {
                  fail('Copy the address from the public link above.')
                }
              }}
            >
              {copied ? 'Link copied' : 'Copy link'}
            </button>
            <button className="danger" disabled={busy} onClick={submit}>
              Unpublish
            </button>
          </div>
        </>
      ) : (
        <>
          <img className="share-photo" src={String(m.photo)} alt="Photo to be shared" />
          {preview ? (
            <>
              <h3>{post.title}</h3>
              <p className="prose">{post.note}</p>
              <div className="tags">
                {post.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <p>
                {post.place} · {precision[post.kind]}
              </p>
              <Suspense fallback={<p>Loading map…</p>}>
                <Picker point={post} />
              </Suspense>
              <p className="small">
                Anyone can see this photo and the details above. Check for faces and signs. Your
                private notes and photo metadata stay private.
              </p>
              <div className="choices">
                <button className="light" disabled={busy} onClick={() => show(false)}>
                  Edit
                </button>
                <button className="primary" disabled={busy} onClick={submit}>
                  {busy ? 'Publishing…' : 'Publish'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="small">
                Write a separate public version. Your original journal won’t change.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (ready) show(true)
                }}
              >
                <fieldset disabled={busy || locating}>
                  <label>
                    Public title
                    <input
                      required
                      value={post.title}
                      maxLength={80}
                      onChange={(e) => update({ ...post, title: e.target.value })}
                    />
                  </label>
                  <label>
                    Public note
                    <textarea
                      rows={2}
                      maxLength={1600}
                      value={post.note}
                      onChange={(e) => update({ ...post, note: e.target.value })}
                    />
                  </label>
                  <label>
                    Location precision
                    <select
                      value={post.kind}
                      onChange={(e) =>
                        update({
                          ...post,
                          kind: e.target.value as PublicDetails['kind'],
                          place: '',
                          lat: 0,
                          lng: 0,
                        })
                      }
                    >
                      <option value="place">Named place or neighborhood</option>
                      <option value="area">Approximate area</option>
                      <option value="pin">Exact custom pin</option>
                    </select>
                  </label>
                  {post.kind === 'place' ? (
                    <label>
                      Public place
                      <select
                        required
                        value={post.place}
                        onChange={(e) => {
                          const place = locations.find((p) => p.place === e.target.value)
                          if (place) update({ ...post, ...place })
                        }}
                      >
                        <option value="" disabled>
                          Choose a place
                        </option>
                        {locations.map((p) => (
                          <option key={p.place}>{p.place}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <label>
                        Public label
                        <input
                          value={post.place}
                          maxLength={100}
                          onChange={(e) => update({ ...post, place: e.target.value })}
                          required
                        />
                      </label>
                      <small>
                        Tap the NYC map to{' '}
                        {post.kind === 'area'
                          ? 'share a broad area'
                          : 'choose the exact point everyone will see'}
                        .
                      </small>
                      <Suspense fallback={<p>Loading map…</p>}>
                        <Picker
                          point={post.lat ? post : undefined}
                          onPick={locating ? undefined : pick}
                        />
                      </Suspense>
                      <button
                        type="button"
                        className="line"
                        onClick={() => {
                          if (!navigator.geolocation) {
                            fail('Choose a location on the map.')
                            return
                          }
                          locate(true)
                          navigator.geolocation.getCurrentPosition(
                            ({ coords }) => {
                              locate(false)
                              if (
                                coords.latitude < 40.45 ||
                                coords.latitude > 40.93 ||
                                coords.longitude < -74.29 ||
                                coords.longitude > -73.67
                              ) {
                                fail('Choose a location in New York City.')
                                return
                              }
                              fail('')
                              pick({ lat: coords.latitude, lng: coords.longitude })
                            },
                            () => {
                              locate(false)
                              fail('Location unavailable. Tap the map instead.')
                            },
                            { timeout: 10000 },
                          )
                        }}
                      >
                        {locating ? 'Locating…' : 'Use my current location'}
                      </button>
                      {post.lat !== 0 && (
                        <small>
                          {post.lat.toFixed(5)}, {post.lng.toFixed(5)}
                        </small>
                      )}
                    </>
                  )}
                  <Tags
                    labels={tags}
                    value={post.tags}
                    change={(tags) => update({ ...post, tags })}
                  />
                  <button className="primary" disabled={!ready}>
                    Preview
                  </button>
                </fieldset>
              </form>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
