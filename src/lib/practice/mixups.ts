import type { MixUp, MixUps } from '../../types.ts'
import { makeChoice } from './choice.ts'
import { comparisonRow, sentencePrompt, shortMeaning, type PoolWord, type PracticeContext } from './context.ts'
import type { ChoiceQuestion } from './types.ts'

// Three right answers in a row in the mix-up drill and a pair counts as sorted out.
export const RETIRE_AFTER = 3

export const mixUpKey = (a: string, b: string) => [a, b].sort().join('|')

export function recordMix(mixUps: MixUps, target: string, chosen: string, kind: string, time = Date.now()): MixUps {
  const key = mixUpKey(target, chosen)
  const existing = mixUps[key] as MixUp | undefined
  const words = [target, chosen].sort() as [string, string]
  return {
    ...mixUps,
    [key]: { words, kind: existing?.kind ?? kind, misses: (existing?.misses ?? 0) + 1, streak: 0, lastMissed: time },
  }
}

// A result from the mix-up drill itself: right extends the streak, wrong counts as another miss.
export function recordMixResult(mixUps: MixUps, key: string, correct: boolean, time = Date.now()): MixUps {
  const pair = mixUps[key] as MixUp | undefined
  if (!pair) return mixUps
  const next: MixUp = correct
    ? { ...pair, streak: pair.streak + 1 }
    : { ...pair, misses: pair.misses + 1, streak: 0, lastMissed: time }
  return { ...mixUps, [key]: next }
}

// Pairs still worth drilling, most-missed first.
export function activeMixUps(mixUps: MixUps): MixUp[] {
  return Object.values(mixUps)
    .filter((pair) => pair.streak < RETIRE_AFTER)
    .sort((a, b) => b.misses - a.misses || b.lastMissed - a.lastMissed)
}

// For moving a device's mix-ups into an account: misses add up, the latest miss wins.
export function mergeMixUps(a: MixUps, b: MixUps): MixUps {
  const merged: MixUps = { ...a }
  for (const [key, pair] of Object.entries(b)) {
    const other = merged[key] as MixUp | undefined
    merged[key] = other
      ? {
          ...other,
          misses: other.misses + pair.misses,
          streak: Math.min(other.streak, pair.streak),
          lastMissed: Math.max(other.lastMissed, pair.lastMissed),
        }
      : pair
  }
  return merged
}

// Head to head: the two words you mixed up, and which one fits. `flip` picks which word is asked
// about, so over time you learn both. Saved words keep their sentence as context.
export function mixUpQuestion(
  pair: MixUp,
  ctx: PracticeContext,
  sentences: ReadonlyMap<string, string>,
  flip: boolean,
): ChoiceQuestion | null {
  const [asked, other] = flip ? [pair.words[1], pair.words[0]] : pair.words
  const entry = ctx.dictionary.lookup(asked)[0]
  const otherEntry = ctx.dictionary.lookup(other)[0]
  if (!entry || !otherEntry) return null
  const target: PoolWord = { word: asked, entry, sentence: sentences.get(asked) }
  const times = pair.misses === 1 ? 'once' : `${pair.misses} times`
  return makeChoice(
    {
      kind: 'mix-up',
      label: 'Your mix-ups',
      instruction: 'Which one means this?',
      target: asked,
      prompt: { meaning: shortMeaning(asked, entry), sentence: sentencePrompt(target) },
      note: `You've taken these two for each other ${times}.`,
    },
    { option: { text: asked, chinese: true }, row: comparisonRow(asked, true, ctx.dictionary, entry) },
    [{ option: { text: other, chinese: true }, row: comparisonRow(other, false, ctx.dictionary, otherEntry) }],
    ctx.random,
  )
}
