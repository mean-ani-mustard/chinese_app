// Spaced repetition with FSRS (via ts-fsrs, the scheduler Anki uses): each saved word carries a
// review state, and every review moves its next due date further out the better you know it.
import { DefaultScheduler, Rating, State } from 'ts-fsrs'
import type { I18n, IntervalUnit } from '../i18n/i18n.ts'

// Pinned to FSRS-7, the default model; without the type argument TypeScript would mix in FSRS-6,
// whose cards lack FSRS-7's second, short-term stability.
export type Scheduler = Awaited<ReturnType<typeof DefaultScheduler<'FSRS-7'>>>
type Card = ReturnType<Scheduler['newCard']>

// A card as stored with a saved word. Dates become millisecond timestamps so the same shape works
// in IndexedDB and in Firestore.
export type ReviewState = Omit<Card, 'dueAt' | 'lastReviewAt'> & { dueAt: number; lastReviewAt: number | null }

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy'
const RATINGS = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const
const GRADES = Object.keys(RATINGS) as ReviewGrade[]

let scheduler: Promise<Scheduler> | null = null
// Fuzzing spreads due dates by a day or two, so words saved together don't all come back together.
export const loadScheduler = () => (scheduler ??= DefaultScheduler({ version: 'FSRS-7', enableFuzz: true }))

const toStored = (card: Card): ReviewState => ({
  ...card,
  dueAt: card.dueAt.getTime(),
  lastReviewAt: card.lastReviewAt ? card.lastReviewAt.getTime() : null,
})

const fromStored = (state: ReviewState): Card =>
  ({
    ...state,
    dueAt: new Date(state.dueAt),
    lastReviewAt: state.lastReviewAt === null ? null : new Date(state.lastReviewAt),
  }) as Card

// A new word's card id is the word itself. Fuzzing seeds its randomness from the card id, so the
// intervals shown on the rating buttons are exactly what a rating then schedules, even at a word's
// first review, before it has a stored card. (A random id would differ between the two.)
const cardFor = (scheduler: Scheduler, word: string, state: ReviewState | undefined, at: Date): Card =>
  state ? fromStored(state) : scheduler.newCard({ now: at, cardId: word })

export function reviewWord(
  scheduler: Scheduler,
  word: string,
  state: ReviewState | undefined,
  grade: ReviewGrade,
  now = Date.now(),
): ReviewState {
  const at = new Date(now)
  return toStored(scheduler.review({ card: cardFor(scheduler, word, state, at), grade: RATINGS[grade], now: at }).card)
}

// How long until the word comes back for each grade, in milliseconds.
export function nextIntervals(
  scheduler: Scheduler,
  word: string,
  state: ReviewState | undefined,
  now = Date.now(),
): Record<ReviewGrade, number> {
  const at = new Date(now)
  const intervals = { again: 0, hard: 0, good: 0, easy: 0 }
  for (const item of scheduler.preview({ card: cardFor(scheduler, word, state, at), now: at })) {
    const grade = GRADES.find((key) => RATINGS[key] === item.grade)
    if (grade) intervals[grade] = item.card.dueAt.getTime() - now
  }
  return intervals
}

function endOfDay(now: number): number {
  const date = new Date(now)
  date.setHours(23, 59, 59, 999)
  return date.getTime()
}

// New words are due at once. Words still being learned come back at their exact time; words in
// review are due any time on the day they're scheduled for.
export function isDue(state: ReviewState | undefined, now = Date.now()): boolean {
  if (!state) return true
  if (state.state === State.Review) return state.dueAt <= endOfDay(now)
  return state.dueAt <= now
}

export type ReviewStage = 'new' | 'learning' | 'young' | 'mature'

// "Mature" follows Anki's convention: the word is next due three weeks or more out.
export function reviewStage(state: ReviewState | undefined): ReviewStage {
  if (!state || state.state === State.New) return 'new'
  if (state.state !== State.Review) return 'learning'
  return state.scheduledDays >= 21 ? 'mature' : 'young'
}

const DAY = 86_400_000

// How long until a review, in the largest unit that reads naturally: 5 minutes, 3 hours, 4 days,
// 2 months, 1.5 years. The interface language writes it out (see formatInterval).
export function intervalOf(ms: number): { value: number; unit: IntervalUnit } {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes < 60) return { value: minutes, unit: 'minute' }
  const hours = Math.round(minutes / 60)
  if (hours < 24) return { value: hours, unit: 'hour' }
  const days = Math.round(ms / DAY)
  if (days < 31) return { value: days, unit: 'day' }
  const months = Math.round(days / 30)
  if (months < 12) return { value: months, unit: 'month' }
  return { value: Math.round((days / 365) * 10) / 10, unit: 'year' }
}

export function formatInterval(ms: number, i18n: Pick<I18n, 'duration'>): string {
  const { value, unit } = intervalOf(ms)
  return i18n.duration(value, unit)
}
