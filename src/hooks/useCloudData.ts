import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CloudApi } from './useAccount.ts'
import type { CollectionName, ProfileField } from '../lib/firebase.ts'

type Update<T> = T | ((current: T) => T)
type ErrorHandler = (message: string) => void

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

// Like useStoredState, but backed by the signed-in account. The list updates live whenever any
// device changes it, and setting a new list saves only the items that changed.
// idOf, order and onError must be stable (defined outside the component or memoized).
export function useCloudCollection<T>(
  cloud: CloudApi | null,
  uid: string | null,
  name: CollectionName,
  idOf: (item: T) => string,
  order: (a: T, b: T) => number,
  onError: ErrorHandler,
) {
  const [state, setState] = useState<{ uid: string | null; items: T[]; loaded: boolean }>({
    uid: null,
    items: [],
    loaded: false,
  })
  // The newest list, so two updates in one click build on each other.
  const latest = useRef<T[]>([])

  useEffect(() => {
    if (!cloud || !uid) return
    latest.current = []
    return cloud.watchCollection<T>(
      uid,
      name,
      (items) => {
        const sorted = [...items].sort(order)
        latest.current = sorted
        setState({ uid, items: sorted, loaded: true })
      },
      (error) => onError(error.message),
    )
  }, [cloud, uid, name, order, onError])

  const setItems = useCallback(
    (update: Update<T[]>) => {
      if (!cloud || !uid) return
      const previous = latest.current
      const next = typeof update === 'function' ? (update as (current: T[]) => T[])(previous) : update
      latest.current = next
      setState((current) => ({ ...current, items: next }))
      cloud.writeChanges(uid, name, idOf, previous, next).catch((error: unknown) => onError(messageOf(error)))
    },
    [cloud, uid, name, idOf, onError],
  )

  const isCurrent = state.uid === uid
  return [isCurrent ? state.items : [], setItems, isCurrent && state.loaded] as const
}

const toRecord = <T>(items: readonly T[], idOf: (item: T) => string): Record<string, T> =>
  Object.fromEntries(items.map((item) => [idOf(item), item]))

// A collection used as a keyed record, like the practice log (a document per day) or the mix-ups
// (one per pair). Entries keep their identity through the conversion, so each update saves only
// the entries that changed: one small document per answer, however long the history grows.
export function useCloudRecord<T>(
  cloud: CloudApi | null,
  uid: string | null,
  name: CollectionName,
  idOf: (item: T) => string,
  order: (a: T, b: T) => number,
  onError: ErrorHandler,
) {
  const [items, setItems, loaded] = useCloudCollection(cloud, uid, name, idOf, order, onError)
  const record = useMemo(() => toRecord(items, idOf), [items, idOf])

  const setRecord = useCallback(
    (update: Update<Record<string, T>>) =>
      setItems((current) => {
        const next =
          typeof update === 'function' ? (update as (value: Record<string, T>) => Record<string, T>)(toRecord(current, idOf)) : update
        return Object.values(next)
      }),
    [setItems, idOf],
  )

  return [record, setRecord, loaded] as const
}

// One field of the account's profile document, such as the tone-pair results.
export function useCloudField<T>(
  cloud: CloudApi | null,
  uid: string | null,
  field: ProfileField,
  initialValue: T,
  onError: ErrorHandler,
) {
  const [state, setState] = useState<{ uid: string | null; value: T; loaded: boolean }>({
    uid: null,
    value: initialValue,
    loaded: false,
  })
  const latest = useRef(initialValue)

  useEffect(() => {
    if (!cloud || !uid) return
    latest.current = initialValue
    return cloud.watchProfileField<T>(
      uid,
      field,
      (value) => {
        latest.current = value ?? initialValue
        setState({ uid, value: value ?? initialValue, loaded: true })
      },
      (error) => onError(error.message),
    )
  }, [cloud, uid, field, initialValue, onError])

  const setValue = useCallback(
    (update: Update<T>) => {
      if (!cloud || !uid) return
      const next = typeof update === 'function' ? (update as (current: T) => T)(latest.current) : update
      latest.current = next
      setState((current) => ({ ...current, value: next }))
      cloud.saveProfileField(uid, field, next).catch((error: unknown) => onError(messageOf(error)))
    },
    [cloud, uid, field, onError],
  )

  const isCurrent = state.uid === uid
  return [isCurrent ? state.value : initialValue, setValue, isCurrent && state.loaded] as const
}
