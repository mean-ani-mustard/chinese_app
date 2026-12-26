import type { Language } from './i18n/i18n.ts'
import type { ReviewState } from './lib/review.ts'

export type View = 'texts' | 'words' | 'practice'

export type PinyinMode = 'off' | 'saved' | 'all'

export interface LibraryText {
  id: string
  title: string
  content: string
  createdAt: number
  openedAt: number
}

export interface Folder {
  id: string
  name: string
  // Keeps folders in creation order once they come back from the cloud, which has no array order.
  createdAt?: number
}

export interface SavedWord {
  word: string
  sentence: string
  savedAt: number
  folderIds: string[]
  textId?: string
  // The reading chosen for words with several, as in CC-CEDICT: "lei4" for 累 in 我累了.
  pinyin?: string
  // Spaced-repetition state; missing until the word's first review.
  review?: ReviewState
}

export interface Settings {
  pinyinMode: PinyinMode
  openTextId: string | null
  lastFolderIds: string[]
  // Interface language; missing until first chosen, when the browser's languages decide.
  language?: Language
}

export interface Tally {
  right: number
  wrong: number
}

// Results per two-syllable tone pattern, keyed like "2-3".
export type ToneStats = Record<string, Tally>

// One day of practice, for the Progress page: answers per drill type and per tone pair.
export interface DayLog {
  // The local date, like "2026-11-28": the day's key in PracticeLog and its document id in an account.
  date: string
  kinds: Record<string, Tally>
  tonePairs: Record<string, Tally>
  reviews: number
  newWords: number
}

// Keyed by local date, like "2026-11-28".
export type PracticeLog = Record<string, DayLog>

// Two words you've taken for each other. The pair has no direction: 权利 for 权力 and 权力 for
// 权利 are the same mix-up. A streak of correct answers in the mix-up drill retires it. Keyed by
// mixUpKey(words), which is also its document id in an account.
export interface MixUp {
  words: [string, string]
  kind: string
  misses: number
  streak: number
  lastMissed: number
}

export type MixUps = Record<string, MixUp>
