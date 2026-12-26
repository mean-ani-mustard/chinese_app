import { useEffect, useState } from 'react'
import { loadStrokes, type CharacterStrokes } from '../lib/strokes.ts'

export type StrokesState =
  | { status: 'loading' }
  | { status: 'ready'; strokes: CharacterStrokes }
  | { status: 'missing' }
  | { status: 'failed' }

const LOADING: StrokesState = { status: 'loading' }

export function useStrokes(character: string): StrokesState {
  const [loaded, setLoaded] = useState<{ character: string; state: StrokesState } | null>(null)

  useEffect(() => {
    let active = true
    const finish = (state: StrokesState) => {
      if (active) setLoaded({ character, state })
    }
    loadStrokes(character).then(
      (strokes) => finish(strokes ? { status: 'ready', strokes } : { status: 'missing' }),
      () => finish({ status: 'failed' }),
    )
    return () => {
      active = false
    }
  }, [character])

  // Another character's strokes never show while the new ones load.
  return loaded?.character === character ? loaded.state : LOADING
}
