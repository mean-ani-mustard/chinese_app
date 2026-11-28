import { readFileSync } from 'node:fs'
import { buildCharacterData } from '../src/lib/characters.ts'
import { buildDictionary } from '../src/lib/dictionary.ts'

const load = (file: string) => JSON.parse(readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8'))

// The real data files, so tests catch problems in the data as well as the code.
export const dictionary = buildDictionary(load('cedict.json'), load('word-frequency.json'))
export const characters = buildCharacterData(load('characters.json'))

// Same numbers every run, so a failing drill test can be reproduced.
export function seededRandom(seed = 42): () => number {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648
  }
}
