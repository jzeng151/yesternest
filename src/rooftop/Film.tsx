import { useEffect, useRef, useState } from 'react'
import { Scene } from './Scene'
import './timeline.css'

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)')
let introduced = false

export function Film() {
  const film = useRef<HTMLDivElement>(null)
  const [animate, setAnimate] = useState(() => !introduced && !reduceMotion().matches)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    // Returning to Explore remounts the scene. Only a new page gets another intro.
    introduced = true
    if (!animate) return

    const frame = film.current!
    const media = reduceMotion()
    const stopIfReduced = () => {
      if (media.matches) setAnimate(false)
    }
    media.addEventListener('change', stopIfReduced)
    stopIfReduced()

    let ready = false
    let onScreen = false
    let disposed = false
    const update = () => setRunning(ready && onScreen && !document.hidden)
    const images = Array.from(frame.querySelectorAll('img'))
    Promise.allSettled(images.map((image) => image.decode())).then(() => {
      if (disposed) return
      ready = true
      update()
    })

    // A few pixels of the ledge can remain visible above the feed on phones.
    const threshold = 0.2
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.intersectionRatio >= threshold
        update()
      },
      { threshold },
    )
    observer.observe(frame.querySelector('.perch')!)
    document.addEventListener('visibilitychange', update)
    return () => {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
      media.removeEventListener('change', stopIfReduced)
    }
  }, [animate])

  const playback = running ? 'rolling running' : 'rolling'
  return (
    <div
      ref={film}
      className={animate ? `film ${playback}` : 'film'}
      onAnimationEnd={() => setAnimate(false)}
    >
      <Scene />
    </div>
  )
}
