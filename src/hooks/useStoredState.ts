import { useCallback, useEffect, useRef, useState } from 'react'
import { readValue, writeValue } from '../lib/storage.ts'

interface StoredState<T> {
  value: T
  loaded: boolean
  // False when reading failed: saving then could overwrite data we never saw.
  writable: boolean
}

// Like useState, but loaded from and saved to IndexedDB. `migrate` supplies a value when nothing
// is stored yet (used to carry over data from version 1).
export function useStoredState<T>(key: string, initialValue: T, migrate?: () => T | undefined) {
  const [state, setState] = useState<StoredState<T>>({ value: initialValue, loaded: false, writable: false })
  const fallback = useRef({ initialValue, migrate })

  useEffect(() => {
    let active = true
    readValue<T>(key).then(
      (stored) => {
        if (!active) return
        const { initialValue: initial, migrate: migrateLegacy } = fallback.current
        setState({ value: stored ?? migrateLegacy?.() ?? initial, loaded: true, writable: true })
      },
      () => {
        if (active) setState((current) => ({ ...current, loaded: true, writable: false }))
      },
    )
    return () => {
      active = false
    }
  }, [key])

  useEffect(() => {
    if (state.loaded && state.writable) writeValue(key, state.value).catch(() => {})
  }, [key, state])

  const setValue = useCallback((update: T | ((current: T) => T)) => {
    setState((current) => ({
      ...current,
      value: typeof update === 'function' ? (update as (current: T) => T)(current.value) : update,
    }))
  }, [])

  return [state.value, setValue, state.loaded] as const
}
