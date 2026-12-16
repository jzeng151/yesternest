import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { Scene } from './Scene'
import './film.css'
import './timeline.css'

type Playback = 'playing' | 'paused' | 'ended'
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)')
let introduced = false

export function Film() {
  const [mode, setMode] = useState<Playback>(() =>
    introduced || reduceMotion().matches ? 'ended' : 'playing',
  )
  const [expanded, setExpanded] = useState(false)
  const [ready, setReady] = useState(false)
  const [visible, setVisible] = useState(false)
  const [sound, setSound] = useState(false)
  const [soundError, setSoundError] = useState(false)
  const film = useRef<HTMLDivElement>(null)
  const cinema = useRef<HTMLDialogElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const playhead = useRef<number | null>(null)
  const running = mode === 'playing' && ready && visible

  useEffect(() => {
    const media = reduceMotion()
    const stop = () => {
      if (media.matches) setMode('ended')
    }
    media.addEventListener('change', stop)
    const images = Array.from(film.current!.querySelectorAll('img'))
    let live = true
    Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (live) setReady(true)
    })
    return () => {
      live = false
      media.removeEventListener('change', stop)
    }
  }, [])

  // Native dialog isolation keeps the page behind the movie out of the tab order.
  // Restore every layer at the same time when changing between the two frames.
  useLayoutEffect(() => {
    const dialog = cinema.current
    const frame = film.current!
    dialog?.showModal()
    if (playhead.current !== null) {
      for (const track of frame.getAnimations({ subtree: true })) {
        if (track instanceof CSSAnimation) track.currentTime = playhead.current
      }
      playhead.current = null
      expand.current?.focus({ preventScroll: true })
    }
    return () => dialog?.close()
  }, [expanded])

  useEffect(() => {
    const perch = film.current!.querySelector('.perch')!
    let onScreen = expanded
    const update = () =>
      setVisible(
        onScreen && !document.hidden && !document.querySelector('dialog[open]:not(.cinema)'),
      )
    // A few pixels of the ledge can remain visible above the feed on phones.
    const threshold = 0.2
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.intersectionRatio >= threshold
        update()
      },
      { threshold },
    )
    observer.observe(perch)
    // Sheets unmount before a closing `toggle` can reach the document.
    const sheets = new MutationObserver(update)
    sheets.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] })
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      sheets.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [expanded])

  function elapsed() {
    return Number(film.current?.querySelector('.progress')?.getAnimations()[0]?.currentTime ?? 0)
  }

  useLayoutEffect(() => {
    if (!running) return
    introduced = true
    if (!sound) return
    const score = audio.current!
    let active = true
    if (score.error) score.load()
    score.currentTime = elapsed() / 1000
    score.play().catch(() => {
      if (!active) return
      setSound(false)
      setSoundError(true)
    })
    return () => {
      active = false
      score.pause()
    }
  }, [running, sound])

  function toggleCinema() {
    playhead.current = elapsed()
    if (!expanded && mode === 'ended' && !reduceMotion().matches) setMode('playing')
    setExpanded(!expanded)
  }

  const PlayIcon = mode === 'playing' ? Pause : mode === 'paused' ? Play : RotateCcw
  const verb = mode === 'playing' ? 'Pause' : mode === 'paused' ? 'Resume' : 'Replay'
  const frame = (
    <div
      className={`film${mode !== 'ended' ? ' rolling' : ''}${running ? ' running' : ''}`}
      ref={film}
    >
      <Scene />
      {expanded && (
        <div className="movie-name" aria-hidden="true">
          <img src="/twig/wordmark.svg" alt="" />
          <span>Yesterday's memories.</span>
          <span>
            Tomorrow's <b>plans.</b>
          </span>
        </div>
      )}
      <div className="film-tools" role="group" aria-label="Rooftop animation">
        <button
          aria-label={`${verb} animation`}
          title={`${verb} animation`}
          onClick={() => setMode(mode === 'playing' ? 'paused' : 'playing')}
        >
          <svg
            className="progress"
            aria-hidden="true"
            viewBox="0 0 46 46"
            onAnimationEnd={() => setMode('ended')}
          >
            <circle cx="23" cy="23" r="21.5" pathLength="1" />
          </svg>
          <PlayIcon fill={mode === 'ended' ? 'none' : 'currentColor'} />
        </button>
        <button
          aria-label={sound ? 'Mute animation' : 'Turn on sound'}
          title={sound ? 'Mute animation' : 'Turn on sound'}
          onClick={() => {
            setSoundError(false)
            if (!sound && mode === 'ended' && !reduceMotion().matches) setMode('playing')
            setSound(!sound)
          }}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </button>
        <button
          ref={expand}
          aria-label={expanded ? 'Exit cinema' : 'Expand animation'}
          title={expanded ? 'Exit cinema' : 'Expand animation'}
          onClick={toggleCinema}
        >
          {expanded ? <Minimize /> : <Maximize />}
        </button>
        {soundError && <span role="status">Sound unavailable</span>}
      </div>
    </div>
  )
  return (
    <>
      <audio ref={audio} src="/twig/rooftop.mp3" preload="none" />
      {expanded ? (
        <dialog
          ref={cinema}
          className="cinema"
          aria-label="Two twigs in New York"
          onCancel={(event) => {
            event.preventDefault()
            toggleCinema()
          }}
        >
          {frame}
        </dialog>
      ) : (
        frame
      )}
    </>
  )
}
