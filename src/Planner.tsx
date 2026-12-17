import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  MessageCircle,
  Sunset,
  Trees,
  MessagesSquare,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { examples } from './places'
import type { Saved } from './useSaved'
import type { Answer } from '../server/conversation'
import './planner.css'

type Message = { message: string; storyId?: string; label?: string; planKey?: string }
type Exchange = { request: Message; answer?: Answer }
type Turn = { input: string; reply: string; at: string }
type Health = { ok: boolean; number: string | null; ai?: boolean }
type Props = {
  ref: Ref<{ focus: () => void }>
  saved: Saved
  children?: ReactNode
  requested?: { id: string; title: string }
  onHandled?: () => void
}

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok) throw Error()
  return response.json()
}

function RecentRequests({ latest }: { latest?: Answer }) {
  const [turns, setTurns] = useState<Turn[] | null>()
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: number
    async function poll() {
      try {
        const data = await read<{ turns: Turn[] }>('/api/turns', signal)
        // Never merge the local transcript into the server's fixed public labels.
        const rows = data.turns
          .slice(-5)
          .filter(
            ({ input, reply, at }) =>
              typeof input === 'string' &&
              typeof reply === 'string' &&
              Number.isFinite(Date.parse(at)) &&
              !/@|https?:|www\.|\d[\d ().+-]{6,}\d/i.test(input + reply),
          )
        if (!signal.aborted) setTurns(rows)
      } catch {
        if (!signal.aborted) setTurns(null)
      }
      if (!signal.aborted) timer = window.setTimeout(poll, 10000)
    }
    void poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [latest])

  return (
    <section className="planner-recent" aria-label="Privacy-safe summaries">
      <div>
        <ShieldCheck />
        Privacy-safe summaries
      </div>
      {turns?.length ? (
        <ol>
          {turns.map(({ input, reply, at }, i) => (
            <li key={at + i}>
              <time dateTime={at}>
                {new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              </time>
              <span>
                <b>{input}</b> · {reply}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <span>
          {turns === null
            ? 'Recent requests unavailable. Retrying shortly.'
            : turns
              ? 'No requests yet.'
              : 'Loading recent requests…'}
        </span>
      )}
    </section>
  )
}

function PlanPhoto({ photo }: { photo: string }) {
  const memory = examples.find((m) => m.photo === photo)
  if (!memory && !/^\/api\/stories\/[\w-]+\/photo$/.test(photo)) return null
  return <img src={photo} alt={memory?.title ?? 'Photo from the suggested memory'} />
}

export function Planner({ ref, saved, children, requested, onHandled }: Props) {
  const [health, setHealth] = useState<Health | null>()
  const number =
    health?.ok && health.number && /^\+[1-9]\d{6,14}$/.test(health.number) ? health.number : null
  const handled = useRef<Props['requested']>(undefined)
  const [draft, setDraft] = useState('')
  const [chat, setChat] = useState<Exchange[]>([])
  const [failed, setFailed] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const last = chat.at(-1)
  const outing = last?.answer?.outing
  const kept = outing && saved.hasOuting(outing)
  const planKey = chat.findLast((turn) => turn.answer?.planKey)?.answer?.planKey
  const busy = !!last && !last.answer && !failed

  function focus() {
    input.current?.focus({ preventScroll: true })
    input.current?.closest('.planner-chat')?.scrollIntoView({ block: 'center' })
    input.current?.form?.scrollIntoView({ block: 'nearest' })
  }
  useImperativeHandle(ref, () => ({ focus }), [])

  // Replies and save confirmations can push the field behind the mobile navigation.
  useLayoutEffect(() => {
    const field = input.current
    if (field === document.activeElement || saveButton.current === document.activeElement)
      field?.form?.scrollIntoView({ block: 'nearest' })
  }, [last, failed, number, kept, saveFailed])

  useEffect(() => {
    const controller = new AbortController()
    read<Health>('/api/health', controller.signal)
      .then(setHealth)
      .catch(() => {
        if (!controller.signal.aborted) setHealth(null)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!requested || handled.current === requested || busy) return
    handled.current = requested
    void send({
      message: 'Experience this',
      storyId: requested.id,
      label: 'Experience this: ' + requested.title,
    })
    onHandled?.()
    // Wait for the new conversation to take up space before centering the chat.
    requestAnimationFrame(focus)
  }, [requested, onHandled, busy])

  useEffect(() => {
    const box = log.current
    if (!box) return
    const reply = box.lastElementChild?.querySelector('.planner-answer')
    box.scrollTop = reply
      ? box.scrollTop + reply.getBoundingClientRect().top - box.getBoundingClientRect().top
      : box.scrollHeight
  }, [chat, failed])

  async function send(request: Message) {
    if (busy || !request.message) return
    if (!request.storyId) input.current?.focus({ preventScroll: true })
    setFailed(false)
    setSaveFailed(false)
    setChat((prev) => [...(failed ? prev.slice(0, -1) : prev), { request }])
    const { message, storyId, planKey } = request
    try {
      const response = await fetch('/api/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Yesternest': 'guest' },
        body: JSON.stringify({ message, storyId, planKey }),
        signal: AbortSignal.timeout(30000),
      })
      if (!response.ok) throw Error()
      const answer: Answer = await response.json()
      if (typeof answer.reply !== 'string' || !answer.reply.trim()) throw Error()
      setChat((prev) => [...prev.slice(0, -1), { request, answer }])
    } catch {
      setFailed(true)
    }
  }

  return (
    <section className="planner" aria-labelledby="planner-title">
      <div className="planner-spread">
        {children}
        <div className="planner-chat">
          <div className="eyebrow">
            <MessageCircle />
            New York by text
            {!last && (
              <button onClick={() => send({ message: 'START' })}>
                START <ArrowUpRight />
              </button>
            )}
          </div>
          <h2 id="planner-title">Where to next?</h2>
          {number && (
            <a
              className="planner-sms"
              href={`sms:${number}?${/iPhone|iPod|iPad/.test(navigator.userAgent) ? '&' : ''}body=START`}
            >
              <MessagesSquare /> <span>Text START to {number}</span> <ArrowUpRight />
            </a>
          )}
          {!last && <p>Pick an outing, then check for a group. You decide whether to join.</p>}
          <div role="log" aria-label="Your conversation" ref={log} tabIndex={last ? 0 : -1}>
            {chat.map(({ request, answer }, i) => (
              <div key={i}>
                <p className="planner-mine">
                  <span className="planner-author">You: </span>
                  {request.label ?? request.message}
                </p>
                {answer && (
                  <p className="planner-answer">
                    <span className="planner-author">Yesternest: </span>
                    {answer.photo && <PlanPhoto photo={answer.photo} />}
                    {answer.reply}
                  </p>
                )}
              </div>
            ))}
            {busy && <p>Waiting for a reply…</p>}
          </div>
          {failed && last && (
            <div role="alert">
              No reply came through. <button onClick={() => send(last.request)}>Retry</button>
            </div>
          )}
          {!last && (
            <div className="planner-prompts">
              <button onClick={() => send({ message: 'Sunset in Brooklyn' })}>
                <Sunset />
                Sunset in Brooklyn
                <ArrowUpRight />
              </button>
              <button onClick={() => send({ message: 'Somewhere quiet to read' })}>
                <Trees />
                Somewhere quiet to read
                <ArrowUpRight />
              </button>
            </div>
          )}
          {last?.answer?.planKey && last.answer.photo !== undefined && (
            <>
              <div className="outing-actions">
                {outing && (
                  <button
                    ref={saveButton}
                    aria-pressed={kept}
                    onClick={() => {
                      try {
                        saved.setOuting(outing, !kept)
                        setSaveFailed(false)
                      } catch {
                        setSaveFailed(true)
                      }
                    }}
                  >
                    <Bookmark fill={kept ? 'currentColor' : 'none'} />
                    {kept ? 'Unsave outing' : 'Save outing'}
                  </button>
                )}
                <button onClick={() => send({ message: 'GROUP', planKey })}>
                  <UsersRound /> Check for a group
                </button>
              </div>
              <div className="save-feedback" role="status">
                {kept && (
                  <>
                    Outing saved. <a href="#/saved/outings">View saved</a>
                  </>
                )}
              </div>
              {saveFailed && <p role="alert">Couldn’t update saved outings in this browser.</p>}
            </>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!draft.trim() || busy) return
              void send({ message: draft.trim(), planKey })
              setDraft('')
            }}
          >
            <input
              ref={input}
              maxLength={1000}
              aria-label="Message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={last ? 'Write a reply…' : 'Your message…'}
              autoComplete="off"
              enterKeyHint="send"
            />
            <button className="primary" type="submit" disabled={!draft.trim() || busy}>
              Send
              <ArrowUp />
            </button>
          </form>
          <p className="planner-note">
            {!number && (health === undefined ? 'Checking iMessage… ' : 'Browser only. ')}
            Groups here are separate from iMessage.
            {health?.ai && (
              <span>Nebius AI receives planning requests, not your private journal.</span>
            )}
          </p>
        </div>
      </div>
      <RecentRequests latest={last?.answer} />
    </section>
  )
}
