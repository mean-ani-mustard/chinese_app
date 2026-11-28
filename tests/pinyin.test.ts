import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkPinyin } from '../src/lib/practice/pinyinAnswer.ts'
import { toToneMarks } from '../src/lib/pinyin.ts'

test('tone marks follow the placement rules', () => {
  const cases: [string, string][] = [
    ['zhong1 guo2', 'zhōng guó'],
    ['xiao3 niao3', 'xiǎo niǎo'], // a takes the mark
    ['xue2 xi2', 'xué xí'], // e takes the mark
    ['dou1', 'dōu'], // the o of "ou"
    ['gui4', 'guì'], // otherwise the last vowel
    ['liu2', 'liú'],
    ['er4', 'èr'],
  ]
  for (const [input, expected] of cases) assert.equal(toToneMarks(input), expected, input)
})

test('tone marks handle ü, capitals, neutral tones and vowel-less syllables', () => {
  const cases: [string, string][] = [
    ['lu:4 se4', 'lǜ sè'],
    ['nu:3 er2', 'nǚ ér'],
    ['lu:e4', 'lüè'],
    ['Zhong1 guo2', 'Zhōng guó'],
    ['An1 hui1', 'Ān huī'],
    ['dong1 xi5', 'dōng xi'],
    ['ng2', 'ńg'],
    ['hm5', 'hm'],
    ['r5', 'r'],
  ]
  for (const [input, expected] of cases) assert.equal(toToneMarks(input), expected, input)
})

test('tone marks leave letters and punctuation that are not syllables alone', () => {
  assert.equal(toToneMarks('san1 D da3 yin4'), 'sān D dǎ yìn')
  assert.equal(toToneMarks('yi1 , er4'), 'yī , èr')
})

test('typed pinyin is accepted with tone numbers or tone marks', () => {
  const cases: [string, string[], string][] = [
    ['xue2xi2', ['xue2 xi2'], 'correct'],
    ['xue2 xi2', ['xue2 xi2'], 'correct'],
    ['Xue2Xi2', ['xue2 xi2'], 'correct'],
    ['xuéxí', ['xue2 xi2'], 'correct'],
    ['lv4se4', ['lu:4 se4'], 'correct'],
    ['lu:4se4', ['lu:4 se4'], 'correct'],
    ['lǜsè', ['lu:4 se4'], 'correct'],
    ['dong1xi', ['dong1 xi5'], 'correct'],
    ['dong1xi5', ['dong1 xi5'], 'correct'],
    ['ma', ['ma5'], 'correct'],
    ["xi1'an1", ['Xi1 an1'], 'correct'],
    ['liao3', ['le5', 'liao3'], 'correct'],
  ]
  for (const [input, accepted, expected] of cases) assert.equal(checkPinyin(input, accepted), expected, input)
})

test('typed pinyin without tones asks for them; wrong tones are wrong', () => {
  assert.equal(checkPinyin('xuexi', ['xue2 xi2']), 'no-tones')
  assert.equal(checkPinyin('dongxi', ['dong1 xi5']), 'no-tones')
  assert.equal(checkPinyin('xue3xi2', ['xue2 xi2']), 'wrong')
  assert.equal(checkPinyin('xuéxì', ['xue2 xi2']), 'wrong')
  assert.equal(checkPinyin('', ['ma5']), 'wrong')
})
