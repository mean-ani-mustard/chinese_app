import { useEffect, useRef, useState } from 'react'
import QuestionCard from './QuestionCard.tsx'
import type { PoolWord, PracticeContext } from '../../lib/practice/context.ts'
import { reviewQuestion } from '../../lib/practice/session.ts'
import type { Question } from '../../lib/practice/types.ts'
import {
  formatInterval,
  nextIntervals,
  reviewWord,
  type ReviewGrade,
  type ReviewState,
  type Scheduler,
} from '../../lib/review.ts'
import styles from './Practice.module.css'

// A word due back within this window (after "Again", say) returns later in the same session.
const COMES_BACK_IN_SESSION = 30 * 60_000
const MAX_APPEARANCES = 3

export interface ReviewAnswer {
  review: true
  newWord: boolean
}

type States = ReadonlyMap<string, ReviewState | undefined>

interface Turn {
  position: number
  word: string
  question: Question
  isNew: boolean
}

// The question for the word at `position`. A word that can't make any question is skipped, so one
// odd word doesn't end the session early.
function turnAt(queue: readonly string[], position: number, targets: PoolWord[], ctx: PracticeContext, states: States): Turn | null {
  for (let index = position; index < queue.length; index++) {
    const target = targets.find((item) => item.word === queue[index])
    const question = target && reviewQuestion(target, ctx, index)
    if (question) return { position: index, word: queue[index], question, isNew: !states.get(queue[index]) }
  }
  return null
}

interface ReviewSessionProps {
  targets: PoolWord[]
  states: States
  ctx: PracticeContext
  scheduler: Scheduler
  moreDue: number
  onReviewed: (word: string, state: ReviewState) => void
  onAnswer: (question: Question, correct: boolean, chosen: string | undefined, review: ReviewAnswer) => void
  onMore: () => void
  onExit: () => void
}

export default function ReviewSession({
  targets,
  states: initialStates,
  ctx,
  scheduler,
  moreDue,
  onReviewed,
  onAnswer,
  onMore,
  onExit,
}: ReviewSessionProps) {
  const [queue, setQueue] = useState(() => targets.map((target) => target.word))
  // The session's own copy of each word's state, so a word that comes back uses its latest one.
  const [states, setStates] = useState<States>(() => new Map(initialStates))
  const [turn, setTurn] = useState(() => turnAt(queue, 0, targets, ctx, states))
  const [results, setResults] = useState({ right: 0, total: 0 })
  // After a right answer: when it was given and how long each rating would send the word away. The
  // rating is then recorded at that same moment, so it schedules exactly what its button showed.
  const [rating, setRating] = useState<{ at: number; intervals: Record<ReviewGrade, number> } | null>(null)
  // After a wrong answer: whether the word comes back in this session, or when.
  const [againNote, setAgainNote] = useState('')

  if (!turn) {
    const reviewed = new Set(queue).size
    return (
      <section className={styles.summary}>
        <p className={styles.label}>Review</p>
        <h1 className={styles.summaryScore}>
          {reviewed} word{reviewed === 1 ? '' : 's'} reviewed
        </h1>
        <p className={styles.summaryText}>
          {results.right} of {results.total} answers right. Each word now has its next review date.
        </p>
        <div className={styles.summaryActions}>
          {moreDue > 0 && (
            <button type="button" className="btn btn-primary" onClick={onMore}>
              Review {moreDue} more
            </button>
          )}
          <button type="button" className="btn" onClick={onExit}>
            Back to Practice
          </button>
        </div>
      </section>
    )
  }

  // Grades the current word. Returns the queue and states as they now stand, for moving on in the
  // same click, before React has applied the updates.
  const grade = (choice: ReviewGrade, now: number) => {
    const next = reviewWord(scheduler, turn.word, states.get(turn.word), choice, now)
    onReviewed(turn.word, next)
    const nextStates = new Map(states).set(turn.word, next)
    const appearances = queue.filter((item) => item === turn.word).length
    const comesBack = next.dueAt - now < COMES_BACK_IN_SESSION && appearances < MAX_APPEARANCES
    const nextQueue = comesBack ? [...queue, turn.word] : queue
    setStates(nextStates)
    setQueue(nextQueue)
    return { queue: nextQueue, states: nextStates, comesBack, dueIn: next.dueAt - now }
  }

  const advance = (currentQueue: readonly string[], currentStates: States) => {
    setRating(null)
    setAgainNote('')
    setTurn(turnAt(currentQueue, turn.position + 1, targets, ctx, currentStates))
  }

  return (
    <section>
      <div className={styles.sessionBar}>
        <button type="button" className="btn btn-ghost btn-small" onClick={onExit}>
          ← End
        </button>
        <span className={styles.sessionTitle}>Review</span>
        <span className={styles.sessionProgress}>
          {turn.position + 1} of {queue.length}
          {turn.isNew && ' · new word'}
        </span>
      </div>
      <div className={styles.progressTrack} aria-hidden="true">
        <div className={styles.progressFill} style={{ width: `${(turn.position / queue.length) * 100}%` }} />
      </div>
      <QuestionCard
        key={turn.position}
        question={turn.question}
        isLast={false}
        onAnswered={(correct, chosen) => {
          onAnswer(turn.question, correct, chosen, { review: true, newWord: turn.isNew })
          setResults((current) => ({ right: current.right + (correct ? 1 : 0), total: current.total + 1 }))
          const now = Date.now()
          if (correct) {
            setRating({ at: now, intervals: nextIntervals(scheduler, turn.word, states.get(turn.word), now) })
            return
          }
          const graded = grade('again', now)
          setAgainNote(
            graded.comesBack
              ? "Counted as Again: you'll see it again in this session."
              : `Counted as Again: it's back in ${formatInterval(graded.dueIn)}.`,
          )
        }}
        onNext={() => advance(queue, states)}
        afterAnswer={(correct) =>
          correct && rating ? (
            <RatingButtons
              intervals={rating.intervals}
              onRate={(choice) => {
                const graded = grade(choice, rating.at)
                advance(graded.queue, graded.states)
              }}
            />
          ) : (
            <div className={styles.ratings}>
              <span className={styles.ratingsLabel}>{againNote}</span>
              <NextButton onClick={() => advance(queue, states)} />
            </div>
          )
        }
      />
    </section>
  )
}

function NextButton({ onClick }: { onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <button ref={ref} type="button" className="btn btn-primary" onClick={onClick}>
      Next
    </button>
  )
}

const RATINGS: { grade: Exclude<ReviewGrade, 'again'>; label: string; key: string }[] = [
  { grade: 'hard', label: 'Hard', key: '1' },
  { grade: 'good', label: 'Good', key: '2' },
  { grade: 'easy', label: 'Easy', key: '3' },
]

function RatingButtons({ intervals, onRate }: { intervals: Record<ReviewGrade, number>; onRate: (grade: ReviewGrade) => void }) {
  const goodRef = useRef<HTMLButtonElement>(null)
  const onRateRef = useRef(onRate)
  // One rating per word, even if a key is held down before the next word appears.
  const rated = useRef(false)

  useEffect(() => {
    onRateRef.current = onRate
  })

  const rate = (grade: ReviewGrade) => {
    if (rated.current) return
    rated.current = true
    onRateRef.current(grade)
  }

  // Good has focus, so Enter picks it; 1, 2 and 3 pick Hard, Good and Easy.
  useEffect(() => {
    goodRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      const rating = RATINGS.find((item) => item.key === event.key)
      if (rating) rate(rating.grade)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // Set up once per word; `rate` only reads refs, so it never goes stale.
  }, [])

  return (
    <div className={styles.ratings} role="group" aria-label="How well did you know it?">
      <span className={styles.ratingsLabel}>How well did you know it?</span>
      <div className={styles.ratingButtons}>
        {RATINGS.map((rating) => (
          <button
            key={rating.grade}
            ref={rating.grade === 'good' ? goodRef : undefined}
            type="button"
            className={rating.grade === 'good' ? 'btn btn-primary' : 'btn'}
            onClick={() => rate(rating.grade)}
          >
            {rating.label}
            <span className={styles.ratingInterval}>{formatInterval(intervals[rating.grade])}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
