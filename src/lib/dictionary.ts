export interface DictEntry {
  simplified: string
  traditional: string
  pinyin: string
  definitions: string[]
}

export interface Dictionary {
  version: string
  maxWordLength: number
  lookup: (word: string) => readonly DictEntry[]
}

type RawEntry = [simplified: string, traditional: string, pinyin: string, definitions: string]

export interface RawDictionary {
  version: string
  entries: RawEntry[]
}

const NO_ENTRIES: readonly DictEntry[] = []

// Common readings first. Proper nouns (capitalized pinyin) and entries that only point elsewhere
// ("variant of …", "see …", "used in …") go last.
function rank(entry: DictEntry): number {
  const isProperNoun = /^[A-Z]/.test(entry.pinyin)
  const isOnlyCrossReference = entry.definitions.every((definition) =>
    /^((old |archaic |Japanese |unofficial )?variant of |see |used in )/.test(definition),
  )
  return (isProperNoun ? 2 : 0) + (isOnlyCrossReference ? 1 : 0)
}

export function buildDictionary(raw: RawDictionary): Dictionary {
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
    if (list.length > 1) list.sort((a, b) => rank(a) - rank(b))
  }

  return {
    version: raw.version,
    maxWordLength,
    lookup: (word) => index.get(word) ?? NO_ENTRIES,
  }
}

let pending: Promise<Dictionary> | null = null

export function loadDictionary(): Promise<Dictionary> {
  pending ??= fetch(`${import.meta.env.BASE_URL}cedict.json`)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Couldn't load the dictionary (HTTP ${response.status}).`)
      return buildDictionary((await response.json()) as RawDictionary)
    })
    .catch((error: unknown) => {
      pending = null
      throw error
    })
  return pending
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
