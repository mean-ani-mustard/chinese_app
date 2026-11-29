import type { DayLog, PracticeLog, Tally } from '../types.ts'

// The local calendar date, so "today" matches the learner's day rather than UTC.
export function dayKey(time = Date.now()): string {
  const date = new Date(time)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const emptyDay = (date: string): DayLog => ({ date, kinds: {}, tonePairs: {}, reviews: 0, newWords: 0 })

const add = (tally: Tally | undefined, correct: boolean): Tally => ({
  right: (tally?.right ?? 0) + (correct ? 1 : 0),
  wrong: (tally?.wrong ?? 0) + (correct ? 0 : 1),
})

export interface AnswerRecord {
  kind: string
  correct: boolean
  tonePair?: string
  review?: boolean
  newWord?: boolean
}

// Only today's entry becomes a new object; the other days keep their identity, so an account saves
// just the one day that changed.
export function addAnswer(log: PracticeLog, answer: AnswerRecord, time = Date.now()): PracticeLog {
  const key = dayKey(time)
  const day = (log[key] as DayLog | undefined) ?? emptyDay(key)
  const next: DayLog = {
    ...day,
    kinds: { ...day.kinds, [answer.kind]: add(day.kinds[answer.kind], answer.correct) },
  }
  if (answer.tonePair) next.tonePairs = { ...day.tonePairs, [answer.tonePair]: add(day.tonePairs[answer.tonePair], answer.correct) }
  if (answer.review) next.reviews = day.reviews + 1
  if (answer.newWord) next.newWords = day.newWords + 1
  return { ...log, [key]: next }
}

export function sumTallies(a: Record<string, Tally>, b: Record<string, Tally>): Record<string, Tally> {
  const sum: Record<string, Tally> = { ...a }
  for (const [name, tally] of Object.entries(b)) {
    sum[name] = { right: (sum[name]?.right ?? 0) + tally.right, wrong: (sum[name]?.wrong ?? 0) + tally.wrong }
  }
  return sum
}

// For moving a device's log into an account: the same day on both sides adds up.
export function mergeLogs(a: PracticeLog, b: PracticeLog): PracticeLog {
  const merged: PracticeLog = { ...a }
  for (const [key, day] of Object.entries(b)) {
    const other = merged[key] as DayLog | undefined
    merged[key] = other
      ? {
          date: key,
          kinds: sumTallies(other.kinds, day.kinds),
          tonePairs: sumTallies(other.tonePairs, day.tonePairs),
          reviews: other.reviews + day.reviews,
          newWords: other.newWords + day.newWords,
        }
      : day
  }
  return merged
}

// The last `count` days, oldest first, including days with no practice.
export function lastDays(log: PracticeLog, count: number, now = Date.now()): DayLog[] {
  const days: DayLog[] = []
  for (let offset = count - 1; offset >= 0; offset--) {
    const date = new Date(now)
    date.setDate(date.getDate() - offset)
    const key = dayKey(date.getTime())
    days.push((log[key] as DayLog | undefined) ?? emptyDay(key))
  }
  return days
}

export function totalAnswers(day: DayLog): Tally {
  return Object.values(day.kinds).reduce((sum, tally) => ({ right: sum.right + tally.right, wrong: sum.wrong + tally.wrong }), {
    right: 0,
    wrong: 0,
  })
}
