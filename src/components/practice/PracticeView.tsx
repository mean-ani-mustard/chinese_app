import { useEffect, useMemo, useState } from 'react'
import PracticeSession from './PracticeSession.tsx'
import ProgressView from './ProgressView.tsx'
import ReviewSession, { type ReviewAnswer } from './ReviewSession.tsx'
import ToneGrid from './ToneGrid.tsx'
import { useChineseVoice } from '../../hooks/useChineseVoice.ts'
import { useNow } from '../../hooks/useNow.ts'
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
import { activeMixUps, mixUpQuestion } from '../../lib/practice/mixups.ts'
import { fillGapQuestion, meaningWordQuestion, wordMeaningQuestion, wordPinyinQuestion } from '../../lib/practice/quiz.ts'
import { buildQuestions } from '../../lib/practice/session.ts'
import { toneQuestion, type ToneMode } from '../../lib/practice/tones.ts'
import type { LookalikeKind, Question, QuizKind } from '../../lib/practice/types.ts'
import { formatInterval, isDue, loadScheduler, type ReviewState, type Scheduler } from '../../lib/review.ts'
import type { Folder, MixUps, PracticeLog, SavedWord, ToneStats } from '../../types.ts'
import styles from './Practice.module.css'

type Make = (target: PoolWord, ctx: PracticeContext) => Question | null
type Card = 'review' | 'mixups' | 'lookalikes' | 'quiz' | 'tones'
type Session =
  | { type: 'drill'; title: string; questions: Question[] }
  | { type: 'review'; targets: PoolWord[]; states: Map<string, ReviewState | undefined>; moreDue: number; round: number }

// Words still being learned come first, then reviews by how overdue they are, then new words in
// the order they were saved.
function inReviewOrder(words: SavedWord[]): SavedWord[] {
  const group = (word: SavedWord) => (!word.review ? 2 : word.review.state === 2 ? 1 : 0)
  return [...words].sort(
    (a, b) =>
      group(a) - group(b) ||
      (a.review && b.review ? a.review.dueAt - b.review.dueAt : a.savedAt - b.savedAt),
  )
}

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
const REVIEW_ROUND = 20

interface PracticeViewProps {
  dictionary: Dictionary
  savedWords: SavedWord[]
  folders: Folder[]
  toneStats: ToneStats
  practiceLog: PracticeLog
  mixUps: MixUps
  initialFolderId: string | null
  onAnswer: (question: Question, correct: boolean, chosen?: string, review?: ReviewAnswer) => void
  onReviewed: (word: string, state: ReviewState) => void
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
  practiceLog,
  mixUps,
  initialFolderId,
  onAnswer,
  onReviewed,
}: PracticeViewProps) {
  const [tab, setTab] = useState<'practice' | 'progress'>('practice')
  const [scheduler, setScheduler] = useState<Scheduler | null>(null)
  const [source, setSource] = useState(() =>
    initialFolderId ? `saved:${initialFolderId}` : savedWords.length >= 5 ? 'saved:all' : 'common:0',
  )
  const [length, setLength] = useState(10)
  const [lookalikeKinds, setLookalikeKinds] = useState(() => new Set(LOOKALIKE_TYPES.map((type) => type.kind)))
  const [quizKinds, setQuizKinds] = useState(() => new Set(QUIZ_TYPES.map((type) => type.kind)))
  const [toneMode, setToneMode] = useState<ToneMode>('see')
  const [pairsOnly, setPairsOnly] = useState(false)
  const [focusPairs, setFocusPairs] = useState<Set<string>>(() => new Set())
  const [session, setSession] = useState<Session | null>(null)
  const [message, setMessage] = useState<{ card: Card; text: string } | null>(null)
  const [characters, setCharacters] = useState<CharacterData | null>(null)
  const voice = useChineseVoice()
  const now = useNow()

  // The character-parts data and the review scheduler are only needed here, so they load when
  // Practice opens.
  useEffect(() => {
    let active = true
    loadCharacters().then(
      (data) => {
        if (active) setCharacters(data)
      },
      () => {},
    )
    loadScheduler().then(
      (loaded) => {
        if (active) setScheduler(loaded)
      },
      () => {},
    )
    return () => {
      active = false
    }
  }, [])

  const savedPool = useMemo(() => savedWordPool(savedWords, dictionary), [savedWords, dictionary])
  const dueWords = useMemo(
    () => inReviewOrder(savedWords.filter((saved) => isDue(saved.review, now))),
    [savedWords, now],
  )
  const nextDue = useMemo(() => {
    const upcoming = savedWords.flatMap((saved) => (saved.review && !isDue(saved.review, now) ? [saved.review.dueAt] : []))
    return upcoming.length > 0 ? Math.min(...upcoming) : null
  }, [savedWords, now])
  const pairs = useMemo(() => activeMixUps(mixUps), [mixUps])

  const startReview = (round: number) => {
    if (!scheduler) return
    const batch = dueWords.slice(0, REVIEW_ROUND)
    setSession({
      type: 'review',
      targets: savedWordPool(batch, dictionary),
      states: new Map(batch.map((saved) => [saved.word, saved.review])),
      moreDue: dueWords.length - batch.length,
      round,
    })
  }

  const startMixUps = () => {
    const ctx: PracticeContext = { dictionary, characters, random: Math.random, pool: savedPool }
    const sentences = new Map(savedWords.map((saved) => [saved.word, saved.sentence]))
    const questions = pairs
      .slice(0, REVIEW_ROUND)
      .flatMap((pair) => mixUpQuestion(pair, ctx, sentences, Math.random() < 0.5) ?? [])
      .map((question, index) => ({ ...question, id: String(index) }))
    if (questions.length === 0) return
    setSession({ type: 'drill', title: 'Your mix-ups', questions })
  }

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
    setSession({ type: 'drill', title, questions })
  }

  if (session?.type === 'review' && scheduler) {
    return (
      <ReviewSession
        key={session.round}
        targets={session.targets}
        states={session.states}
        ctx={{ dictionary, characters, random: Math.random, pool: savedPool }}
        scheduler={scheduler}
        moreDue={session.moreDue}
        onReviewed={onReviewed}
        onAnswer={onAnswer}
        onMore={() => startReview(session.round + 1)}
        onExit={() => setSession(null)}
      />
    )
  }

  if (session?.type === 'drill') {
    return (
      <PracticeSession
        title={session.title}
        questions={session.questions}
        onAnswer={onAnswer}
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

  const heading = (
    <div className={styles.pageHeading}>
      <h1 className={styles.pageTitle}>Practice</h1>
      <div className="segmented" role="group" aria-label="Practice or progress">
        <button type="button" aria-pressed={tab === 'practice'} onClick={() => setTab('practice')}>
          Practice
        </button>
        <button type="button" aria-pressed={tab === 'progress'} onClick={() => setTab('progress')}>
          Progress
        </button>
      </div>
    </div>
  )

  if (tab === 'progress') {
    return (
      <section>
        {heading}
        <ProgressView savedWords={savedWords} practiceLog={practiceLog} toneStats={toneStats} mixUps={mixUps} />
      </section>
    )
  }

  return (
    <section>
      {heading}

      <div className={styles.featured}>
        <section className={styles.drillCard} aria-labelledby="review-title">
          <h2 id="review-title" className={styles.cardTitle}>
            Review
          </h2>
          {dueWords.length > 0 ? (
            <p className={styles.dueCount}>
              <span className={styles.dueNumber}>{dueWords.length}</span> word{dueWords.length === 1 ? '' : 's'} due
            </p>
          ) : (
            <p className={styles.cardText}>
              {savedWords.length === 0
                ? 'Words you save while reading join your review straight away.'
                : nextDue
                  ? `All caught up. Next review in ${formatInterval(nextDue - now)}.`
                  : 'All caught up.'}
            </p>
          )}
          <p className={styles.cardText}>Each word comes back just before you'd forget it, as one of your drills.</p>
          {dueWords.length > 0 && (
            <button type="button" className="btn btn-primary" disabled={!scheduler} onClick={() => startReview(1)}>
              {scheduler ? `Review ${Math.min(dueWords.length, REVIEW_ROUND)}` : 'Loading…'}
            </button>
          )}
        </section>

        <section className={styles.drillCard} aria-labelledby="mixups-title">
          <h2 id="mixups-title" className={styles.cardTitle}>
            Your mix-ups
          </h2>
          {pairs.length > 0 ? (
            <>
              <ul className={styles.pairList}>
                {pairs.slice(0, 3).map((pair) => (
                  <li key={pair.words.join('|')}>
                    <span lang="zh">{pair.words[0]}</span>
                    <span aria-hidden="true"> ↔ </span>
                    <span className="visually-hidden"> and </span>
                    <span lang="zh">{pair.words[1]}</span>
                    <span className={styles.pairMisses}>
                      {pair.misses} miss{pair.misses === 1 ? '' : 'es'}
                    </span>
                  </li>
                ))}
              </ul>
              <p className={styles.cardText}>
                {pairs.length} pair{pairs.length === 1 ? '' : 's'} to sort out. Three right in a row retires a pair.
              </p>
              <button type="button" className="btn btn-primary" onClick={startMixUps}>
                Practise mix-ups
              </button>
            </>
          ) : (
            <p className={styles.cardText}>
              When you take one word for another in any drill, the pair is kept here to practise head to head.
            </p>
          )}
        </section>
      </div>

      <h2 className={styles.sectionTitle}>Drills</h2>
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
