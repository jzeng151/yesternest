import { useEffect, useRef, useState } from 'react'
import { api, library, signedOut, sessionOwner, transfer } from './api'
import type { Memory } from './journal'

type Action = 'login' | 'register' | 'logout'
export type SessionProps = {
  owner: string | null
  onChange: (action: Action, fields?: FormData) => Promise<void>
}

export function useAccount() {
  const [cloud, setCloud] = useState(signedOut)
  const [ready, setReady] = useState(false)
  const [accountError, fail] = useState('')
  const sessionVersion = useRef(0)
  const [moving, setMoving] = useState(false)
  const viewVersion = useRef(0)

  function leaveView() {
    viewVersion.current++
    setMoving(false)
  }

  // Check the hash immediately, and the version even if the user came back.
  function guardView() {
    const version = viewVersion.current
    const hash = location.hash
    return () => version === viewVersion.current && location.hash === hash
  }

  // A new session invalidates older reads, but must not remount the local editor.
  async function refresh(username?: string | null, uncertainLogout?: string) {
    const version = ++sessionVersion.current
    leaveView()
    setCloud(signedOut)
    setReady(false)
    fail('')
    try {
      if (username === undefined) username = await sessionOwner()
      if (version !== sessionVersion.current || !username) return
      setCloud({ username, memories: [] })
      if (username === uncertainLogout)
        fail('You’re still signed in. Please try signing out again.')
      const next = await library(username)
      if (version === sessionVersion.current) setCloud(next)
    } catch {
      if (version !== sessionVersion.current) return
      if (username)
        fail(`Signed in as ${username}, but your account memories couldn’t load. Try reloading.`)
      else if (uncertainLogout) fail('Couldn’t confirm sign-out. Reconnect and check your account.')
      else fail('Account unavailable. Browser memories still work.')
    } finally {
      if (version === sessionVersion.current) setReady(true)
    }
  }

  useEffect(() => {
    function accountChanged(event: StorageEvent) {
      if (event.key === 'session-change') void refresh()
    }
    addEventListener('storage', accountChanged)
    addEventListener('hashchange', leaveView)
    void refresh()
    return () => {
      sessionVersion.current++
      viewVersion.current++
      removeEventListener('storage', accountChanged)
      removeEventListener('hashchange', leaveView)
    }
  }, [])

  async function session(action: Action, fields?: FormData) {
    const version = sessionVersion.current
    let username: string | null | undefined
    let uncertainLogout: string | undefined
    if (action === 'logout' && cloud.username) {
      try {
        await api('logout', 'POST', cloud.username)
        username = null
      } catch {
        // The server may have revoked the session even if the response was lost.
        uncertainLogout = cloud.username
      }
    } else if (fields) {
      const result = await api<{ username: string }>(
        action,
        'POST',
        'guest',
        Object.fromEntries(fields),
      )
      username = result.username
    }
    void refresh(version === sessionVersion.current ? username : undefined, uncertainLogout)
    localStorage.setItem('session-change', crypto.randomUUID())
  }

  async function move(m: Memory, complete: () => void) {
    if (!cloud.username || moving) return
    const current = guardView()
    setMoving(true)
    try {
      const confirmed = await transfer(cloud.username, m, current)
      if (!confirmed || !current()) return
      setCloud(confirmed)
      fail('')
      complete()
    } catch (error) {
      if (current()) throw error
    } finally {
      if (current()) setMoving(false)
    }
  }

  return { cloud, setCloud, ready, accountError, session, guardView, move, moving }
}
