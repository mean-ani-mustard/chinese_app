import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  commonWordPool,
  keyboardKeys,
  savedWordPool,
  type PoolWord,
  type PracticeContext,
} from '../src/lib/practice/context.ts'
import { samePinyinQuestion, sharedCharacterQuestion, sharedPartsQuestion } from '../src/lib/practice/lookalikes.ts'
import { fillGapQuestion, meaningWordQuestion, wordMeaningQuestion, wordPinyinQuestion } from '../src/lib/practice/quiz.ts'
import { buildQuestions } from '../src/lib/practice/session.ts'
import { toneQuestion, type ToneOptions } from '../src/lib/practice/tones.ts'
import type { ChoiceQuestion } from '../src/lib/practice/types.ts'
import type { SavedWord } from '../src/types.ts'
import { characters, dictionary, seededRandom } from './fixtures.ts'

const saved = (word: string, sentence: string, pinyin?: string): SavedWord => ({
  word,
  sentence,
  savedAt: 0,
  folderIds: [],
  ...(pinyin ? { pinyin } : {}),
})

const savedPool = savedWordPool(
  [
    saved('权利', '每个人都有受教育的权利。'),
    saved('发展', '这个城市发展得很快。'),
    saved('湖', '湖边有很多人。'),
    saved('乐', '他喜欢古典音乐。', 'yue4'),
  ],
  dictionary,
)
const common = commonWordPool(dictionary, 1)
const context = (pool: PoolWord[], seed = 1): PracticeContext => ({ dictionary, characters, random: seededRandom(seed), pool })
const target = (word: string) => savedPool.find((item) => item.word === word)!
const unsaved = (word: string): PoolWord => ({ word, entry: dictionary.lookup(word)[0] })

function assertWellFormed(question: ChoiceQuestion) {
  assert.ok(question.options.length >= 2 && question.options.length <= 4, 'two to four options')
  assert.equal(new Set(question.options.map((option) => option.text)).size, question.options.length, 'options are unique')
  assert.ok(question.answer >= 0 && question.answer < question.options.length)
  assert.equal(question.comparison.length, question.options.length)
  assert.equal(question.comparison.filter((row) => row.isAnswer).length, 1)
  assert.ok(question.comparison[question.answer].isAnswer, 'the comparison table follows the option order')
}

test('every look-alike drill builds well-formed questions for most common words', () => {
  for (const make of [sharedPartsQuestion, sharedCharacterQuestion, samePinyinQuestion]) {
    const ctx = context(common)
    const questions = common
      .slice(0, 300)
      .map((word) => make(word, ctx))
      .filter((question): question is ChoiceQuestion => question !== null)
    assert.ok(questions.length > 50, `${make.name} made only ${questions.length} questions`)
    questions.forEach(assertWellFormed)
  }
})

test('same-pinyin choices are all typed with the same keys (权利 / 权力)', () => {
  const question = samePinyinQuestion(target('权利'), context(savedPool))!
  assertWellFormed(question)
  assert.equal(question.prompt.keys, 'quanli')
  for (const option of question.options) {
    assert.equal(keyboardKeys(dictionary.lookup(option.text)[0].pinyin), 'quanli', option.text)
  }
  assert.ok(question.options.some((option) => option.text === '权力'))
})

test('shared-character choices all start or all end with the same character', () => {
  const question = sharedCharacterQuestion(target('发展'), context(savedPool))!
  assertWellFormed(question)
  const firsts = new Set(question.options.map((option) => Array.from(option.text)[0]))
  const lasts = new Set(question.options.map((option) => Array.from(option.text).at(-1)))
  assert.ok(firsts.size === 1 || lasts.size === 1)
})

test('shared-part choices share the radical or the sound part, and only the answer makes a word', () => {
  const question = sharedPartsQuestion(target('湖'), context(savedPool))!
  assertWellFormed(question)
  const answer = characters.get(question.options[question.answer].text)!
  const context_ = question.prompt.chinese ?? ''
  assert.ok(context_.includes('＿'))
  for (const [index, option] of question.options.entries()) {
    const info = characters.get(option.text)!
    assert.ok(info.radical === answer.radical || (answer.phonetic !== '' && info.phonetic === answer.phonetic), option.text)
    const makesWord = dictionary.lookup(context_.replace('＿', option.text)).length > 0
    assert.equal(makesWord, index === question.answer, option.text)
  }
})

test('quiz questions use the saved sentence and the chosen reading', () => {
  const ctx = context(savedPool)
  const gap = fillGapQuestion(target('权利'), ctx)!
  assertWellFormed(gap)
  assert.equal(gap.prompt.sentence?.before, '每个人都有受教育的')
  assert.equal(fillGapQuestion(common[0], context(common)), null, 'common words have no saved sentence')
  assertWellFormed(wordMeaningQuestion(target('发展'), ctx)!)
  assertWellFormed(meaningWordQuestion(target('发展'), ctx)!)
  assert.deepEqual(wordPinyinQuestion(target('乐'), ctx)?.accepted, ['yue4'])
  assert.deepEqual(wordPinyinQuestion(unsaved('乐'), ctx)?.accepted, ['le4', 'yue4', 'lao4'])
})

test('tone questions respect readings, tone sandhi and the tone-pair focus', () => {
  const ctx = context(savedPool)
  const see: ToneOptions = { mode: 'see', pairsOnly: false, pairs: new Set() }
  const hear: ToneOptions = { ...see, mode: 'hear' }
  const pairs: ToneOptions = { mode: 'see', pairsOnly: true, pairs: new Set(['2-3']) }

  assert.deepEqual(toneQuestion(target('乐'), ctx, see)?.tones, [4], 'the saved reading yuè')
  assert.equal(toneQuestion(unsaved('乐'), ctx, see), null, 'three readings and none chosen')
  assert.deepEqual(toneQuestion(unsaved('学习'), ctx, see)?.tones, [2, 2])

  const nihao = toneQuestion(unsaved('你好'), ctx, see)
  assert.deepEqual(nihao?.tones, [3, 3])
  assert.ok(nihao?.note, 'explains that 3+3 is spoken as 2+3')
  assert.equal(toneQuestion(unsaved('你好'), ctx, hear), null)
  assert.equal(toneQuestion(unsaved('一样'), ctx, hear), null)
  assert.equal(toneQuestion(unsaved('学习'), ctx, hear)?.speak, '学习')

  assert.ok(toneQuestion(unsaved('媒体'), ctx, pairs), '媒体 is 2+3')
  assert.equal(toneQuestion(unsaved('学习'), ctx, pairs), null, '学习 is 2+2')
  assert.equal(toneQuestion(unsaved('学'), ctx, { ...pairs, pairs: new Set() }), null, 'pairs need two syllables')
})

test('buildQuestions stops at the requested count and takes turns between question types', () => {
  const ctx = context(common)
  const questions = buildQuestions(
    common,
    [(word) => sharedCharacterQuestion(word, ctx), (word) => samePinyinQuestion(word, ctx)],
    10,
    seededRandom(3),
  )
  assert.equal(questions.length, 10)
  assert.deepEqual(questions.map((question) => question.id), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
  assert.equal(new Set(questions.map((question) => question.label.key)).size, 2)
})
