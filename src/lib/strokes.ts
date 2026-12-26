// How each character is written: one outline per stroke, in writing order. Loaded only for the
// characters someone looks at.
import { strokeFileOf } from './strokeFiles.ts'

export interface CharacterStrokes {
  // SVG paths on a 1024 × 1024 grid whose y axis points up, with the baseline at 124.
  strokes: string[]
  // The line down the middle of each stroke, in the direction it's drawn.
  medians: number[][][]
  // Which strokes belong to the radical, where that's known.
  radStrokes?: number[]
}

type StrokeFile = Record<string, CharacterStrokes | undefined>

const files = new Map<string, Promise<StrokeFile>>()

async function fetchFile(file: string): Promise<StrokeFile> {
  const response = await fetch(`${import.meta.env.BASE_URL}strokes/${file}`)
  // Rare characters have no file. The dev server answers with the app's page instead of a 404.
  if (response.status === 404 || response.headers.get('content-type')?.includes('html')) return {}
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as StrokeFile
}

// Null when there's no stroke data for the character; rejects when it couldn't be loaded.
export async function loadStrokes(character: string): Promise<CharacterStrokes | null> {
  const file = strokeFileOf(character)
  let pending = files.get(file)
  if (!pending) {
    pending = fetchFile(file)
    files.set(file, pending)
    pending.catch(() => files.delete(file))
  }
  return (await pending)[character] ?? null
}

const HAN = /\p{Script=Han}/u
export const isHan = (character: string): boolean => HAN.test(character)

// The Chinese characters in a text, each once, in order.
export const hanCharacters = (text: string): string[] => [...new Set(Array.from(text).filter(isHan))]
