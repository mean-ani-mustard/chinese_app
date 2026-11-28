import assert from 'node:assert/strict'
import { test } from 'node:test'
import { segmentText, sentenceAround } from '../src/lib/segment.ts'
import { dictionary } from './fixtures.ts'

const words = (text: string) =>
  segmentText(text, dictionary).flatMap((paragraph) =>
    paragraph.tokens.filter((token) => token.isWord).map((token) => token.text),
  )

test('picks the most likely split in classic ambiguous phrases', () => {
  assert.deepEqual(words('研究生命的起源'), ['研究', '生命', '的', '起源'])
  assert.deepEqual(words('结婚的和尚未结婚的'), ['结婚', '的', '和', '尚未', '结婚', '的'])
  assert.deepEqual(words('南京市长江大桥'), ['南京市', '长江', '大桥'])
  assert.deepEqual(words('书中的人物'), ['书', '中', '的', '人物'])
  assert.deepEqual(words('他从小学习中文'), ['他', '从小', '学习', '中文'])
})

test('keeps idioms whole and handles traditional characters', () => {
  assert.deepEqual(words('字里行间'), ['字里行间'])
  assert.deepEqual(words('我們在學習中文'), ['我們', '在', '學習', '中文'])
})

test('words mixing Latin letters and characters stay whole; numbers and punctuation are plain text', () => {
  const [paragraph] = segmentText('我买了一件T恤，花了110块。', dictionary)
  assert.ok(paragraph.tokens.some((token) => token.isWord && token.text === 'T恤'))
  assert.deepEqual(
    paragraph.tokens.filter((token) => !token.isWord).map((token) => token.text),
    ['，', '110', '。'],
  )
})

test('splits paragraphs, drops blank lines and indentation, and records offsets', () => {
  const paragraphs = segmentText('　　第一段。\n\n第二段，很短。', dictionary)
  assert.equal(paragraphs.length, 2)
  assert.equal(paragraphs[0].text, '第一段。')
  for (const paragraph of paragraphs) {
    for (const token of paragraph.tokens) {
      assert.equal(paragraph.text.slice(token.start, token.start + token.text.length), token.text)
    }
  }
})

test('sentenceAround returns the whole sentence, closing quotes included', () => {
  const paragraph = '他说：“我累了。”然后他回家了！明天见。'
  const around = (word: string) => sentenceAround(paragraph, paragraph.indexOf(word), word.length)
  assert.equal(around('累'), '他说：“我累了。”')
  assert.equal(around('回家'), '然后他回家了！')
  assert.equal(around('明天'), '明天见。')
})
