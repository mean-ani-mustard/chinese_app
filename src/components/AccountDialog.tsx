import { useEffect, useRef, useState, type FormEvent } from 'react'
import Avatar from './Avatar.tsx'
import type { AccountState, AccountUser, CloudApi } from '../hooks/useAccount.ts'
import styles from './AccountDialog.module.css'

interface AccountDialogProps {
  open: boolean
  state: AccountState
  connect: () => Promise<CloudApi>
  onUserUpdated: (user: AccountUser) => void
  onClose: () => void
}

// Firebase reports problems as codes such as "auth/invalid-credential"; say what to do instead.
function friendlyError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return "That email and password don't match an account."
    case 'auth/email-already-in-use':
      return "There's already an account with this email. Sign in instead."
    case 'auth/invalid-email':
      return "That email address doesn't look right."
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''
    case 'auth/popup-blocked':
      return 'The browser blocked the Google sign-in window. Allow pop-ups for this site and try again.'
    case 'auth/network-request-failed':
      return "Can't reach the sign-in service. In development, start it with npm run emulators."
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.'
    default:
      return error instanceof Error ? error.message : 'Something went wrong. Try again.'
  }
}

// Runs an account action with a busy state and a readable error.
function useAction(connect: () => Promise<CloudApi>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: (cloud: CloudApi) => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action(await connect())
    } catch (caught) {
      setError(friendlyError(caught))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

export default function AccountDialog({ open, state, connect, onUserUpdated, onClose }: AccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="account-title"
      onClose={onClose}
      onClick={(event) => {
        // A click on the dimmed area outside the box closes it.
        if (event.target === dialogRef.current) onClose()
      }}
    >
      {open && (
        <div className={styles.content}>
          <button type="button" className={`btn btn-ghost btn-icon ${styles.close}`} aria-label="Close" onClick={onClose}>
            ×
          </button>
          {state.status === 'signed-in' ? (
            <Profile user={state.user} connect={connect} onUserUpdated={onUserUpdated} onSignedOut={onClose} />
          ) : (
            <SignIn connect={connect} onUserUpdated={onUserUpdated} onSignedIn={onClose} />
          )}
          <p className={styles.devNote}>
            Development: accounts and data live in the local Firebase emulator. Start it with{' '}
            <code>npm run emulators</code>; its dashboard is at 127.0.0.1:4000.
          </p>
        </div>
      )}
    </dialog>
  )
}

interface SignInProps {
  connect: () => Promise<CloudApi>
  onUserUpdated: (user: AccountUser) => void
  onSignedIn: () => void
}

function SignIn({ connect, onUserUpdated, onSignedIn }: SignInProps) {
  const [mode, setMode] = useState<'sign-in' | 'create'>('sign-in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [info, setInfo] = useState('')
  const { busy, error, setError, run } = useAction(connect)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInfo('')
    if (!email.trim() || !password) {
      setError('Enter your email and a password.')
      return
    }
    run(async (cloud) => {
      if (mode === 'create') onUserUpdated(await cloud.createAccount(name.trim(), email.trim(), password))
      else await cloud.signInWithEmail(email.trim(), password)
      onSignedIn()
    })
  }

  const sendReset = () => {
    setInfo('')
    if (!email.trim()) {
      setError('Enter your email first, then choose Forgot password.')
      return
    }
    run(async (cloud) => {
      await cloud.resetPassword(email.trim())
      setInfo(
        'If there is an account for this email, a reset link is on its way. In development, the link appears in the emulator’s terminal output.',
      )
    })
  }

  return (
    <>
      <h2 id="account-title" className={styles.title}>
        Sign in to 读书
      </h2>
      <p className={styles.text}>
        Your texts, words and progress sync across your devices. Anything saved on this device moves into your
        account.
      </p>
      <button
        type="button"
        className={`btn ${styles.wide}`}
        disabled={busy}
        onClick={() =>
          run(async (cloud) => {
            await cloud.signInWithGoogle()
            onSignedIn()
          })
        }
      >
        Continue with Google
      </button>
      <p className={styles.divider}>
        <span>or with email</span>
      </p>
      <div className="segmented" role="group" aria-label="Email account">
        <button type="button" aria-pressed={mode === 'sign-in'} onClick={() => setMode('sign-in')}>
          Sign in
        </button>
        <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          Create account
        </button>
      </div>
      <form className={styles.form} onSubmit={submit} noValidate>
        {mode === 'create' && (
          <label className={styles.field}>
            <span>Name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
          </label>
        )}
        <label className={styles.field}>
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="name@example.com"
          />
        </label>
        <label className={styles.field}>
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
          />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {info && (
          <p className={styles.info} role="status">
            {info}
          </p>
        )}
        <div className={styles.formActions}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'One moment…' : mode === 'create' ? 'Create account' : 'Sign in'}
          </button>
          {mode === 'sign-in' && (
            <button type="button" className={styles.link} onClick={sendReset}>
              Forgot password?
            </button>
          )}
        </div>
      </form>
    </>
  )
}

interface ProfileProps {
  user: AccountUser
  connect: () => Promise<CloudApi>
  onUserUpdated: (user: AccountUser) => void
  onSignedOut: () => void
}

function Profile({ user, connect, onUserUpdated, onSignedOut }: ProfileProps) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user.displayName ?? '')
  const { busy, error, run } = useAction(connect)
  const method = user.provider === 'google' ? 'Google' : user.provider === 'password' ? 'email and password' : 'another method'

  const saveName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    run(async (cloud) => {
      const updated = await cloud.updateDisplayName(name.trim())
      if (updated) onUserUpdated(updated)
      setEditing(false)
    })
  }

  return (
    <>
      <h2 id="account-title" className={styles.title}>
        Your account
      </h2>
      <div className={styles.profile}>
        <Avatar user={user} large />
        <div>
          <p className={styles.name}>{user.displayName || 'No name yet'}</p>
          {user.email && <p className={styles.meta}>{user.email}</p>}
          <p className={styles.meta}>Signed in with {method}</p>
        </div>
      </div>
      {editing ? (
        <form className={styles.inlineForm} onSubmit={saveName}>
          <input
            className={styles.inlineInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            aria-label="Name"
          />
          <button type="submit" className="btn btn-small btn-primary" disabled={busy}>
            Save
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" className="btn btn-small" onClick={() => setEditing(true)}>
          Edit name
        </button>
      )}
      <p className={styles.text}>
        Your texts, words, folders and tone results are saved to this account and sync to every device you sign in on.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() =>
          run(async (cloud) => {
            await cloud.signOutUser()
            onSignedOut()
          })
        }
      >
        Sign out
      </button>
    </>
  )
}
