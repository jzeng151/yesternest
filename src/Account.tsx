import { useState } from 'react'
import { CloudUpload, UserRound } from 'lucide-react'
import type { SessionProps } from './useAccount'
import { Sheet, message } from './ui'
import './account.css'

export function AccountButton({ owner, onChange }: SessionProps) {
  const [show, open] = useState(false)
  return (
    <>
      <button
        aria-label={owner ? 'Account' : 'Sign in'}
        className="account"
        onClick={() => open(true)}
      >
        <UserRound />
        <span>{owner ? 'Account' : 'Sign in'}</span>
      </button>
      {show && <Account owner={owner} onChange={onChange} close={() => open(false)} />}
    </>
  )
}
export function Account({ owner, onChange, close }: SessionProps & { close: () => void }) {
  const [signup, create] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState('')
  async function submit(fields?: FormData) {
    if (busy) return
    lock(true)
    fail('')
    try {
      await onChange(owner ? 'logout' : signup ? 'register' : 'login', fields)
      close()
    } catch (e) {
      fail(message(e))
      lock(false)
    }
  }
  return (
    <Sheet
      title={owner ? 'Your account' : signup ? 'Create account' : 'Sign in'}
      locked={busy}
      close={close}
    >
      {owner ? (
        <>
          <p>
            Signed in as <b>{owner}</b>. Memories marked “This browser” are separate from your
            account.
          </p>
          <button disabled={busy} className="primary" onClick={() => void submit()}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <p>Keep memories across devices. You choose which photos to move from this browser.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submit(new FormData(e.currentTarget))
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Username
                <input
                  autoComplete="username"
                  required
                  name="username"
                  minLength={3}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_\-]+"
                  title="3–32 letters, numbers, underscores or hyphens"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  required
                  minLength={12}
                  maxLength={128}
                  name="password"
                  placeholder="At least 12 characters"
                />
              </label>
              {signup && (
                <small>Keep your password safe. Password recovery isn’t available yet.</small>
              )}
              <button className="primary" type="submit">
                {busy ? 'Please wait…' : signup ? 'Register' : 'Sign in'}
              </button>
              <button
                className="line"
                type="button"
                onClick={() => {
                  create(!signup)
                  fail('')
                }}
              >
                {signup ? 'I already have an account' : 'Create account'}
              </button>
            </fieldset>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}

export function SaveToAccount({
  owner,
  onChange,
  busy,
  move,
}: { busy: boolean; move: () => Promise<void> } & SessionProps) {
  const [show, open] = useState(false),
    [error, fail] = useState('')
  async function save() {
    if (!owner) {
      open(true)
      return
    }
    fail('')
    try {
      await move()
    } catch (e) {
      fail(message(e))
    }
  }
  return (
    <>
      <button
        className="light"
        aria-label="Save to account"
        disabled={busy}
        onClick={() => void save()}
      >
        <CloudUpload />
        {busy ? 'Saving…' : owner ? 'Save to @' + owner : 'Save to account'}
      </button>
      {show && <Account owner={owner} onChange={onChange} close={() => open(false)} />}
      {error && (
        <p role="alert" className="notice">
          {error} This transfer didn’t remove your browser copy.
        </p>
      )}
    </>
  )
}
