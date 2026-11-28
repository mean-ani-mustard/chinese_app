import type { DictEntry } from './dictionary.ts'
import { toToneMarks } from './pinyin.ts'

export type Script = 'simplified' | 'traditional'

export interface Reference {
  forms: string[]
  pinyin: string
}

export type DefinitionPart = string | Reference

export interface Sense {
  labels: string[]
  parts: DefinitionPart[]
}

export interface EntryDetails {
  senses: Sense[]
  measureWords: DefinitionPart[][]
}

// CC-CEDICT marks register and usage with parentheticals such as "(literary)" or "(idiom)".
const LABELS: Record<string, string> = {
  idiom: 'idiom',
  literary: 'literary',
  formal: 'formal',
  'coll.': 'colloquial',
  slang: 'slang',
  'Internet slang': 'internet slang',
  vulgar: 'vulgar',
  'derog.': 'derogatory',
  polite: 'polite',
  honorific: 'honorific',
  humble: 'humble',
  dialect: 'dialect',
  Cantonese: 'Cantonese',
  Tw: 'Taiwan',
  HK: 'Hong Kong',
  PRC: 'Mainland',
  old: 'old use',
  archaic: 'archaic',
  neologism: 'neologism',
  'bound form': 'bound form',
  'onom.': 'onomatopoeia',
  loanword: 'loanword',
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const LABEL_PATTERN = new RegExp(`\\s*\\((${Object.keys(LABELS).map(escapeRegExp).join('|')})\\)`, 'g')

// Cross-references look like 個|个[ge4] (traditional|simplified), 本[ben3], or a bare [jiu4].
const REFERENCE = /(?:([^\s,;:()|[\]]+)(?:\|([^\s,;:()|[\]]+))?)?\[([^\]]*)\]/g

export function scriptOf(word: string, entry: DictEntry): Script {
  return word === entry.traditional && word !== entry.simplified ? 'traditional' : 'simplified'
}

export function splitReferences(text: string, script: Script): DefinitionPart[] {
  const parts: DefinitionPart[] = []
  let last = 0
  for (const match of text.matchAll(REFERENCE)) {
    const [whole, first, second, pinyin] = match
    if (match.index > last) parts.push(text.slice(last, match.index))
    let forms: string[] = []
    if (first && second && first !== second) forms = script === 'traditional' ? [first, second] : [second, first]
    else if (first) forms = [first]
    parts.push({ forms, pinyin: toToneMarks(pinyin) })
    last = match.index + whole.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export function partsToText(parts: DefinitionPart[]): string {
  return parts
    .map((part) => (typeof part === 'string' ? part : (part.forms[0] ?? part.pinyin)))
    .join('')
    .trim()
}

export function describeEntry(entry: DictEntry, script: Script): EntryDetails {
  const senses: Sense[] = []
  const measureWords: DefinitionPart[][] = []

  for (const definition of entry.definitions) {
    if (definition.startsWith('CL:')) {
      for (const item of definition.slice(3).split(',')) measureWords.push(splitReferences(item.trim(), script))
      continue
    }
    const labels: string[] = []
    const text = definition
      .replace(LABEL_PATTERN, (_whole, key: string) => {
        const label = LABELS[key]
        if (!labels.includes(label)) labels.push(label)
        return ''
      })
      .replace(/^[\s;,]+/, '')
      .replace(/\s+([;,])/g, '$1')
      .trim()
    senses.push({ labels, parts: splitReferences(text, script) })
  }

  return { senses, measureWords }
}
