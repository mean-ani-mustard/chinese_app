import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createI18n } from '../src/i18n/i18n.ts'
import { savedWordPool, type PracticeContext } from '../src/lib/practice/context.ts'
import { activeMixUps, mergeMixUps, mixUpKey, mixUpQuestion, recordMix, recordMixResult } from '../src/lib/practice/mixups.ts'
import { reviewQuestion } from '../src/lib/practice/session.ts'
import { addAnswer, dayKey, lastDays, mergeLogs, totalAnswers } from '../src/lib/practiceLog.ts'
import { formatInterval, isDue, loadScheduler, nextIntervals, reviewStage, reviewWord } from '../src/lib/review.ts'
import { characters, dictionary, seededRandom } from './fixtures.ts'

const MINUTE = 60_000
const DAY = 86_400_000
const now = new Date(2026, 10, 28, 9, 0).getTime()

test('a new word is due at once; Good sends it days out, Again brings it back within the hour', async () => {
  const scheduler = await loadScheduler()
  assert.equal(isDue(undefined, now), true)
  assert.equal(reviewStage(undefined), 'new')

  const good = reviewWord(scheduler, '学习', undefined, 'good', now)
  assert.ok(good.dueAt - now >= DAY, 'Good on a new word schedules at least a day out')
  assert.equal(isDue(good, now), false)
  assert.equal(isDue(good, good.dueAt), true)
  assert.equal(reviewStage(good), 'young')
  assert.equal(good.reps, 1)

  const again = reviewWord(scheduler, '学习', good, 'again', good.dueAt)
  assert.ok(again.dueAt - good.dueAt < 60 * MINUTE, 'Again comes back soon')
  assert.equal(again.lapses, 1)
  assert.equal(reviewStage(again), 'learning')
})

test('better grades mean longer intervals, and stored states survive JSON', async () => {
  const scheduler = await loadScheduler()
  const state = reviewWord(scheduler, '发展', undefined, 'good', now)
  const intervals = nextIntervals(scheduler, '发展', state, state.dueAt)
  assert.ok(intervals.again < intervals.hard)
  assert.ok(intervals.hard <= intervals.good)
  assert.ok(intervals.good <= intervals.easy)

  const roundTripped = JSON.parse(JSON.stringify(state))
  const next = reviewWord(scheduler, '发展', roundTripped, 'good', state.dueAt)
  assert.equal(next.reps, 2)
})

test('the interval on a rating button is the one that rating schedules, even for a new word', async () => {
  const scheduler = await loadScheduler()
  for (const word of ['发现', '发展', '权利', '环境', '机会']) {
    const shown = nextIntervals(scheduler, word, undefined, now)
    for (const grade of ['hard', 'good', 'easy'] as const) {
      assert.equal(reviewWord(scheduler, word, undefined, grade, now).dueAt - now, shown[grade], `${word}, ${grade}`)
    }
  }
})

test('intervals read naturally', () => {
  const en = createI18n('en')
  assert.equal(formatInterval(5 * MINUTE, en), '5 minutes')
  assert.equal(formatInterval(3 * 60 * MINUTE, en), '3 hours')
  assert.equal(formatInterval(DAY, en), '1 day')
  assert.equal(formatInterval(4 * DAY, en), '4 days')
  assert.equal(formatInterval(62 * DAY, en), '2 months')
  assert.equal(formatInterval(548 * DAY, en), '1.5 years')

  const ka = createI18n('ka')
  assert.equal(formatInterval(5 * MINUTE, ka), '5 წუთი')
  assert.equal(formatInterval(4 * DAY, ka), '4 დღე')
})

test('the practice log counts answers per day, drill type and tone pair', () => {
  let log = addAnswer({}, { kind: 'tones', correct: true, tonePair: '2-3', review: true, newWord: true }, now)
  log = addAnswer(log, { kind: 'tones', correct: false, tonePair: '2-3' }, now)
  log = addAnswer(log, { kind: 'same-pinyin', correct: true }, now)
  const day = log[dayKey(now)]
  assert.deepEqual(day.kinds.tones, { right: 1, wrong: 1 })
  assert.deepEqual(day.tonePairs['2-3'], { right: 1, wrong: 1 })
  assert.equal(day.reviews, 1)
  assert.equal(day.newWords, 1)
  assert.deepEqual(totalAnswers(day), { right: 2, wrong: 1 })

  const merged = mergeLogs(log, addAnswer({}, { kind: 'tones', correct: true }, now))
  assert.deepEqual(merged[dayKey(now)].kinds.tones, { right: 2, wrong: 1 })

  const week = lastDays(log, 7, now)
  assert.equal(week.length, 7)
  assert.equal(week.at(-1)?.date, dayKey(now))
  assert.equal(week[0].reviews, 0, 'days without practice are filled in')

  const yesterday = Object.values(addAnswer({}, { kind: 'tones', correct: true }, now - 86_400_000))[0]
  const later = addAnswer({ [yesterday.date]: yesterday }, { kind: 'tones', correct: true }, now)
  assert.equal(later[yesterday.date], yesterday, 'other days keep their identity, so only today is saved')
})

test('mix-ups are kept as undirected pairs and retire after a streak', () => {
  assert.equal(mixUpKey('权利', '权力'), mixUpKey('权力', '权利'))
  let mixUps = recordMix({}, '权利', '权力', 'same-pinyin', now)
  mixUps = recordMix(mixUps, '权力', '权利', 'same-pinyin', now + 1)
  const key = mixUpKey('权利', '权力')
  assert.equal(mixUps[key].misses, 2)
  assert.equal(activeMixUps(mixUps).length, 1)

  for (let i = 0; i < 3; i++) mixUps = recordMixResult(mixUps, key, true)
  assert.equal(activeMixUps(mixUps).length, 0, 'three right in a row retires the pair')
  mixUps = recordMixResult(mixUps, key, false)
  assert.equal(activeMixUps(mixUps).length, 1, 'a new miss brings it back')

  const merged = mergeMixUps(mixUps, recordMix({}, '权利', '权力', 'same-pinyin', now + 5))
  assert.equal(merged[key].misses, mixUps[key].misses + 1)
})

test('a mix-up question puts the two words head to head', () => {
  const ctx: PracticeContext = { dictionary, characters, random: seededRandom(), pool: [] }
  const pair = recordMix({}, '权利', '权力', 'same-pinyin', now)[mixUpKey('权利', '权力')]
  const sentences = new Map([['权利', '每个人都有受教育的权利。']])
  for (const flip of [false, true]) {
    const question = mixUpQuestion(pair, ctx, sentences, flip)!
    assert.equal(question.kind, 'mix-up')
    assert.deepEqual(question.options.map((option) => option.text).sort(), ['权利', '权力'].sort())
    assert.equal(question.options[question.answer].text, question.target)
    if (question.target === '权利') assert.equal(question.prompt.sentence?.before, '每个人都有受教育的')
  }
})

test('reviews rotate through drill types and always produce a question', () => {
  const [target] = savedWordPool([{ word: '权利', sentence: '每个人都有受教育的权利。', savedAt: 0, folderIds: [] }], dictionary)
  const ctx: PracticeContext = { dictionary, characters, random: seededRandom(), pool: [target] }
  const kinds = new Set<string>()
  for (let turn = 0; turn < 8; turn++) {
    const question = reviewQuestion(target, ctx, turn)
    assert.ok(question, `turn ${turn} made a question`)
    kinds.add(question.kind)
  }
  assert.ok(kinds.size >= 5, `only ${kinds.size} drill types: ${[...kinds].join(', ')}`)
})
