import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recordMix, recordMixResult, mixUpKey } from '../src/lib/practice/mixups.ts'
import { addAnswer, lastDays } from '../src/lib/practiceLog.ts'
import {
  activity,
  dayStreak,
  drillResults,
  forecast,
  formatCount,
  retiredMixUps,
  stageCounts,
  summarize,
  tonePairTrends,
} from '../src/lib/progress.ts'
import { loadScheduler, reviewWord, type ReviewState } from '../src/lib/review.ts'
import type { PracticeLog, SavedWord } from '../src/types.ts'

const DAY = 86_400_000
const now = new Date(2026, 10, 28, 9, 0).getTime()

const word = (name: string, review?: ReviewState): SavedWord => ({ word: name, sentence: '', savedAt: now, folderIds: [], review })

test('words are counted by stage, and the forecast puts new and overdue words today', async () => {
  const scheduler = await loadScheduler()
  const young = reviewWord(scheduler, '学', undefined, 'good', now - 10 * DAY)
  const learning = reviewWord(scheduler, '习', young, 'again', now - DAY)
  const mature: ReviewState = { ...young, scheduledDays: 40, dueAt: now + 3 * DAY }
  const words = [word('新'), word('学', young), word('习', learning), word('熟', mature)]

  assert.deepEqual(stageCounts(words), { new: 1, learning: 1, young: 1, mature: 1 })

  const week = forecast(words, 7, now)
  assert.equal(week.length, 7)
  // The new word, the overdue young word and the learning word left yesterday are all due today.
  assert.equal(week[0].due, 3)
  assert.equal(week[3].due, 1)
  assert.equal(week.reduce((sum, day) => sum + day.due, 0), 4)
  assert.equal(forecast([word('远', { ...young, dueAt: now + 30 * DAY })], 7, now)[0].due, 0, 'later reviews fall outside the week')
})

test('the streak counts days in a row, and today only ends it once the day is over', () => {
  let log: PracticeLog = {}
  for (const daysAgo of [1, 2, 3, 5]) log = addAnswer(log, { kind: 'tones', correct: true }, now - daysAgo * DAY)
  assert.equal(dayStreak(log, now), 3, 'yesterday, two and three days ago; the gap four days ago stops it')
  assert.equal(dayStreak(addAnswer(log, { kind: 'tones', correct: false }, now), now), 4)
  assert.equal(dayStreak({}, now), 0)
})

test('a period sums up, and long periods get a bar per week ending today', () => {
  let log: PracticeLog = {}
  log = addAnswer(log, { kind: 'fill-gap', correct: true, review: true }, now)
  log = addAnswer(log, { kind: 'fill-gap', correct: false }, now)
  log = addAnswer(log, { kind: 'tones', correct: true, tonePair: '3-4' }, now - 8 * DAY)
  log = addAnswer(log, { kind: 'tones', correct: true }, now - 60 * DAY)

  const month = summarize(lastDays(log, 30, now))
  assert.deepEqual(month.answers, { right: 2, wrong: 1 })
  assert.equal(month.daysPractised, 2)
  assert.equal(month.reviews, 1)
  assert.deepEqual(month.tonePairs['3-4'], { right: 1, wrong: 0 })

  const daily = activity(log, 7, now)
  assert.equal(daily.length, 7)
  assert.equal(daily[6].from, daily[6].to)
  assert.deepEqual(daily[6].answers, { right: 1, wrong: 1 })

  const weekly = activity(log, 84, now)
  assert.equal(weekly.length, 12)
  assert.equal(weekly[11].to, lastDays(log, 1, now)[0].date, 'the last week ends today')
  assert.equal(
    weekly.reduce((sum, bar) => sum + bar.answers.right + bar.answers.wrong, 0),
    4,
    'every answer lands in exactly one week',
  )
})

test('drills and tone pairs come weakest first, and tone pairs compare before with now', () => {
  const drills = drillResults({
    tones: { right: 9, wrong: 1 },
    'same-pinyin': { right: 2, wrong: 2 },
    'fill-gap': { right: 0, wrong: 0 },
  })
  assert.deepEqual(
    drills.map((drill) => drill.name),
    ['Same pinyin keys', 'Tones'],
    'unpractised drills are left out',
  )

  const trends = tonePairTrends(
    { '3-3': { right: 4, wrong: 6 }, '1-4': { right: 8, wrong: 2 }, '2-1': { right: 3, wrong: 0 } },
    { '3-3': { right: 4, wrong: 1 }, '1-4': { right: 1, wrong: 1 } },
  )
  assert.deepEqual(
    trends.map((trend) => trend.pair),
    ['3-3', '1-4', '2-1'],
    'weakest recent first; 1-4 has only two recent answers, too few to judge, so it goes last with 2-1',
  )
  const threeThree = trends.find((trend) => trend.pair === '3-3')
  assert.deepEqual(threeThree?.before, { right: 0, wrong: 5 }, 'before is everything outside the period')
})

test('retired mix-ups are counted, and big numbers shorten', () => {
  const key = mixUpKey('权利', '权力')
  let mixUps = recordMix({}, '权利', '权力', 'same-pinyin', now)
  for (let i = 0; i < 3; i++) mixUps = recordMixResult(mixUps, key, true, now)
  assert.equal(retiredMixUps(mixUps), 1)

  assert.equal(formatCount(1284), '1,284')
  assert.equal(formatCount(12_900), '12.9K')
})
