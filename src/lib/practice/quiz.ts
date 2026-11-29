import { distinctReadings } from '../dictionary.ts'
import { toToneMarks } from '../pinyin.ts'
import { makeChoice, type ChoiceItem } from './choice.ts'
import {
  comparisonRow,
  inScript,
  isDistinct,
  isKnownWord,
  keyboardKeys,
  sentencePrompt,
  shortMeaning,
  targetScript,
  wordIndexes,
  type PoolWord,
  type PracticeContext,
} from './context.ts'
import { shuffle } from './random.ts'
import type { ChoiceQuestion, PinyinQuestion, Prompt, QuizKind } from './types.ts'

// Look-alikes make the best wrong answers; other words from the same pool fill any gaps.
function* alternativeWords(target: PoolWord, ctx: PracticeContext): Generator<string> {
  const { dictionary } = ctx
  const indexes = wordIndexes(dictionary)
  const base = Array.from(target.entry.simplified)
  const lists = [indexes.sameKeys.get(keyboardKeys(target.entry.pinyin)) ?? []]
  if (base.length >= 2) {
    lists.push(
      indexes.sameStart.get(`${base.length}${base[0]}`) ?? [],
      indexes.sameEnd.get(`${base.length}${base[base.length - 1]}`) ?? [],
    )
  }
  const lookalikes = new Set(lists.flatMap((list) => list.slice(0, 10)))
  for (const word of shuffle([...lookalikes], ctx.random)) {
    if (isKnownWord(word, ctx) && isDistinct(target, word, dictionary)) yield word
  }
  for (const other of shuffle(ctx.pool, ctx.random)) {
    const word = other.entry.simplified
    if (!lookalikes.has(word) && isKnownWord(word, ctx) && isDistinct(target, word, dictionary)) yield word
  }
}

function wordChoice(
  target: PoolWord,
  ctx: PracticeContext,
  kind: QuizKind,
  label: string,
  instruction: string,
  prompt: Prompt,
) {
  const { dictionary } = ctx
  const script = targetScript(target)
  const wrong: ChoiceItem[] = []
  for (const word of alternativeWords(target, ctx)) {
    if (wrong.length === 3) break
    const shown = inScript(word, script, dictionary)
    wrong.push({ option: { text: shown, chinese: true }, row: { ...comparisonRow(word, false, dictionary), text: shown } })
  }
  if (wrong.length < 2) return null
  const correct = {
    option: { text: target.word, chinese: true },
    row: comparisonRow(target.word, true, dictionary, target.entry),
  }
  return makeChoice({ kind, label, instruction, target: target.word, prompt }, correct, wrong, ctx.random)
}

export function meaningWordQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const meaning = shortMeaning(target.word, target.entry)
  if (!meaning) return null
  return wordChoice(target, ctx, 'meaning-word', 'Meaning → word', 'Which word means this?', { meaning })
}

export function fillGapQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const sentence = sentencePrompt(target)
  if (!sentence) return null
  return wordChoice(target, ctx, 'fill-gap', 'Fill the gap', 'Which word fills the gap?', {
    sentence,
    meaning: shortMeaning(target.word, target.entry),
  })
}

export function wordMeaningQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const { dictionary } = ctx
  const meaning = shortMeaning(target.word, target.entry)
  if (!meaning) return null
  const script = targetScript(target)
  const seen = new Set([meaning])
  const wrong: ChoiceItem[] = []
  for (const word of alternativeWords(target, ctx)) {
    if (wrong.length === 3) break
    const row = comparisonRow(word, false, dictionary)
    if (!row.meaning || seen.has(row.meaning)) continue
    seen.add(row.meaning)
    wrong.push({ option: { text: row.meaning, chinese: false }, row: { ...row, text: inScript(word, script, dictionary) } })
  }
  if (wrong.length < 2) return null
  return makeChoice(
    {
      kind: 'word-meaning',
      label: 'Word → meaning',
      instruction: 'What does this word mean?',
      target: target.word,
      prompt: { chinese: target.word },
    },
    { option: { text: meaning, chinese: false }, row: comparisonRow(target.word, true, dictionary, target.entry) },
    wrong,
    ctx.random,
  )
}

// A saved word expects the reading you met it with; a common word accepts any everyday reading.
export function wordPinyinQuestion(target: PoolWord, ctx: PracticeContext): PinyinQuestion | null {
  const accepted = target.reading
    ? [target.reading]
    : distinctReadings(ctx.dictionary.lookup(target.word)).map((entry) => entry.pinyin)
  if (accepted.length === 0) return null
  return {
    type: 'pinyin',
    id: '',
    kind: 'word-pinyin',
    label: 'Word → pinyin',
    instruction: 'Type the pinyin with tones, as numbers (xue2xi2) or marks (xuéxí).',
    target: target.word,
    prompt: { chinese: target.word },
    accepted,
    comparison: [
      { ...comparisonRow(target.word, true, ctx.dictionary, target.entry), pinyin: accepted.map(toToneMarks).join(' / ') },
    ],
  }
}
