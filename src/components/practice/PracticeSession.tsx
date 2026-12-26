import { useState } from 'react'
import QuestionCard from './QuestionCard.tsx'
import { useI18n } from '../../i18n/context.ts'
import { shuffle } from '../../lib/practice/random.ts'
import type { Question } from '../../lib/practice/types.ts'
import styles from './Practice.module.css'

interface PracticeSessionProps {
  title: string
  questions: Question[]
  onAnswer: (question: Question, correct: boolean, chosen?: string) => void
  onExit: () => void
}

export default function PracticeSession({ title, questions, onAnswer, onExit }: PracticeSessionProps) {
  const { t } = useI18n()
  const [round, setRound] = useState({ number: 1, questions })
  const [results, setResults] = useState<boolean[]>([])
  const [index, setIndex] = useState(0)
  const total = round.questions.length
  const score = results.filter(Boolean).length

  if (index >= total) {
    const missed = round.questions.filter((_, i) => !results[i])
    return (
      <section className={styles.summary}>
        <p className={styles.label}>{title}</p>
        <h1 className={styles.summaryScore}>{t('session.score', { score, total })}</h1>
        {missed.length === 0 ? (
          <p className={styles.summaryText}>{t('session.allRight')}</p>
        ) : (
          <>
            <p className={styles.summaryText}>{t('session.worthAnother')}</p>
            <ul className={styles.missedList}>
              {missed.map((question) => {
                const row = question.comparison.find((item) => item.isAnswer)
                return (
                  <li key={question.id}>
                    <span className={styles.missedWord} lang="zh">
                      {row?.text ?? question.target}
                    </span>
                    <span className={styles.comparePinyin}>{row?.pinyin}</span> {row?.meaning}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        <div className={styles.summaryActions}>
          {missed.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setRound({ number: round.number + 1, questions: shuffle(missed, Math.random) })
                setResults([])
                setIndex(0)
              }}
            >
              {t('session.practiseMissed', { count: missed.length })}
            </button>
          )}
          <button type="button" className="btn" onClick={onExit}>
            {t('session.backToPractice')}
          </button>
        </div>
      </section>
    )
  }

  const question = round.questions[index]
  return (
    <section>
      <div className={styles.sessionBar}>
        <button type="button" className="btn btn-ghost btn-small" onClick={onExit}>
          {t('session.end')}
        </button>
        <span className={styles.sessionTitle}>{title}</span>
        <span className={styles.sessionProgress}>
          {t('session.progressScore', { position: index + 1, total, score })}
        </span>
      </div>
      <div className={styles.progressTrack} aria-hidden="true">
        <div className={styles.progressFill} style={{ width: `${(index / total) * 100}%` }} />
      </div>
      <QuestionCard
        key={`${round.number}-${question.id}`}
        question={question}
        isLast={index === total - 1}
        onAnswered={(correct, chosen) => {
          setResults((current) => [...current, correct])
          onAnswer(question, correct, chosen)
        }}
        onNext={() => setIndex((current) => current + 1)}
      />
    </section>
  )
}
