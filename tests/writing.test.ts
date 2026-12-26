import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { strokeFileOf } from '../src/lib/strokeFiles.ts'
import { hanCharacters, isHan, type CharacterStrokes } from '../src/lib/strokes.ts'
import { BASIC_STROKES, ORDER_RULES } from '../src/lib/writingLessons.ts'
import { dictionary } from './fixtures.ts'
import { commonWordPool } from '../src/lib/practice/context.ts'

const folder = new URL('../public/strokes/', import.meta.url)
function strokesOf(character: string): CharacterStrokes | undefined {
  const file = new URL(strokeFileOf(character), folder)
  if (!existsSync(file)) return undefined
  return (JSON.parse(readFileSync(file, 'utf8')) as Record<string, CharacterStrokes>)[character]
}

// Where a stroke starts and ends. The y axis points up.
const path = (character: string, stroke: number) => {
  const median = strokesOf(character)!.medians[stroke]
  const [startX, startY] = median[0]
  const [endX, endY] = median[median.length - 1]
  return { right: endX - startX, up: endY - startY }
}

test('finds the Chinese characters in a text, each once', () => {
  assert.deepEqual(hanCharacters('你好, 你 AA制。'), ['你', '好', '制'])
  assert.ok(isHan('讀') && !isHan('。') && !isHan('a'))
})

test('stroke data has the right number of strokes, with a direction for each', () => {
  const counts = { 一: 1, 人: 2, 口: 3, 我: 7, 国: 8, 學: 16 }
  for (const [character, count] of Object.entries(counts)) {
    const data = strokesOf(character)
    assert.equal(data?.strokes.length, count, character)
    assert.equal(data?.medians.length, count, character)
  }
})

test('the most common words can all be written', () => {
  const characters = hanCharacters(commonWordPool(dictionary, 0).map((item) => item.word).join(''))
  assert.ok(characters.length > 1000)
  // 殑 is really very rare; jieba's word counts rank it too high.
  assert.deepEqual(characters.filter((character) => !strokesOf(character)), ['殑'])
})

test('every character in the lessons has strokes, and the basic strokes run the way the lesson says', () => {
  for (const character of ORDER_RULES.flatMap((rule) => rule.examples)) assert.ok(strokesOf(character), character)
  const drawn = new Map(BASIC_STROKES.map((stroke) => [stroke.name, path(stroke.example, stroke.stroke)]))
  assert.ok(drawn.get('横')!.right > 300)
  assert.ok(drawn.get('竖')!.up < -300)
  assert.ok(drawn.get('撇')!.right < 0 && drawn.get('撇')!.up < 0)
  assert.ok(drawn.get('捺')!.right > 0 && drawn.get('捺')!.up < 0)
  assert.ok(drawn.get('点')!.up < 0)
  assert.ok(drawn.get('提')!.right > 0 && drawn.get('提')!.up > 0)
  assert.ok(drawn.get('折')!.right > 0 && drawn.get('折')!.up < 0)
  assert.ok(drawn.get('钩')!.up < 0)
})
