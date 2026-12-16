import { useEffect, useRef, useState } from 'react'
import { Scene } from './Scene'
import { useRooftopMotion } from './Motion'
import './timeline.css'
import './ambient.css'

let introduced = false

export function Film() {
  const film = useRef<HTMLDivElement>(null)
  const motion = useRooftopMotion()
  const [intro, setIntro] = useState(() => !introduced && motion)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    // Returning to Explore remounts the scene. Only a new page gets another intro.
    introduced = true
    if (!motion) {
      setIntro(false)
      setRunning(false)
      return
    }
    const frame = film.current!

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

    // A sliver of the terrace can remain visible above the feed on phones.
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
    }
  }, [motion])

  const phase = intro ? 'rolling' : 'ambient'
  return (
    <div
      ref={film}
      className={motion ? `film ${phase}${running ? ' running' : ''}` : 'film'}
      onAnimationEnd={(event) => {
        if (event.animationName === 'twig-arrival') setIntro(false)
      }}
    >
      <Scene />
    </div>
  )
}
