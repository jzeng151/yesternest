import { useLayoutEffect, useState } from 'react'
import { BookmarkMinus, Clock } from 'lucide-react'
import type { Saved } from './useSaved'
import './saved.css'

export function SavedHeader({ saved, showOutings }: { saved: Saved; showOutings: boolean }) {
  // A bookmark can be several screens down the feed. Open Saved at the tabs.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [showOutings])
  return (
    <div className="saved-header">
      <h1>Saved</h1>
      <p>Your bookmarks and outings are stored in this browser only.</p>
      <div className="saved-tabs" role="group" aria-label="Saved collections">
        <a href="#/saved" aria-current={!showOutings ? 'page' : undefined}>
          Memories ({saved.memoryCount})
        </a>
        <a href="#/saved/outings" aria-current={showOutings ? 'page' : undefined}>
          Outings ({saved.outings.length})
        </a>
      </div>
    </div>
  )
}

export function SavedOutings({ saved }: { saved: Saved }) {
  const [failed, fail] = useState('')
  if (!saved.outings.length)
    return (
      <div className="empty">
        <h2>No saved outings yet</h2>
        <p>Ask for a plan in Explore, then choose Save outing to keep the directions here.</p>
        <a className="primary" href="#/">
          Explore New York
        </a>
      </div>
    )
  return (
    <div className="grid outing-list">
      {saved.outings.map((outing) => (
        <article key={outing.key}>
          <small>
            Saved {new Date(outing.savedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </small>
          <h2>{outing.destination}</h2>
          <p className="outing-time">
            <Clock /> {outing.timing}
          </p>
          <p>{outing.directions}</p>
          <button
            aria-label={`Remove outing: ${outing.destination}, ${outing.timing}`}
            onClick={() => {
              try {
                saved.setOuting(outing, false)
                fail('')
              } catch {
                fail(outing.key)
              }
            }}
          >
            <BookmarkMinus /> Remove outing
          </button>
          {failed === outing.key && <p role="alert">Couldn’t remove this outing. Try again.</p>}
        </article>
      ))}
    </div>
  )
}
