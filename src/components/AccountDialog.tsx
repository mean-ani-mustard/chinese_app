import { useEffect, useRef, useState, type FormEvent } from 'react'
import Avatar from './Avatar.tsx'
import type { AccountState, AccountUser, CloudApi } from '../hooks/useAccount.ts'
import { rich, useI18n } from '../i18n/context.ts'
import type { I18n } from '../i18n/i18n.ts'
import { usesEmulators } from '../lib/firebaseConfig.ts'
import styles from './AccountDialog.module.css'

interface AccountDialogProps {
  open: boolean
  state: AccountState
  connect: () => Promise<CloudApi>
  onUserUpdated: (user: AccountUser) => void
  onClose: () => void
}

// Firebase reports problems as codes such as "auth/invalid-credential"; say what to do instead.
function friendlyError(error: unknown, { t }: I18n): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return t('account.error.mismatch')
    case 'auth/email-already-in-use':
      return t('account.error.emailInUse')
    case 'auth/invalid-email':
      return t('account.error.invalidEmail')
    case 'auth/weak-password':
      return t('account.error.weakPassword')
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return ''
    case 'auth/popup-blocked':
      return t('account.error.popupBlocked')
    case 'auth/network-request-failed':
      return t(usesEmulators ? 'account.error.networkDev' : 'account.error.network')
    case 'auth/too-many-requests':
      return t('account.error.tooMany')
    default:
      return error instanceof Error ? error.message : t('account.error.generic')
  }
}

// Runs an account action with a busy state and a readable error.
function useAction(connect: () => Promise<CloudApi>) {
  const i18n = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: (cloud: CloudApi) => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action(await connect())
    } catch (caught) {
      setError(friendlyError(caught, i18n))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}

export default function AccountDialog({ open, state, connect, onUserUpdated, onClose }: AccountDialogProps) {
  const i18n = useI18n()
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
          <button
            type="button"
            className={`btn btn-ghost btn-icon ${styles.close}`}
            aria-label={i18n.t('common.close')}
            onClick={onClose}
          >
            ×
          </button>
          {state.status === 'signed-in' ? (
            <Profile user={state.user} connect={connect} onUserUpdated={onUserUpdated} onSignedOut={onClose} />
          ) : (
            <SignIn connect={connect} onUserUpdated={onUserUpdated} onSignedIn={onClose} />
          )}
          {usesEmulators && (
            <p className={styles.devNote}>{rich(i18n, 'account.devNote', { command: <code>npm run emulators</code> })}</p>
          )}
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
  const i18n = useI18n()
  const { t } = i18n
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
      setError(t('account.enterEmailPassword'))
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
      setError(t('account.enterEmailFirst'))
      return
    }
    run(async (cloud) => {
      await cloud.resetPassword(email.trim())
      setInfo(t(usesEmulators ? 'account.resetSentDev' : 'account.resetSent'))
    })
  }

  return (
    <>
      <h2 id="account-title" className={styles.title}>
        {rich(i18n, 'account.signInTitle', { app: <span lang="zh">读书</span> })}
      </h2>
      <p className={styles.text}>{t('account.signInText')}</p>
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
        {t('account.google')}
      </button>
      <p className={styles.divider}>
        <span>{t('account.orEmail')}</span>
      </p>
      <div className="segmented" role="group" aria-label={t('account.emailGroup')}>
        <button type="button" aria-pressed={mode === 'sign-in'} onClick={() => setMode('sign-in')}>
          {t('account.signIn')}
        </button>
        <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
          {t('account.create')}
        </button>
      </div>
      <form className={styles.form} onSubmit={submit} noValidate>
        {mode === 'create' && (
          <label className={styles.field}>
            <span>{t('account.name')}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
          </label>
        )}
        <label className={styles.field}>
          <span>{t('account.email')}</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="name@example.com"
          />
        </label>
        <label className={styles.field}>
          <span>{t('account.password')}</span>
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
            {busy ? t('account.oneMoment') : mode === 'create' ? t('account.create') : t('account.signIn')}
          </button>
          {mode === 'sign-in' && (
            <button type="button" className={styles.link} onClick={sendReset}>
              {t('account.forgot')}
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
  const { t } = useI18n()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user.displayName ?? '')
  const { busy, error, run } = useAction(connect)
  const method =
    user.provider === 'google'
      ? t('account.method.google')
      : user.provider === 'password'
        ? t('account.method.password')
        : t('account.method.other')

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
        {t('account.title')}
      </h2>
      <div className={styles.profile}>
        <Avatar user={user} large />
        <div>
          <p className={styles.name}>{user.displayName || t('account.noName')}</p>
          {user.email && <p className={styles.meta}>{user.email}</p>}
          <p className={styles.meta}>{t('account.signedInWith', { method })}</p>
        </div>
      </div>
      {editing ? (
        <form className={styles.inlineForm} onSubmit={saveName}>
          <input
            className={styles.inlineInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoFocus
            aria-label={t('account.name')}
          />
          <button type="submit" className="btn btn-small btn-primary" disabled={busy}>
            {t('common.save')}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditing(false)}>
            {t('common.cancel')}
          </button>
        </form>
      ) : (
        <button type="button" className="btn btn-small" onClick={() => setEditing(true)}>
          {t('account.editName')}
        </button>
      )}
      <p className={styles.text}>{t('account.syncText')}</p>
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
        {t('account.signOut')}
      </button>
    </>
  )
}
