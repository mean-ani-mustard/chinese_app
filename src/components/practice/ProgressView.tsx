import { useMemo, useState } from 'react'
import {
  ChartFigure,
  ColumnChart,
  DataTable,
  Dumbbell,
  EmptyNote,
  MeterList,
  SegmentedBar,
  StatTiles,
  type ColumnDatum,
  type Segment,
} from './charts.tsx'
import { activeMixUps, RETIRE_AFTER } from '../../lib/practice/mixups.ts'
import { lastDays } from '../../lib/practiceLog.ts'
import {
  accuracyOf,
  activity,
  answerCount,
  dayStreak,
  drillResults,
  forecast,
  formatCount,
  formatPercent,
  MIN_ANSWERS,
  reliableAccuracy,
  retiredMixUps,
  stageCounts,
  summarize,
  tonePairTrends,
} from '../../lib/progress.ts'
import type { ReviewStage } from '../../lib/review.ts'
import type { MixUps, PracticeLog, SavedWord, Tally, ToneStats } from '../../types.ts'
import styles from './Progress.module.css'

const RANGES = [
  { days: 7, label: '7 days', period: 'the last 7 days' },
  { days: 30, label: '30 days', period: 'the last 30 days' },
  { days: 84, label: '12 weeks', period: 'the last 12 weeks' },
]

// New to mature reads light to dark: an ordinal ramp, so the order shows in the colour.
const STAGES: (Omit<Segment, 'id' | 'value'> & { id: ReviewStage })[] = [
  { id: 'new', label: 'New', color: 'var(--purple-300)', ink: 'var(--ink-on-light)' },
  { id: 'learning', label: 'Learning', color: 'var(--purple-400)', ink: 'var(--ink-on-dark)' },
  { id: 'young', label: 'Young', color: 'var(--purple-500)', ink: 'var(--ink-on-dark)' },
  { id: 'mature', label: 'Mature', color: 'var(--purple-650)', ink: 'var(--ink-on-dark)' },
]

const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short' })
const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

const fromKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}
const plural = (count: number, word: string) => `${formatCount(count)} ${word}${count === 1 ? '' : 's'}`
const toneLabel = (tone: string) => (tone === '5' ? '·' : tone)
const toneWords = (tone: string) => (tone === '5' ? 'neutral' : tone)
const percentOr = (tally: Tally, fallback: string) => {
  const ratio = accuracyOf(tally)
  return ratio === null ? fallback : formatPercent(ratio)
}

// A percentage once there are enough answers to judge; until then, just how many there were.
const shareOrCount = (tally: Tally) => {
  const count = answerCount(tally)
  if (count === 0) return '–'
  if (count < MIN_ANSWERS) return count === 1 ? '1 try' : `${count} tries`
  return percentOr(tally, '–')
}

const inWords = (tally: Tally) =>
  answerCount(tally) === 0 ? 'not practised' : `${percentOr(tally, '–')} of ${plural(answerCount(tally), 'answer')}`

interface ProgressViewProps {
  savedWords: SavedWord[]
  practiceLog: PracticeLog
  toneStats: ToneStats
  mixUps: MixUps
}

export default function ProgressView({ savedWords, practiceLog, toneStats, mixUps }: ProgressViewProps) {
  const [rangeDays, setRangeDays] = useState(30)
  // Fixed when the page opens, so every number on it is counted from the same moment.
  const [now] = useState(() => Date.now())
  const range = RANGES.find((item) => item.days === rangeDays) ?? RANGES[1]

  const stages = useMemo(() => stageCounts(savedWords), [savedWords])
  const coming = useMemo(() => forecast(savedWords, 7, now), [savedWords, now])
  const streak = useMemo(() => dayStreak(practiceLog, now), [practiceLog, now])
  const summary = useMemo(() => summarize(lastDays(practiceLog, range.days, now)), [practiceLog, range.days, now])
  const bars = useMemo(() => activity(practiceLog, range.days, now), [practiceLog, range.days, now])
  const practisedToday = summarize(lastDays(practiceLog, 1, now)).daysPractised > 0
  const pairs = activeMixUps(mixUps)
  const retired = retiredMixUps(mixUps)

  // --- Your words ---

  const segments: Segment[] = STAGES.map((stage) => ({ ...stage, value: stages[stage.id] }))
  const forecastData: ColumnDatum[] = coming.map((day, index) => ({
    id: String(day.date),
    value: day.due,
    axisLabel: index === 0 ? 'Today' : weekday.format(day.date),
    tipValue: plural(day.due, 'word'),
    tipLines: [index === 0 ? 'Due today' : index === 1 ? 'Due tomorrow' : `Due ${longDay.format(day.date)}`],
  }))

  // --- Your practice ---

  const weekly = range.days > 31
  const answers = answerCount(summary.answers)
  const activityData: ColumnDatum[] = bars.map((bar, index) => {
    const fromEnd = bars.length - 1 - index
    const count = answerCount(bar.answers)
    const ratio = accuracyOf(bar.answers)
    const when = weekly
      ? `${shortDay.format(fromKey(bar.from))} – ${shortDay.format(fromKey(bar.to))}`
      : fromEnd === 0
        ? 'Today'
        : longDay.format(fromKey(bar.from))
    let axisLabel: string | undefined
    if (range.days <= 7) axisLabel = fromEnd === 0 ? 'Today' : weekday.format(fromKey(bar.from))
    else if (fromEnd % (weekly ? 4 : 7) === 0) axisLabel = fromEnd === 0 && !weekly ? 'Today' : shortDay.format(fromKey(bar.from))
    return {
      id: bar.from,
      value: count,
      axisLabel,
      tipValue: plural(count, 'answer'),
      tipLines: [
        ...(ratio === null ? [] : [`${formatPercent(ratio)} right`]),
        when,
        ...(bar.reviews > 0 ? [plural(bar.reviews, 'review')] : []),
      ],
    }
  })
  const drills = drillResults(summary.kinds)
  const trends = tonePairTrends(toneStats, summary.tonePairs)

  return (
    <div className={styles.progress}>
      <section className={styles.section} aria-labelledby="progress-words">
        <h2 id="progress-words" className={styles.sectionTitle}>
          Your words
        </h2>
        <StatTiles
          stats={[
            { label: 'Saved words', value: formatCount(savedWords.length) },
            { label: 'Due today', value: formatCount(coming[0].due), detail: `${formatCount(coming[1].due)} tomorrow` },
            {
              label: 'Learned',
              value: formatCount(stages.young + stages.mature),
              detail: `${formatCount(stages.mature)} mature`,
            },
            {
              label: 'Days in a row',
              value: formatCount(streak),
              detail: practisedToday ? 'Practised today' : streak > 0 ? 'Practise today to keep it' : 'Answer a question to start',
            },
          ]}
        />
        <div className={styles.grid}>
          <ChartFigure
            title="Where your words stand"
            caption="Young words come back within three weeks; mature ones, three weeks or more."
            table={
              savedWords.length > 0 && (
                <DataTable
                  columns={['Stage', 'Words', 'Share']}
                  rows={segments.map((segment) => [
                    segment.label,
                    formatCount(segment.value),
                    formatPercent(segment.value / savedWords.length),
                  ])}
                />
              )
            }
          >
            {savedWords.length > 0 ? (
              <SegmentedBar segments={segments} unit={['word', 'words']} />
            ) : (
              <EmptyNote>Save words while reading and they'll show up here.</EmptyNote>
            )}
          </ChartFigure>
          <ChartFigure
            title="Due in the next 7 days"
            caption="Today includes new words and anything overdue."
            table={
              savedWords.length > 0 && (
                <DataTable
                  columns={['Day', 'Words due']}
                  rows={coming.map((day, index) => [
                    index === 0 ? 'Today' : longDay.format(day.date),
                    formatCount(day.due),
                  ])}
                />
              )
            }
          >
            {savedWords.length > 0 ? (
              <ColumnChart data={forecastData} label="Words due on each of the next 7 days" height={120} />
            ) : (
              <EmptyNote>Nothing due yet.</EmptyNote>
            )}
          </ChartFigure>
        </div>
        <ChartFigure
          title="Your mix-ups"
          caption={`Words you've taken for each other. ${RETIRE_AFTER} right in a row in the mix-up drill sorts a pair out.`}
        >
          {pairs.length > 0 ? (
            <ul className={styles.mixList}>
              {pairs.slice(0, 8).map((pair) => (
                <li key={pair.words.join('|')} className={styles.mixRow}>
                  <span className={styles.mixWords}>
                    <span lang="zh">{pair.words[0]}</span>
                    <span aria-hidden="true"> ↔ </span>
                    <span className="visually-hidden"> and </span>
                    <span lang="zh">{pair.words[1]}</span>
                  </span>
                  <span className={styles.mixMisses}>
                    {formatCount(pair.misses)} miss{pair.misses === 1 ? '' : 'es'}
                  </span>
                  <span className={styles.mixStreak}>
                    <span className={styles.pips} aria-hidden="true">
                      {Array.from({ length: RETIRE_AFTER }, (_, index) => (
                        <span key={index} className={index < pair.streak ? `${styles.pip} ${styles.pipOn}` : styles.pip} />
                      ))}
                    </span>
                    {pair.streak} of {RETIRE_AFTER} in a row
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>No mix-ups yet. When you pick one word for another in a drill, the pair shows up here.</EmptyNote>
          )}
          {(retired > 0 || pairs.length > 8) && (
            <p className={styles.mixFooter}>
              {pairs.length > 8 && `${pairs.length - 8} more to practise. `}
              {retired > 0 && `${plural(retired, 'pair')} sorted out so far.`}
            </p>
          )}
        </ChartFigure>
      </section>

      <section className={styles.section} aria-labelledby="progress-practice">
        <div className={styles.sectionHead}>
          <h2 id="progress-practice" className={styles.sectionTitle}>
            Your practice
          </h2>
          <div className="segmented" role="group" aria-label="Time range for your practice">
            {RANGES.map((item) => (
              <button
                key={item.days}
                type="button"
                aria-pressed={item.days === range.days}
                onClick={() => setRangeDays(item.days)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <StatTiles
          stats={[
            { label: 'Answers', value: formatCount(answers) },
            {
              label: 'Accuracy',
              value: percentOr(summary.answers, '–'),
              detail: answers > 0 ? `${formatCount(summary.answers.right)} of ${formatCount(answers)} right` : undefined,
            },
            { label: 'Days practised', value: formatCount(summary.daysPractised), detail: `of ${range.days}` },
            { label: 'Reviews', value: formatCount(summary.reviews), detail: `${plural(summary.newWords, 'new word')}` },
          ]}
        />
        <ChartFigure
          title={weekly ? 'Answers per week' : 'Answers per day'}
          caption="Reviews and drills both count."
          table={
            answers > 0 && (
              <DataTable
                columns={[weekly ? 'Week' : 'Day', 'Answers', 'Right', 'Reviews']}
                rows={bars
                  .map((bar) => [
                    weekly ? `${shortDay.format(fromKey(bar.from))} – ${shortDay.format(fromKey(bar.to))}` : longDay.format(fromKey(bar.from)),
                    formatCount(answerCount(bar.answers)),
                    percentOr(bar.answers, '–'),
                    formatCount(bar.reviews),
                  ])
                  .reverse()}
              />
            )
          }
        >
          {answers > 0 ? (
            <ColumnChart data={activityData} label={`Answers per ${weekly ? 'week' : 'day'} in ${range.period}`} />
          ) : (
            <EmptyNote>No practice in {range.period}.</EmptyNote>
          )}
        </ChartFigure>
        <ChartFigure title="Accuracy by drill" caption="Weakest first. Each review counts toward the drill it used.">
          {drills.length > 0 ? (
            <MeterList
              rows={drills.map((drill) => ({
                id: drill.kind,
                name: drill.name,
                ratio: accuracyOf(drill.tally) ?? 0,
                figure: percentOr(drill.tally, '–'),
                detail: `of ${formatCount(answerCount(drill.tally))}`,
              }))}
            />
          ) : (
            <EmptyNote>Answer a few questions and your accuracy for each drill shows here.</EmptyNote>
          )}
        </ChartFigure>
        <ChartFigure
          title="Tone pairs, before and now"
          caption={`Two-syllable tone patterns: everything before ${range.period}, then ${range.period}. Weakest first; with fewer than ${MIN_ANSWERS} answers you see the count instead.`}
        >
          {trends.length > 0 ? (
            <Dumbbell
              beforeLabel="Before"
              afterLabel={range.period.replace('the last', 'Last')}
              rows={trends.map((trend) => {
                const [first, second] = trend.pair.split('-')
                return {
                  id: trend.pair,
                  name: `${toneLabel(first)} + ${toneLabel(second)}`,
                  before: reliableAccuracy(trend.before),
                  after: reliableAccuracy(trend.recent),
                  figure: `${shareOrCount(trend.before)} → ${shareOrCount(trend.recent)}`,
                  description: `Tones ${toneWords(first)} and ${toneWords(second)}: ${inWords(trend.before)} before, ${inWords(trend.recent)} in ${range.period}.`,
                }
              })}
            />
          ) : (
            <EmptyNote>Practise two-syllable tones and each pattern shows here, before and now.</EmptyNote>
          )}
        </ChartFigure>
      </section>
    </div>
  )
}
