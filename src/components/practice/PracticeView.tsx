import { useEffect, useMemo, useState } from 'react'
import PracticeSession from './PracticeSession.tsx'
import ToneGrid from './ToneGrid.tsx'
import { useChineseVoice } from '../../hooks/useChineseVoice.ts'
import { loadCharacters, type CharacterData } from '../../lib/characters.ts'
import type { Dictionary } from '../../lib/dictionary.ts'
import {
  COMMON_BANDS,
  commonWordPool,
  savedWordPool,
  type PoolWord,
  type PracticeContext,
} from '../../lib/practice/context.ts'
import { samePinyinQuestion, sharedCharacterQuestion, sharedPartsQuestion } from '../../lib/practice/lookalikes.ts'
import { fillGapQuestion, meaningWordQuestion, wordMeaningQuestion, wordPinyinQuestion } from '../../lib/practice/quiz.ts'
import { buildQuestions } from '../../lib/practice/session.ts'
import { pairKey, toneQuestion, type ToneMode } from '../../lib/practice/tones.ts'
import type { LookalikeKind, Question, QuizKind } from '../../lib/practice/types.ts'
import type { Folder, SavedWord, ToneStats } from '../../types.ts'
import styles from './Practice.module.css'

type Make = (target: PoolWord, ctx: PracticeContext) => Question | null
type Card = 'lookalikes' | 'quiz' | 'tones'

const LOOKALIKE_TYPES: { kind: LookalikeKind; label: string; example: string; make: Make }[] = [
  { kind: 'shared-parts', label: 'Characters sharing parts', example: '请 情 清 晴', make: sharedPartsQuestion },
  { kind: 'shared-character', label: 'Words sharing a character', example: '发现 发展 发明', make: sharedCharacterQuestion },
  { kind: 'same-pinyin', label: 'Same pinyin keys', example: '权利 权力', make: samePinyinQuestion },
]

const QUIZ_TYPES: { kind: QuizKind; label: string; make: Make }[] = [
  { kind: 'word-meaning', label: 'Word → meaning', make: wordMeaningQuestion },
  { kind: 'meaning-word', label: 'Meaning → word', make: meaningWordQuestion },
  { kind: 'fill-gap', label: 'Fill the gap', make: fillGapQuestion },
  { kind: 'word-pinyin', label: 'Word → pinyin', make: wordPinyinQuestion },
]

const LENGTHS = [10, 20, 30]

interface PracticeViewProps {
  dictionary: Dictionary
  savedWords: SavedWord[]
  folders: Folder[]
  toneStats: ToneStats
  initialFolderId: string | null
  onTonePair: (pair: string, correct: boolean) => void
}

function toggled<T>(set: ReadonlySet<T>, item: T): Set<T> {
  const next = new Set(set)
  if (next.has(item)) next.delete(item)
  else next.add(item)
  return next
}

export default function PracticeView({
  dictionary,
  savedWords,
  folders,
  toneStats,
  initialFolderId,
  onTonePair,
}: PracticeViewProps) {
  const [source, setSource] = useState(() =>
    initialFolderId ? `saved:${initialFolderId}` : savedWords.length >= 5 ? 'saved:all' : 'common:0',
  )
  const [length, setLength] = useState(10)
  const [lookalikeKinds, setLookalikeKinds] = useState(() => new Set(LOOKALIKE_TYPES.map((type) => type.kind)))
  const [quizKinds, setQuizKinds] = useState(() => new Set(QUIZ_TYPES.map((type) => type.kind)))
  const [toneMode, setToneMode] = useState<ToneMode>('see')
  const [pairsOnly, setPairsOnly] = useState(false)
  const [focusPairs, setFocusPairs] = useState<Set<string>>(() => new Set())
  const [session, setSession] = useState<{ title: string; questions: Question[] } | null>(null)
  const [message, setMessage] = useState<{ card: Card; text: string } | null>(null)
  const [characters, setCharacters] = useState<CharacterData | null>(null)
  const voice = useChineseVoice()

  // The character-parts data is only needed here, so it loads when Practice opens.
  useEffect(() => {
    let active = true
    loadCharacters().then(
      (data) => {
        if (active) setCharacters(data)
      },
      () => {},
    )
    return () => {
      active = false
    }
  }, [])

  const pool = useMemo(() => {
    const [kind, value] = source.split(':')
    if (kind === 'common') return commonWordPool(dictionary, Number(value))
    const words = value === 'all' ? savedWords : savedWords.filter((saved) => saved.folderIds.includes(value))
    return savedWordPool(words, dictionary)
  }, [source, savedWords, dictionary])

  const start = (card: Card, title: string, makes: Make[]) => {
    if (makes.length === 0) {
      setMessage({ card, text: 'Choose at least one kind first.' })
      return
    }
    const ctx: PracticeContext = { dictionary, characters, random: Math.random, pool }
    const questions = buildQuestions(
      pool,
      makes.map((make) => (target: PoolWord) => make(target, ctx)),
      length,
      Math.random,
    )
    if (questions.length === 0) {
      setMessage({
        card,
        text:
          pool.length === 0
            ? 'There are no words here yet. Save words while reading, or choose common words above.'
            : "These words can't make this kind of question. Try another kind, or common words.",
      })
      return
    }
    setMessage(null)
    setSession({ title, questions })
  }

  if (session) {
    return (
      <PracticeSession
        title={session.title}
        questions={session.questions}
        onAnswer={(question, correct) => {
          if (question.type === 'tones' && question.tones.length === 2) onTonePair(pairKey(question.tones), correct)
        }}
        onExit={() => setSession(null)}
      />
    )
  }

  const cardMessage = (card: Card) =>
    message?.card === card && (
      <p className={styles.cardMessage} role="alert">
        {message.text}
      </p>
    )

  return (
    <section>
      <h1 className={styles.pageTitle}>Practice</h1>

      <div className={styles.settings}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Words from</span>
          <select
            className={styles.select}
            value={source}
            onChange={(event) => {
              setSource(event.target.value)
              setMessage(null)
            }}
          >
            <optgroup label="Your words">
              <option value="saved:all">All saved words ({savedWords.length})</option>
              {folders.map((folder) => (
                <option key={folder.id} value={`saved:${folder.id}`}>
                  {folder.name} ({savedWords.filter((saved) => saved.folderIds.includes(folder.id)).length})
                </option>
              ))}
            </optgroup>
            <optgroup label="Common words">
              {COMMON_BANDS.map((band, index) => (
                <option key={band.label} value={`common:${index}`}>
                  {band.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Questions</span>
          <select className={styles.select} value={length} onChange={(event) => setLength(Number(event.target.value))}>
            {LENGTHS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.cards}>
        <section className={styles.drillCard} aria-labelledby="lookalikes-title">
          <h2 id="lookalikes-title" className={styles.cardTitle}>
            Look-alikes
          </h2>
          <p className={styles.cardText}>Tell apart words and characters that look or sound alike.</p>
          <fieldset className={styles.checks}>
            <legend className="visually-hidden">Kinds of look-alikes</legend>
            {LOOKALIKE_TYPES.map((type) => (
              <label key={type.kind} className={styles.check}>
                <input
                  type="checkbox"
                  checked={lookalikeKinds.has(type.kind)}
                  onChange={() => setLookalikeKinds((current) => toggled(current, type.kind))}
                />
                <span>
                  {type.label}{' '}
                  <span className={styles.example} lang="zh">
                    {type.example}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          {lookalikeKinds.has('shared-parts') && !characters && (
            <p className={styles.cardHint}>Loading character parts…</p>
          )}
          {cardMessage('lookalikes')}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              start(
                'lookalikes',
                'Look-alikes',
                LOOKALIKE_TYPES.filter((type) => lookalikeKinds.has(type.kind)).map((type) => type.make),
              )
            }
          >
            Start
          </button>
        </section>

        <section className={styles.drillCard} aria-labelledby="quiz-title">
          <h2 id="quiz-title" className={styles.cardTitle}>
            Quiz
          </h2>
          <p className={styles.cardText}>Mixed questions on meaning, usage and pinyin.</p>
          <fieldset className={styles.checks}>
            <legend className="visually-hidden">Question types</legend>
            {QUIZ_TYPES.map((type) => (
              <label key={type.kind} className={styles.check}>
                <input
                  type="checkbox"
                  checked={quizKinds.has(type.kind)}
                  onChange={() => setQuizKinds((current) => toggled(current, type.kind))}
                />
                <span>{type.label}</span>
              </label>
            ))}
          </fieldset>
          {source.startsWith('common') && quizKinds.has('fill-gap') && (
            <p className={styles.cardHint}>Fill the gap uses the sentences you saved, so it skips common words.</p>
          )}
          {cardMessage('quiz')}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              start('quiz', 'Quiz', QUIZ_TYPES.filter((type) => quizKinds.has(type.kind)).map((type) => type.make))
            }
          >
            Start
          </button>
        </section>

        <section className={styles.drillCard} aria-labelledby="tones-title">
          <h2 id="tones-title" className={styles.cardTitle}>
            Tones
          </h2>
          <p className={styles.cardText}>Pick the tone of each syllable, from the characters or by ear.</p>
          <div className="segmented" role="group" aria-label="How to practise tones">
            <button type="button" aria-pressed={toneMode === 'see'} onClick={() => setToneMode('see')}>
              See it
            </button>
            <button type="button" aria-pressed={toneMode === 'hear'} onClick={() => setToneMode('hear')}>
              Hear it
            </button>
          </div>
          {toneMode === 'hear' && voice === false && (
            <p className={styles.cardHint}>
              This computer has no Chinese voice. On a Mac, add one in System Settings → Accessibility → Spoken Content
              → System voice → Manage voices.
            </p>
          )}
          <label className={styles.check}>
            <input type="checkbox" checked={pairsOnly} onChange={(event) => setPairsOnly(event.target.checked)} />
            <span>Two-syllable tone pairs only</span>
          </label>
          {pairsOnly && (
            <ToneGrid
              stats={toneStats}
              selected={focusPairs}
              onToggle={(pair) => setFocusPairs((current) => toggled(current, pair))}
              onSelect={(pairs) => setFocusPairs(new Set(pairs))}
            />
          )}
          {cardMessage('tones')}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (toneMode === 'hear' && voice === false) {
                setMessage({ card: 'tones', text: 'Listening needs a Chinese voice. Use See it for now.' })
                return
              }
              const options = { mode: toneMode, pairsOnly, pairs: focusPairs }
              start('tones', pairsOnly ? 'Tone pairs' : 'Tones', [(target, ctx) => toneQuestion(target, ctx, options)])
            }}
          >
            Start
          </button>
        </section>
      </div>
    </section>
  )
}
