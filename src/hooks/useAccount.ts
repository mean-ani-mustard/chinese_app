import { useCallback, useEffect, useState } from 'react'
import type * as Cloud from '../lib/firebase.ts'
import { accountsAvailable } from '../lib/firebaseConfig.ts'

export type CloudApi = typeof Cloud
export type AccountUser = Cloud.AccountUser

export type AccountState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: AccountUser }

// Remembers that this browser has a session, so Firebase only loads at startup when it's needed.
const SESSION_FLAG = 'dushu.signedIn'

function hadSession(): boolean {
  if (!accountsAvailable) return false
  try {
    return localStorage.getItem(SESSION_FLAG) === '1'
  } catch {
    return false
  }
}

function rememberSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(SESSION_FLAG, '1')
    else localStorage.removeItem(SESSION_FLAG)
  } catch {
    // Storage can be blocked (private browsing); Firebase then simply loads on each sign-in.
  }
}

let loadingCloud: Promise<CloudApi> | null = null
// A dynamic import: the bundler puts Firebase in a separate file that's fetched on first use.
const loadCloud = () => (loadingCloud ??= import('../lib/firebase.ts'))

export function useAccount() {
  const [cloud, setCloud] = useState<CloudApi | null>(null)
  const [state, setState] = useState<AccountState>(() =>
    hadSession() ? { status: 'loading' } : { status: 'signed-out' },
  )

  const connect = useCallback(async () => {
    const module = await loadCloud()
    setCloud(module)
    return module
  }, [])

  useEffect(() => {
    if (!hadSession()) return
    let active = true
    loadCloud().then(
      (module) => {
        if (active) setCloud(module)
      },
      () => {
        if (active) setState({ status: 'signed-out' })
      },
    )
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!cloud) return
    return cloud.watchUser((user) => {
      rememberSession(user !== null)
      setState(user ? { status: 'signed-in', user } : { status: 'signed-out' })
    })
  }, [cloud])

  // For changes Firebase doesn't announce, such as a new display name.
  const updateUser = useCallback((user: AccountUser) => setState({ status: 'signed-in', user }), [])

  return { state, cloud, connect, updateUser }
}
