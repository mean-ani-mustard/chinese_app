// The numbers behind the Progress page, kept apart from the page so they can be tested.
import { RETIRE_AFTER } from './practice/mixups.ts'
import { dayKey, lastDays, sumTallies, totalAnswers } from './practiceLog.ts'
import { reviewStage, type ReviewStage } from './review.ts'
import type { DayLog, MixUps, PracticeLog, SavedWord, Tally, ToneStats } from '../types.ts'

const DAY = 86_400_000
const NONE: Tally = { right: 0, wrong: 0 }

const whole = new Intl.NumberFormat('en')
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

// In full under 10,000 (1,284), compact from there (12.9K).
export const formatCount = (value: number) => (value < 10_000 ? whole.format(value) : compact.format(value))
export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`

export const answerCount = (tally: Tally) => tally.right + tally.wrong
export const accuracyOf = (tally: Tally): number | null => (answerCount(tally) > 0 ? tally.right / answerCount(tally) : null)

// With fewer answers than this, a percentage says more about luck than about skill.
export const MIN_ANSWERS = 3
export const reliableAccuracy = (tally: Tally): number | null =>
  answerCount(tally) >= MIN_ANSWERS ? accuracyOf(tally) : null

// Lowest first; anything without enough answers to judge goes last.
const weakestFirst = (a: number | null, b: number | null) =>
  a === null || b === null ? (a === null ? (b === null ? 0 : 1) : -1) : a - b

export function stageCounts(words: readonly SavedWord[]): Record<ReviewStage, number> {
  const counts: Record<ReviewStage, number> = { new: 0, learning: 0, young: 0, mature: 0 }
  for (const saved of words) counts[reviewStage(saved.review)] += 1
  return counts
}

function startOfDay(time: number): number {
  const date = new Date(time)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export interface ForecastDay {
  date: number
  due: number
}

// Words coming due on each of the next `count` days. Today also holds new words and anything overdue.
export function forecast(words: readonly SavedWord[], count: number, now = Date.now()): ForecastDay[] {
  const today = startOfDay(now)
  const days = Array.from({ length: count }, (_, offset) => {
    const date = new Date(today)
    date.setDate(date.getDate() + offset)
    return { date: date.getTime(), due: 0 }
  })
  for (const saved of words) {
    // Rounded, because a day with a clock change is 23 or 25 hours long.
    const offset = saved.review ? Math.max(0, Math.round((startOfDay(saved.review.dueAt) - today) / DAY)) : 0
    if (offset < count) days[offset].due += 1
  }
  return days
}

const practisedOn = (log: PracticeLog, time: number) => {
  const day = log[dayKey(time)] as DayLog | undefined
  return day !== undefined && answerCount(totalAnswers(day)) > 0
}

// Days in a row with at least one answer. Today only breaks the streak once it's over, so the count
// runs up to yesterday until today's first answer.
export function dayStreak(log: PracticeLog, now = Date.now()): number {
  const date = new Date(now)
  if (!practisedOn(log, date.getTime())) date.setDate(date.getDate() - 1)
  let streak = 0
  while (practisedOn(log, date.getTime())) {
    streak += 1
    date.setDate(date.getDate() - 1)
  }
  return streak
}

export interface PracticeSummary {
  answers: Tally
  kinds: Record<string, Tally>
  tonePairs: Record<string, Tally>
  reviews: number
  newWords: number
  daysPractised: number
}

export function summarize(days: readonly DayLog[]): PracticeSummary {
  const summary: PracticeSummary = { answers: NONE, kinds: {}, tonePairs: {}, reviews: 0, newWords: 0, daysPractised: 0 }
  for (const day of days) {
    const total = totalAnswers(day)
    summary.answers = { right: summary.answers.right + total.right, wrong: summary.answers.wrong + total.wrong }
    summary.kinds = sumTallies(summary.kinds, day.kinds)
    summary.tonePairs = sumTallies(summary.tonePairs, day.tonePairs)
    summary.reviews += day.reviews
    summary.newWords += day.newWords
    if (answerCount(total) > 0) summary.daysPractised += 1
  }
  return summary
}

export interface ActivityBar {
  // First and last day the bar covers, as local dates; the same day for daily bars.
  from: string
  to: string
  answers: Tally
  reviews: number
}

// Answers over the last `days` days: a bar per day, or per week past a month so bars stay readable.
// Weeks are counted back from today, so the last bar always ends today.
export function activity(log: PracticeLog, days: number, now = Date.now()): ActivityBar[] {
  const list = lastDays(log, days, now)
  const size = days > 31 ? 7 : 1
  const bars: ActivityBar[] = []
  for (let end = list.length; end > 0; end -= size) {
    const chunk = list.slice(Math.max(0, end - size), end)
    const summary = summarize(chunk)
    bars.unshift({ from: chunk[0].date, to: chunk[chunk.length - 1].date, answers: summary.answers, reviews: summary.reviews })
  }
  return bars
}

export interface DrillResult {
  kind: string
  name: string
  tally: Tally
}

export const DRILL_NAMES: Record<string, string> = {
  'word-meaning': 'Word → meaning',
  'meaning-word': 'Meaning → word',
  'fill-gap': 'Fill the gap',
  'word-pinyin': 'Word → pinyin',
  'shared-parts': 'Characters sharing parts',
  'shared-character': 'Words sharing a character',
  'same-pinyin': 'Same pinyin keys',
  tones: 'Tones',
  'mix-up': 'Mix-ups',
}

// Weakest first, since that's where practice pays off most.
export function drillResults(kinds: Record<string, Tally>): DrillResult[] {
  return Object.entries(kinds)
    .filter(([, tally]) => answerCount(tally) > 0)
    .map(([kind, tally]) => ({ kind, name: DRILL_NAMES[kind] ?? kind, tally }))
    .sort(
      (a, b) =>
        weakestFirst(reliableAccuracy(a.tally), reliableAccuracy(b.tally)) || answerCount(b.tally) - answerCount(a.tally),
    )
}

export interface TonePairTrend {
  pair: string
  before: Tally
  recent: Tally
}

// Each tone pair before the chosen period and during it. The tone stats hold every result ever,
// so "before" is everything except the period. Weakest recent pairs come first; pairs with too few
// recent answers to judge go last, weakest before first.
export function tonePairTrends(toneStats: ToneStats, recent: Record<string, Tally>): TonePairTrend[] {
  const pairs = new Set([...Object.keys(toneStats), ...Object.keys(recent)])
  return [...pairs]
    .map((pair) => {
      const all = (toneStats[pair] as Tally | undefined) ?? NONE
      const period = (recent[pair] as Tally | undefined) ?? NONE
      const before = { right: Math.max(0, all.right - period.right), wrong: Math.max(0, all.wrong - period.wrong) }
      return { pair, before, recent: period }
    })
    .filter((trend) => answerCount(trend.before) + answerCount(trend.recent) > 0)
    .sort(
      (a, b) =>
        weakestFirst(reliableAccuracy(a.recent), reliableAccuracy(b.recent)) ||
        weakestFirst(reliableAccuracy(a.before), reliableAccuracy(b.before)) ||
        a.pair.localeCompare(b.pair),
    )
}

export const retiredMixUps = (mixUps: MixUps) => Object.values(mixUps).filter((pair) => pair.streak >= RETIRE_AFTER).length
