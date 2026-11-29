import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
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
      <p className={styles.label}>{question.label}</p>
      <h2 className={styles.instruction}>{question.instruction}</h2>

      <div className={styles.prompt}>
        {prompt.keys && (
          <p className={styles.keys}>
            You type <kbd>{prompt.keys}</kbd>
          </p>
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
            {correct ? 'Correct' : `Not quite. The answer is ${answerText ?? question.target}.`}
          </p>
          {question.note && <p className={styles.note}>{question.note}</p>}
          <Comparison rows={question.comparison} />
          {afterAnswer ? (
            afterAnswer(correct)
          ) : (
            <button ref={nextRef} type="button" className="btn btn-primary" onClick={onNext}>
              {isLast ? 'See results' : 'Next'}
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
  const [input, setInput] = useState('')
  const [hint, setHint] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (answered) return
    if (!input.trim()) {
      setHint('Type the pinyin first.')
      return
    }
    const verdict = checkPinyin(input, question.accepted)
    if (verdict === 'no-tones') {
      setHint('Add the tones: numbers like xue2xi2, or marks like xuéxí.')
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
          setHint('')
        }}
        autoFocus
        readOnly={answered}
        placeholder="xue2xi2"
        aria-label="Pinyin with tones"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      {!answered && (
        <button type="submit" className="btn btn-primary">
          Check
        </button>
      )}
      {hint && (
        <p className={styles.inputHint} role="alert">
          {hint}
        </p>
      )}
    </form>
  )
}

const TONES = [
  { tone: 1, mark: 'ā', name: '1st tone, high and level' },
  { tone: 2, mark: 'á', name: '2nd tone, rising' },
  { tone: 3, mark: 'ǎ', name: '3rd tone, dipping' },
  { tone: 4, mark: 'à', name: '4th tone, falling' },
  { tone: 5, mark: 'a', name: 'Neutral tone' },
]

function ToneAnswer({ question, answered, onAnswer }: AnswerProps<ToneQuestion>) {
  const [picks, setPicks] = useState<(number | null)[]>(() => question.syllables.map(() => null))
  const [hint, setHint] = useState('')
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
    setHint('')
  }

  const check = () => {
    if (picks.some((value) => value === null)) {
      setHint('Pick a tone for every syllable.')
      return
    }
    onAnswer(picks.every((value, i) => value === question.tones[i]))
  }

  return (
    <div className={styles.toneAnswer}>
      {listening && (
        <button type="button" className="btn" onClick={() => speakChinese(question.speak ?? '')}>
          ▶ Play again
        </button>
      )}
      {question.syllables.map((syllable, s) => (
        <div key={s} className={styles.toneRow}>
          <span className={styles.syllable} lang="zh">
            {listening && !answered ? s + 1 : syllable}
          </span>
          <div className={styles.toneButtons} role="group" aria-label={`Tone of syllable ${s + 1}`}>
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
                aria-label={name}
                title={name}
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
          Check
        </button>
      )}
      {hint && (
        <p className={styles.inputHint} role="alert">
          {hint}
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
          <span className={styles.compareText} lang="zh">
            {row.text}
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
