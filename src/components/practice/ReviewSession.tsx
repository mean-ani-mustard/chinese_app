import { useEffect, useRef, useState } from 'react'
import QuestionCard from './QuestionCard.tsx'
import { useI18n } from '../../i18n/context.ts'
import type { MessageKey } from '../../i18n/i18n.ts'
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
  // After a wrong answer: whether the word comes back in this session, or in how long.
  const [again, setAgain] = useState<{ comesBack: boolean; dueIn: number } | null>(null)
  const i18n = useI18n()
  const { t } = i18n

  if (!turn) {
    const reviewed = new Set(queue).size
    return (
      <section className={styles.summary}>
        <p className={styles.label}>{t('practice.review')}</p>
        <h1 className={styles.summaryScore}>{t('review.wordsReviewed', { count: reviewed })}</h1>
        <p className={styles.summaryText}>{t('review.summary', { right: results.right, total: results.total })}</p>
        <div className={styles.summaryActions}>
          {moreDue > 0 && (
            <button type="button" className="btn btn-primary" onClick={onMore}>
              {t('review.more', { count: moreDue })}
            </button>
          )}
          <button type="button" className="btn" onClick={onExit}>
            {t('session.backToPractice')}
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
    setAgain(null)
    setTurn(turnAt(currentQueue, turn.position + 1, targets, ctx, currentStates))
  }

  return (
    <section>
      <div className={styles.sessionBar}>
        <button type="button" className="btn btn-ghost btn-small" onClick={onExit}>
          {t('session.end')}
        </button>
        <span className={styles.sessionTitle}>{t('practice.review')}</span>
        <span className={styles.sessionProgress}>
          {t('session.progress', { position: turn.position + 1, total: queue.length })}
          {turn.isNew && ` · ${t('review.newWord')}`}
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
          setAgain({ comesBack: graded.comesBack, dueIn: graded.dueIn })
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
              <span className={styles.ratingsLabel}>
                {again &&
                  (again.comesBack
                    ? t('review.againSoon')
                    : t('review.againLater', { interval: formatInterval(again.dueIn, i18n) }))}
              </span>
              <NextButton onClick={() => advance(queue, states)} />
            </div>
          )
        }
      />
    </section>
  )
}

function NextButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n()
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <button ref={ref} type="button" className="btn btn-primary" onClick={onClick}>
      {t('common.next')}
    </button>
  )
}

const RATINGS: { grade: Exclude<ReviewGrade, 'again'>; label: MessageKey; key: string }[] = [
  { grade: 'hard', label: 'review.hard', key: '1' },
  { grade: 'good', label: 'review.good', key: '2' },
  { grade: 'easy', label: 'review.easy', key: '3' },
]

function RatingButtons({ intervals, onRate }: { intervals: Record<ReviewGrade, number>; onRate: (grade: ReviewGrade) => void }) {
  const i18n = useI18n()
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
    <div className={styles.ratings} role="group" aria-label={i18n.t('review.howWell')}>
      <span className={styles.ratingsLabel}>{i18n.t('review.howWell')}</span>
      <div className={styles.ratingButtons}>
        {RATINGS.map((rating) => (
          <button
            key={rating.grade}
            ref={rating.grade === 'good' ? goodRef : undefined}
            type="button"
            className={rating.grade === 'good' ? 'btn btn-primary' : 'btn'}
            onClick={() => rate(rating.grade)}
          >
            {i18n.t(rating.label)}
            <span className={styles.ratingInterval}>{formatInterval(intervals[rating.grade], i18n)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
