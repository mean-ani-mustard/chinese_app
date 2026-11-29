import { distinctReadings } from '../dictionary.ts'
import { comparisonRow, type PoolWord, type PracticeContext } from './context.ts'
import type { ToneQuestion } from './types.ts'

export type ToneMode = 'see' | 'hear'

export interface ToneOptions {
  mode: ToneMode
  pairsOnly: boolean
  pairs: ReadonlySet<string>
}

const SYLLABLE = /^[a-zA-Zü:]+([1-5])$/

export const pairKey = (tones: number[]) => tones.join('-')

// "xue2 xi2" → [2, 2]; null when the reading has letters or symbols that aren't syllables.
export function tonesOf(pinyin: string): number[] | null {
  const tones: number[] = []
  for (const syllable of pinyin.split(' ')) {
    const match = SYLLABLE.exec(syllable)
    if (!match) return null
    tones.push(Number(match[1]))
  }
  return tones
}

export function toneQuestion(target: PoolWord, ctx: PracticeContext, options: ToneOptions): ToneQuestion | null {
  // A saved word uses the reading you met it with. Otherwise only words with a single everyday
  // reading qualify, so the answer is never ambiguous.
  const readings = distinctReadings(ctx.dictionary.lookup(target.word))
  const reading = target.reading ?? (readings.length === 1 ? readings[0].pinyin : null)
  if (!reading) return null
  const tones = tonesOf(reading)
  const syllables = Array.from(target.word)
  if (!tones || tones.length !== syllables.length) return null
  if (options.pairsOnly && (tones.length !== 2 || (options.pairs.size > 0 && !options.pairs.has(pairKey(tones))))) {
    return null
  }

  // Tone sandhi: 3+3 is spoken 2+3, and 一 / 不 shift too. The voice says the spoken tones, so skip them when listening.
  const hasThirdToneRun = tones.some((tone, i) => tone === 3 && tones[i + 1] === 3)
  const hasYiOrBu = /[一不]/.test(target.word)
  if (options.mode === 'hear' && (hasThirdToneRun || hasYiOrBu)) return null

  let note: string | undefined
  if (hasThirdToneRun) note = 'Two 3rd tones in a row: in speech the first one rises like a 2nd tone. The answer uses the dictionary tones.'
  else if (hasYiOrBu) note = '一 and 不 change tone in speech before some tones. The answer uses their dictionary tones.'

  return {
    type: 'tones',
    id: '',
    kind: 'tones',
    label: options.pairsOnly ? 'Tone pairs' : 'Tones',
    instruction: options.mode === 'hear' ? 'Listen, then pick the tone of each syllable.' : 'Pick the tone of each syllable.',
    target: target.word,
    prompt: options.mode === 'see' ? { chinese: target.word } : {},
    syllables,
    tones,
    speak: options.mode === 'hear' ? target.word : undefined,
    note,
    comparison: [comparisonRow(target.word, true, ctx.dictionary, target.entry)],
  }
}
