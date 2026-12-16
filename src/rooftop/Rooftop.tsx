import { Compass, UsersRound } from 'lucide-react'
import { Scene } from './Scene'
import './rooftop.css'

export function Rooftop({ explore, plan }: { explore: () => void; plan: () => void }) {
  return (
    <section className="rooftop" aria-label="Meet Twig">
      <div className="sky-intro">
        <h1>
          <span>Yesterday's memories.</span>{' '}
          <span>
            Tomorrow's{' '}
            <span className="inked">
              plans.
              <svg aria-hidden="true" viewBox="0 0 210 25" preserveAspectRatio="none">
                <path
                  d="M4 17 Q86 -1 203 9 M61 21 Q117 14 186 17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </span>
        </h1>
        <p>
          Discover real experiences from people around you, find someone to share them with, and
          make memories of your own.
        </p>
        <div className="hero-actions">
          <button className="primary" onClick={explore}>
            <Compass /> Explore nearby
          </button>
          <button onClick={plan}>
            <UsersRound /> Find a group
          </button>
        </div>
      </div>
      <div className="film">
        <Scene />
      </div>
    </section>
  )
}
