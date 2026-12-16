import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const storageKey = 'rooftop-motion'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function readPreference() {
  try {
    return localStorage.getItem(storageKey) !== 'off'
  } catch {
    return true
  }
}

const Motion = createContext<{
  enabled: boolean
  reduced: boolean
  toggle: () => void
} | null>(null)

export function MotionProvider({ children }: { children: ReactNode }) {
  const [allowed, setAllowed] = useState(readPreference)
  const [reduced, setReduced] = useState(reducedMotion.matches)
  useEffect(() => {
    const syncSystem = () => setReduced(reducedMotion.matches)
    const syncPreference = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setAllowed(readPreference())
    }
    reducedMotion.addEventListener('change', syncSystem)
    syncSystem()
    addEventListener('storage', syncPreference)
    return () => {
      reducedMotion.removeEventListener('change', syncSystem)
      removeEventListener('storage', syncPreference)
    }
  }, [])

  function toggle() {
    setAllowed(!allowed)
    try {
      if (allowed) localStorage.setItem(storageKey, 'off')
      else localStorage.removeItem(storageKey)
    } catch {
      // The switch still works for this page when browser storage is blocked.
    }
  }

  return <Motion value={{ enabled: allowed && !reduced, reduced, toggle }}>{children}</Motion>
}

export function useRooftopMotion() {
  return useContext(Motion)!.enabled
}

export function MotionSwitch() {
  const { enabled, reduced, toggle } = useContext(Motion)!
  return (
    <button
      type="button"
      className="motion-switch"
      role="switch"
      aria-label="Rooftop motion"
      aria-checked={enabled}
      title={reduced ? 'Motion is off in your device settings' : 'Rooftop motion'}
      disabled={reduced}
      onClick={toggle}
    >
      Motion
      <span aria-hidden="true" />
    </button>
  )
}
