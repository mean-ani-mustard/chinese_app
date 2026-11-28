import type { CharacterData } from '../characters.ts'
import { describeEntry, partsToText, scriptOf, type Script } from '../definitions.ts'
import { entryForReading, isCrossReferenceOnly, isProperNoun, type DictEntry, type Dictionary } from '../dictionary.ts'
import { toToneMarks } from '../pinyin.ts'
import type { SavedWord } from '../../types.ts'
import type { Random } from './random.ts'
import type { ComparisonRow, Prompt } from './types.ts'

export interface PoolWord {
  word: string
  entry: DictEntry
  sentence?: string
  // Known for saved words (the reading met in the text); unknown for common words.
  reading?: string
}

export interface PracticeContext {
  dictionary: Dictionary
  characters: CharacterData | null
  random: Random
  pool: PoolWord[]
}

export const COMMON_BANDS = [
  { label: 'Common words: top 2,000', from: 0, to: 2000 },
  { label: 'Common words: 2,000–6,000', from: 2000, to: 6000 },
  { label: 'Less common: 6,000–15,000', from: 6000, to: 15000 },
]

const HAN_ONLY = /^\p{Script=Han}+$/u
const INDEXED_WORDS = 40000

export function isLearnable(word: string, entry: DictEntry): boolean {
  return (
    HAN_ONLY.test(word) &&
    !isProperNoun(entry) &&
    !isCrossReferenceOnly(entry) &&
    !entry.definitions.every((definition) => definition.startsWith('surname '))
  )
}

// What you type on a pinyin keyboard: "quan2 li4" → "quanli".
export function keyboardKeys(pinyin: string): string {
  return pinyin.toLowerCase().replace(/u:/g, 'v').replace(/[1-5\s]/g, '')
}

interface WordIndexes {
  practiceWords: string[]
  containing: Map<string, string[]>
  sameStart: Map<string, string[]>
  sameEnd: Map<string, string[]>
  sameKeys: Map<string, string[]>
}

const indexCache = new WeakMap<Dictionary, WordIndexes>()

// Built once, from the most common words, so every list below is already ordered by frequency.
export function wordIndexes(dictionary: Dictionary): WordIndexes {
  const cached = indexCache.get(dictionary)
  if (cached) return cached

  const indexes: WordIndexes = {
    practiceWords: [],
    containing: new Map(),
    sameStart: new Map(),
    sameEnd: new Map(),
    sameKeys: new Map(),
  }
  const add = (map: Map<string, string[]>, key: string, word: string) => {
    const list = map.get(key)
    if (list) list.push(word)
    else map.set(key, [word])
  }

  for (const word of dictionary.rankedWords()) {
    if (indexes.practiceWords.length >= INDEXED_WORDS) break
    const entry = dictionary.lookup(word)[0]
    // Index each word once, in simplified form; traditional targets are converted for display.
    if (!entry || word !== entry.simplified || !isLearnable(word, entry)) continue
    const characters = Array.from(word)
    if (characters.length > 4) continue
    indexes.practiceWords.push(word)
    add(indexes.sameKeys, keyboardKeys(entry.pinyin), word)
    if (characters.length < 2) continue
    for (const character of new Set(characters)) add(indexes.containing, character, word)
    add(indexes.sameStart, `${characters.length}${characters[0]}`, word)
    add(indexes.sameEnd, `${characters.length}${characters[characters.length - 1]}`, word)
  }

  indexCache.set(dictionary, indexes)
  return indexes
}

export function savedWordPool(savedWords: SavedWord[], dictionary: Dictionary): PoolWord[] {
  return savedWords.flatMap((saved) => {
    const entry = entryForReading(dictionary.lookup(saved.word), saved.pinyin)
    if (!entry || !HAN_ONLY.test(saved.word)) return []
    return [{ word: saved.word, entry, sentence: saved.sentence, reading: entry.pinyin }]
  })
}

export function commonWordPool(dictionary: Dictionary, band: number): PoolWord[] {
  const { from, to } = COMMON_BANDS[band]
  return wordIndexes(dictionary)
    .practiceWords.slice(from, to)
    .map((word) => ({ word, entry: dictionary.lookup(word)[0] }))
}

export function shortMeaning(word: string, entry: DictEntry, maxLength = 80): string {
  const senses = describeEntry(entry, scriptOf(word, entry))
    .senses.map((sense) => partsToText(sense.parts))
    .filter((text) => text.length > 0)
  const text = senses.slice(0, 2).join('; ')
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text
}

export function targetScript(target: PoolWord): Script {
  return scriptOf(target.word, target.entry)
}

// Candidates are indexed in simplified form; show them in the same script as the target.
export function inScript(word: string, script: Script, dictionary: Dictionary): string {
  if (script === 'simplified') return word
  return dictionary.lookup(word)[0]?.traditional ?? word
}

// A real alternative, not the same word in disguise: other script, variant, or "see …" pointer.
export function isDistinct(target: PoolWord, candidate: string, dictionary: Dictionary): boolean {
  const entry = dictionary.lookup(candidate)[0]
  if (!entry || entry.simplified === target.entry.simplified) return false
  const mentions = (source: DictEntry, other: DictEntry) =>
    source.definitions.some((definition) => definition.includes(other.simplified) || definition.includes(other.traditional))
  if (mentions(entry, target.entry) || mentions(target.entry, entry)) return false
  return shortMeaning(candidate, entry) !== shortMeaning(target.word, target.entry)
}

// jieba's counts for a few rare characters are unreliable (殑 outranks 晴), so a single character
// must also be in the character list, about 9,500 everyday characters, once that has loaded.
export function isKnownWord(word: string, ctx: PracticeContext): boolean {
  return Array.from(word).length > 1 || !ctx.characters || ctx.characters.get(word) !== undefined
}

export function comparisonRow(
  word: string,
  isAnswer: boolean,
  dictionary: Dictionary,
  entry: DictEntry | undefined = dictionary.lookup(word)[0],
): ComparisonRow {
  return {
    text: word,
    pinyin: entry ? toToneMarks(entry.pinyin) : '',
    meaning: entry ? shortMeaning(word, entry) : '',
    isAnswer,
  }
}

export function sentencePrompt(target: PoolWord): Prompt['sentence'] {
  const index = target.sentence?.indexOf(target.word) ?? -1
  if (!target.sentence || index === -1) return undefined
  return { before: target.sentence.slice(0, index), after: target.sentence.slice(index + target.word.length) }
}
