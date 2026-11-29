import { otherParts, type CharacterData, type CharacterInfo } from '../characters.ts'
import type { Dictionary } from '../dictionary.ts'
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
import { sample, shuffle } from './random.ts'
import type { ChoiceQuestion } from './types.ts'

// Distractors come from the most common few candidates, so they're words worth knowing.
const CANDIDATE_RANGE = 12
const CHARACTER_CANDIDATE_RANGE = 6

function wordItem(word: string, isAnswer: boolean, target: PoolWord, dictionary: Dictionary): ChoiceItem {
  const shown = isAnswer ? target.word : inScript(word, targetScript(target), dictionary)
  const row = isAnswer ? comparisonRow(target.word, true, dictionary, target.entry) : comparisonRow(word, false, dictionary)
  return { option: { text: shown, chinese: true }, row: { ...row, text: shown } }
}

// 发展 vs 发现 vs 发明 (same first character), or 发展 vs 进展 vs 扩展 (same last character).
export function sharedCharacterQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const { dictionary, random } = ctx
  const base = Array.from(target.entry.simplified)
  if (base.length < 2) return null
  const indexes = wordIndexes(dictionary)
  const last = base.length - 1
  const sides = [
    { position: 0, words: indexes.sameStart.get(`${base.length}${base[0]}`) ?? [] },
    { position: last, words: indexes.sameEnd.get(`${base.length}${base[last]}`) ?? [] },
  ]
    .map((side) => ({
      ...side,
      words: side.words.filter((word) => isDistinct(target, word, dictionary)).slice(0, CANDIDATE_RANGE),
    }))
    .filter((side) => side.words.length >= 2)
  if (sides.length === 0) return null

  const side = sides[Math.floor(random() * sides.length)]
  const shared = Array.from(target.word)[side.position]
  const rest = base.length === 2 ? (side.position === 0 ? 'second character' : 'first character') : 'rest of the word'
  return makeChoice(
    {
      kind: 'shared-character',
      label: 'Words sharing a character',
      instruction: 'Which word means this?',
      target: target.word,
      prompt: { meaning: shortMeaning(target.word, target.entry), sentence: sentencePrompt(target) },
      note: `All of these ${side.position === 0 ? 'start' : 'end'} with ${shared}. The ${rest} makes the difference.`,
    },
    wordItem(target.word, true, target, dictionary),
    sample(side.words, 3, random).map((word) => wordItem(word, false, target, dictionary)),
    random,
  )
}

// 权利 vs 权力 vs 全力: all typed "quanli" on a pinyin keyboard.
export function samePinyinQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const { dictionary, random } = ctx
  const keys = keyboardKeys(target.entry.pinyin)
  const words = (wordIndexes(dictionary).sameKeys.get(keys) ?? [])
    .filter((word) => isKnownWord(word, ctx) && isDistinct(target, word, dictionary))
    .slice(0, 8)
  if (words.length === 0) return null

  return makeChoice(
    {
      kind: 'same-pinyin',
      label: 'Same pinyin keys',
      instruction: 'Which word means this?',
      target: target.word,
      prompt: { keys, meaning: shortMeaning(target.word, target.entry), sentence: sentencePrompt(target) },
      note: `On a pinyin keyboard all of these are typed “${keys}”. Only the meaning tells them apart, and sometimes the tones.`,
    },
    wordItem(target.word, true, target, dictionary),
    sample(words, 3, random).map((word) => wordItem(word, false, target, dictionary)),
    random,
  )
}

interface CharacterContext {
  word: string
  position: number
  meaning: string
}

// The word the character is tested in: the target itself, or a common word containing it.
function contextFor(target: PoolWord, position: number, ctx: PracticeContext): CharacterContext | null {
  const characters = Array.from(target.word)
  if (characters.length >= 2) return { word: target.word, position, meaning: shortMeaning(target.word, target.entry) }
  if (targetScript(target) === 'traditional') return null
  const word = (wordIndexes(ctx.dictionary).containing.get(target.word) ?? []).find((w) => Array.from(w).length === 2)
  const entry = word ? ctx.dictionary.lookup(word)[0] : undefined
  if (!word || !entry) return null
  return { word, position: Array.from(word).indexOf(target.word), meaning: shortMeaning(word, entry) }
}

function radicalMeaning(info: CharacterInfo, characters: CharacterData): string {
  return info.hint || characters.get(info.radical)?.definition.split(/[,;]/)[0]?.trim() || ''
}

// 情 → "忄 heart + 青"
function describeParts(info: CharacterInfo, characters: CharacterData): string {
  if (!info.radical || info.radical === info.character) return info.parts.join(' + ')
  const meaning = radicalMeaning(info, characters)
  return [meaning ? `${info.radical} ${meaning}` : info.radical, ...otherParts(info)].join(' + ')
}

function characterItem(character: string, isAnswer: boolean, ctx: PracticeContext, characters: CharacterData): ChoiceItem {
  const entry = ctx.dictionary.lookup(character)[0]
  const info = characters.get(character)
  const meaning = info?.definition.split(';')[0]?.trim() || (entry ? shortMeaning(character, entry) : '')
  return {
    option: { text: character, chinese: true },
    row: {
      text: character,
      pinyin: entry ? toToneMarks(entry.pinyin) : '',
      meaning,
      parts: info ? describeParts(info, characters) : undefined,
      isAnswer,
    },
  }
}

// 请 情 清 晴 (same sound part 青, different radical) or 河 湖 海 (same radical 氵, different other part).
export function sharedPartsQuestion(target: PoolWord, ctx: PracticeContext): ChoiceQuestion | null {
  const { dictionary, characters, random } = ctx
  if (!characters) return null
  const script = targetScript(target)
  const targetCharacters = Array.from(target.word)

  for (const position of shuffle([...targetCharacters.keys()], random)) {
    const character = targetCharacters[position]
    const info = characters.get(character)
    const context = info ? contextFor(target, position, ctx) : null
    if (!info || !context) continue
    const contextCharacters = Array.from(context.word)
    const sameCharacter = dictionary.lookup(character)[0]?.simplified

    const usable = (other: string) => {
      const entry = dictionary.lookup(other)[0]
      if (!entry || dictionary.frequency(other) === 0 || !characters.get(other)) return false
      if (entry.simplified === sameCharacter) return false
      if ((script === 'traditional' ? entry.traditional : entry.simplified) !== other) return false
      // Skip characters that would also make a real word in this slot.
      const replaced = contextCharacters.map((c, i) => (i === context.position ? other : c)).join('')
      return dictionary.lookup(replaced).length === 0
    }

    const soundGroup = characters.sharingSoundPart(character)
    const radicalGroup = characters.sharingRadical(character)
    const groups = shuffle(
      [
        ...(soundGroup ? [{ ...soundGroup, bySound: true }] : []),
        ...(radicalGroup ? [{ ...radicalGroup, bySound: false }] : []),
      ],
      random,
    )
    for (const group of groups) {
      const candidates = group.characters
        .filter(usable)
        .sort((a, b) => dictionary.frequency(b) - dictionary.frequency(a))
        .slice(0, CHARACTER_CANDIDATE_RANGE)
      if (candidates.length < 2) continue

      const meaning = radicalMeaning(info, characters)
      return makeChoice(
        {
          kind: 'shared-parts',
          label: 'Characters sharing parts',
          instruction: 'Which character completes the word?',
          target: target.word,
          prompt: {
            chinese: contextCharacters.map((c, i) => (i === context.position ? '＿' : c)).join(''),
            meaning: context.meaning,
          },
          note: group.bySound
            ? `These all share ${group.part}, the part that hints at the sound. The radical tells them apart: it hints at the meaning.`
            : `These all share the radical ${group.part}${meaning ? ` (${meaning})` : ''}. The other part tells them apart.`,
        },
        characterItem(character, true, ctx, characters),
        sample(candidates, 3, random).map((other) => characterItem(other, false, ctx, characters)),
        random,
      )
    }
  }
  return null
}
