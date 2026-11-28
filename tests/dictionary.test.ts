import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeEntry, partsToText, splitReferences } from '../src/lib/definitions.ts'
import { distinctReadings, entryForReading, sharedOtherForm } from '../src/lib/dictionary.ts'
import { dictionary } from './fixtures.ts'

const readings = (word: string) => dictionary.lookup(word).map((entry) => entry.pinyin)

test('finds words by simplified and traditional form', () => {
  const [simplified] = dictionary.lookup('学习')
  const [traditional] = dictionary.lookup('學習')
  assert.equal(simplified, traditional)
  assert.equal(sharedOtherForm('学习', dictionary.lookup('学习')), '學習')
  assert.equal(sharedOtherForm('干', dictionary.lookup('干')), null, '干 maps to both 乾 and 幹')
})

test('traditional forms borrow the frequency of their simplified form', () => {
  assert.ok(dictionary.frequency('学习') > 0)
  assert.equal(dictionary.frequency('學習'), dictionary.frequency('学习'))
  assert.equal(dictionary.frequency('中的'), 0)
})

test('lists the everyday reading first', () => {
  assert.equal(readings('了')[0], 'le5')
  assert.equal(readings('的')[0], 'de5')
  assert.equal(readings('说')[0], 'shuo1')
  assert.equal(readings('尺')[0], 'chi3')
  assert.equal(readings('乐')[0], 'le4')
  assert.ok(/^[A-Z]/.test(readings('乐').at(-1) ?? ''), 'proper nouns come last')
})

test('distinctReadings gives one entry per everyday reading', () => {
  const pinyin = distinctReadings(dictionary.lookup('乐')).map((entry) => entry.pinyin)
  assert.deepEqual(pinyin, ['le4', 'yue4', 'lao4'])
  assert.equal(distinctReadings(dictionary.lookup('学习')).length, 1)
  assert.equal(entryForReading(dictionary.lookup('乐'), 'yue4')?.definitions[0], 'music')
  assert.equal(entryForReading(dictionary.lookup('乐'), undefined)?.pinyin, 'le4')
})

test('definitions get usage labels, measure words and readable cross-references', () => {
  const idiom = describeEntry(dictionary.lookup('字里行间')[0], 'simplified')
  assert.deepEqual(idiom.senses[0].labels, ['idiom'])
  assert.equal(partsToText(idiom.senses[0].parts), 'between the words and the lines; implied meaning')

  const book = describeEntry(dictionary.lookup('书')[0], 'simplified')
  assert.ok(book.measureWords.some((parts) => partsToText(parts) === '本'))

  assert.deepEqual(splitReferences('variant of 個|个[ge4]', 'simplified'), [
    'variant of ',
    { forms: ['个', '個'], pinyin: 'gè' },
  ])
  assert.deepEqual(splitReferences('variant of 個|个[ge4]', 'traditional')[1], { forms: ['個', '个'], pinyin: 'gè' })
  assert.deepEqual(splitReferences('Taiwan pr. [jiu4]', 'simplified'), ['Taiwan pr. ', { forms: [], pinyin: 'jiù' }])
})
