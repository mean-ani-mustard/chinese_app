import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Characters from '../writing/Characters.tsx'
import { rich, useI18n } from '../../i18n/context.ts'
import type { MessageKey } from '../../i18n/i18n.ts'
import { cx } from '../../lib/classNames.ts'
import { checkPinyin } from '../../lib/practice/pinyinAnswer.ts'
import type { ChoiceQuestion, ComparisonRow, PinyinQuestion, Question, ToneQuestion } from '../../lib/practice/types.ts'
import { speakChinese } from '../../lib/speech.ts'
import styles from './Practice.module.css'

interface QuestionCardProps {
  question: Question
  isLast: boolean
  // `chosen` is the option picked in a multiple-choice question, so mix-ups can be recorded.
  onAnswered: (correct: boolean, chosen?: string) => void
  onNext: () => void
  // Replaces the Next button once answered; reviews put their Hard / Good / Easy buttons there.
  afterAnswer?: (correct: boolean) => ReactNode
}

export default function QuestionCard({ question, isLast, onAnswered, onNext, afterAnswer }: QuestionCardProps) {
  const i18n = useI18n()
  const { t, tm } = i18n
  const [correct, setCorrect] = useState<boolean | null>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  // A ref, not state, so two clicks in quick succession can't both count before React re-renders.
  const answeredRef = useRef(false)
  const answered = correct !== null

  const answer = (isCorrect: boolean, chosen?: string) => {
    if (answeredRef.current) return
    answeredRef.current = true
    setCorrect(isCorrect)
    onAnswered(isCorrect, chosen)
  }

  // After answering, Enter goes to the next question.
  useEffect(() => {
    if (answered) nextRef.current?.focus()
  }, [answered])

  const { prompt } = question
  const answerRow = question.comparison.find((row) => row.isAnswer)
  // For pinyin and tone questions the answer is the reading, not the characters.
  const answerText = question.type === 'choice' ? answerRow?.text : answerRow?.pinyin

  return (
    <article className={styles.card}>
      <p className={styles.label}>{tm(question.label)}</p>
      <h2 className={styles.instruction}>{tm(question.instruction)}</h2>

      <div className={styles.prompt}>
        {prompt.keys && (
          <p className={styles.keys}>{rich(i18n, 'question.youType', { keys: <kbd>{prompt.keys}</kbd> })}</p>
        )}
        {prompt.chinese && (
          <p className={styles.promptChinese} lang="zh">
            {prompt.chinese}
          </p>
        )}
        {prompt.sentence && (
          <p className={styles.sentence} lang="zh">
            {prompt.sentence.before}
            <span className={cx(styles.gap, answered && styles.gapFilled)}>{answered ? question.target : '＿＿'}</span>
            {prompt.sentence.after}
          </p>
        )}
        {prompt.meaning && <p className={styles.meaning}>{prompt.meaning}</p>}
      </div>

      {question.type === 'choice' && <ChoiceAnswer question={question} answered={answered} onAnswer={answer} />}
      {question.type === 'pinyin' && <PinyinAnswer question={question} answered={answered} onAnswer={answer} />}
      {question.type === 'tones' && <ToneAnswer question={question} answered={answered} onAnswer={answer} />}

      {answered && (
        <div className={cx(styles.feedback, correct ? styles.feedbackRight : styles.feedbackWrong)}>
          <p className={styles.verdict} role="status">
            {correct ? t('question.correct') : t('question.notQuite', { answer: answerText ?? question.target })}
          </p>
          {question.note && <p className={styles.note}>{tm(question.note)}</p>}
          <Comparison rows={question.comparison} />
          {afterAnswer ? (
            afterAnswer(correct)
          ) : (
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={onNext}>
              {isLast ? t('question.seeResults') : t('common.next')}
            </button>
          )}
        </div>
      )}
    </article>
  )
}

interface AnswerProps<Q> {
  question: Q
  answered: boolean
  onAnswer: (correct: boolean, chosen?: string) => void
}

function ChoiceAnswer({ question, answered, onAnswer }: AnswerProps<ChoiceQuestion>) {
  const [chosen, setChosen] = useState<number | null>(null)
  const chosenRef = useRef<number | null>(null)

  const choose = (index: number) => {
    if (answered || chosenRef.current !== null) return
    chosenRef.current = index
    setChosen(index)
    onAnswer(index === question.answer, question.options[index].text)
  }

  // Number keys 1–4 pick an option.
  useEffect(() => {
    if (answered) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const index = Number(event.key) - 1
      if (index >= 0 && index < question.options.length) choose(index)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  return (
    <div className={styles.options}>
      {question.options.map((option, index) => (
        <button
          key={index}
          type="button"
          className={cx(
            styles.option,
            option.chinese && styles.optionChinese,
            answered && index === question.answer && styles.optionRight,
            answered && index === chosen && index !== question.answer && styles.optionWrong,
          )}
          lang={option.chinese ? 'zh' : undefined}
          disabled={answered}
          onClick={() => choose(index)}
        >
          <span className={styles.optionKey} aria-hidden="true">
            {index + 1}
          </span>
          {option.text}
        </button>
      ))}
    </div>
  )
}

function PinyinAnswer({ question, answered, onAnswer }: AnswerProps<PinyinQuestion>) {
  const { t } = useI18n()
  const [input, setInput] = useState('')
  const [hint, setHint] = useState<MessageKey | null>(null)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (answered) return
    if (!input.trim()) {
      setHint('question.typePinyinFirst')
      return
    }
    const verdict = checkPinyin(input, question.accepted)
    if (verdict === 'no-tones') {
      setHint('question.addTones')
      return
    }
    onAnswer(verdict === 'correct')
  }

  return (
    <form className={styles.pinyinForm} onSubmit={submit}>
      <input
        className={styles.pinyinInput}
        value={input}
        onChange={(event) => {
          setInput(event.target.value)
          setHint(null)
        }}
        autoFocus
        readOnly={answered}
        placeholder="xue2xi2"
        aria-label={t('question.pinyinLabel')}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      {!answered && (
        <button type="submit" className="btn btn-primary">
          {t('question.check')}
        </button>
      )}
      {hint && (
        <p className={styles.inputHint} role="alert">
          {t(hint)}
        </p>
      )}
    </form>
  )
}

const TONES: { tone: number; mark: string; name: MessageKey }[] = [
  { tone: 1, mark: 'ā', name: 'tone.1' },
  { tone: 2, mark: 'á', name: 'tone.2' },
  { tone: 3, mark: 'ǎ', name: 'tone.3' },
  { tone: 4, mark: 'à', name: 'tone.4' },
  { tone: 5, mark: 'a', name: 'tone.5' },
]

function ToneAnswer({ question, answered, onAnswer }: AnswerProps<ToneQuestion>) {
  const { t } = useI18n()
  const [picks, setPicks] = useState<(number | null)[]>(() => question.syllables.map(() => null))
  const [hint, setHint] = useState(false)
  const listening = question.speak !== undefined

  // Say the word as soon as a listening question appears, and stop if the question goes away mid-word.
  useEffect(() => {
    if (!question.speak) return
    speakChinese(question.speak)
    return () => speechSynthesis.cancel()
  }, [question.speak])

  const pick = (syllable: number, tone: number) => {
    if (answered) return
    setPicks((current) => current.map((value, i) => (i === syllable ? tone : value)))
    setHint(false)
  }

  const check = () => {
    if (picks.some((value) => value === null)) {
      setHint(true)
      return
    }
    onAnswer(picks.every((value, i) => value === question.tones[i]))
  }

  return (
    <div className={styles.toneAnswer}>
      {listening && (
        <button type="button" className="btn" onClick={() => speakChinese(question.speak ?? '')}>
          {t('question.playAgain')}
        </button>
      )}
      {question.syllables.map((syllable, s) => (
        <div key={s} className={styles.toneRow}>
          <span className={styles.syllable} lang="zh">
            {listening && !answered ? s + 1 : syllable}
          </span>
          <div className={styles.toneButtons} role="group" aria-label={t('question.toneOfSyllable', { number: s + 1 })}>
            {TONES.map(({ tone, mark, name }) => (
              <button
                key={tone}
                type="button"
                className={cx(
                  styles.toneButton,
                  answered && tone === question.tones[s] && styles.toneRight,
                  answered && picks[s] === tone && tone !== question.tones[s] && styles.toneWrong,
                )}
                aria-pressed={picks[s] === tone}
                aria-label={t(name)}
                title={t(name)}
                disabled={answered}
                onClick={() => pick(s, tone)}
              >
                <span className={styles.toneMark}>{mark}</span>
                <span className={styles.toneNumber}>{tone === 5 ? '·' : tone}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {!answered && (
        <button type="button" className="btn btn-primary" onClick={check}>
          {t('question.check')}
        </button>
      )}
      {hint && (
        <p className={styles.inputHint} role="alert">
          {t('question.pickEveryTone')}
        </p>
      )}
    </div>
  )
}

function Comparison({ rows }: { rows: ComparisonRow[] }) {
  return (
    <ul className={styles.comparison}>
      {rows.map((row) => (
        <li key={row.text} className={cx(styles.compareRow, row.isAnswer && styles.compareAnswer)}>
          <span className={styles.compareText}>
            <Characters text={row.text} />
          </span>
          <span className={styles.compareDetails}>
            <span className={styles.comparePinyin}>{row.pinyin}</span> {row.meaning}
            {row.parts && <span className={styles.compareParts}>{row.parts}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
