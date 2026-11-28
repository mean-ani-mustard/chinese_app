import { fetchJson } from './fetchJson.ts'

export interface DictEntry {
  simplified: string
  traditional: string
  pinyin: string
  definitions: string[]
}

export interface Dictionary {
  version: string
  maxWordLength: number
  totalFrequency: number
  lookup: (word: string) => readonly DictEntry[]
  frequency: (word: string) => number
  rankedWords: () => readonly string[]
}

type RawEntry = [simplified: string, traditional: string, pinyin: string, definitions: string]

export interface RawDictionary {
  version: string
  entries: RawEntry[]
}

export interface RawFrequencies {
  total: number
  words: Record<string, number>
}

const NO_ENTRIES: readonly DictEntry[] = []

export const isProperNoun = (entry: DictEntry) => /^[A-Z]/.test(entry.pinyin)

// Entries that only point elsewhere: "variant of …", "see …", "used in …".
export const isCrossReferenceOnly = (entry: DictEntry) =>
  entry.definitions.every((definition) =>
    /^((old |archaic |Japanese |unofficial )?variant of |see |used in )/.test(definition),
  )

// Proper nouns and cross-reference-only entries go last.
function rank(entry: DictEntry): number {
  return (isProperNoun(entry) ? 2 : 0) + (isCrossReferenceOnly(entry) ? 1 : 0)
}

// Among the rest, the everyday reading first. For a single character the neutral-tone reading is
// usually the grammar particle (了 le, 的 de, 着 zhe); otherwise the reading with more senses tends
// to be the common one (说 shuō before shuì, 尺 chǐ before chě).
function compareEntries(a: DictEntry, b: DictEntry): number {
  const byRank = rank(a) - rank(b)
  if (byRank !== 0) return byRank
  if (a.simplified.length === 1) {
    const neutral = (entry: DictEntry) => (/5$/.test(entry.pinyin) ? 0 : 1)
    if (neutral(a) !== neutral(b)) return neutral(a) - neutral(b)
  }
  return b.definitions.length - a.definitions.length
}

export function buildDictionary(raw: RawDictionary, frequencies: RawFrequencies): Dictionary {
  const index = new Map<string, DictEntry[]>()
  let maxWordLength = 1
  const addForm = (form: string, entry: DictEntry) => {
    const list = index.get(form)
    if (list) list.push(entry)
    else index.set(form, [entry])
    // UTF-16 length is an upper bound on character count, which is all segmentation needs.
    if (form.length > maxWordLength) maxWordLength = form.length
  }

  for (const [simplified, traditional, pinyin, definitions] of raw.entries) {
    const entry: DictEntry = {
      simplified,
      traditional: traditional || simplified,
      pinyin,
      definitions: definitions.split('/'),
    }
    addForm(simplified, entry)
    if (traditional && traditional !== simplified) addForm(traditional, entry)
  }
  for (const list of index.values()) {
    if (list.length > 1) list.sort(compareEntries)
  }

  const counts = new Map(Object.entries(frequencies.words))
  const lookup = (word: string) => index.get(word) ?? NO_ENTRIES
  let ranked: string[] | null = null

  return {
    version: raw.version,
    maxWordLength,
    totalFrequency: frequencies.total,
    lookup,
    // The word list is mostly simplified, so a traditional form borrows its simplified counterpart's count.
    frequency: (word) =>
      counts.get(word) ?? Math.max(0, ...lookup(word).map((entry) => counts.get(entry.simplified) ?? 0)),
    rankedWords: () => (ranked ??= [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))),
  }
}

let pending: Promise<Dictionary> | null = null

export function loadDictionary(): Promise<Dictionary> {
  pending ??= Promise.all([fetchJson<RawDictionary>('cedict.json'), fetchJson<RawFrequencies>('word-frequency.json')])
    .then(([raw, frequencies]) => buildDictionary(raw, frequencies))
    .catch((error: unknown) => {
      pending = null
      throw error
    })
  return pending
}

// One entry per everyday reading: 累 → lèi, lěi, léi. Proper nouns count only when there's nothing else.
export function distinctReadings(entries: readonly DictEntry[]): DictEntry[] {
  const everyday = entries.filter((entry) => !isProperNoun(entry))
  const seen = new Set<string>()
  return (everyday.length > 0 ? everyday : entries).filter((entry) => {
    const key = entry.pinyin.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// The entry for a chosen reading, falling back to the usual first entry.
export function entryForReading(entries: readonly DictEntry[], pinyin: string | undefined): DictEntry | undefined {
  return (pinyin ? entries.find((entry) => entry.pinyin === pinyin) : undefined) ?? entries[0]
}

export function otherForm(entry: DictEntry, word: string): string | null {
  if (entry.simplified === entry.traditional) return null
  return word === entry.simplified ? entry.traditional : entry.simplified
}

// The simplified/traditional counterpart of a word, but only when every reading agrees on it
// (学习 → 學習), not when the mapping is ambiguous (干 → 乾 or 幹).
export function sharedOtherForm(word: string, entries: readonly DictEntry[]): string | null {
  const forms = new Set(entries.map((entry) => otherForm(entry, word)))
  if (forms.size !== 1) return null
  const [form] = forms
  return form ?? null
}
