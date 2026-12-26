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
import { useI18n } from '../../i18n/context.ts'
import type { I18n, MessageKey } from '../../i18n/i18n.ts'
import { activeMixUps, RETIRE_AFTER } from '../../lib/practice/mixups.ts'
import { lastDays } from '../../lib/practiceLog.ts'
import {
  accuracyOf,
  activity,
  answerCount,
  dayStreak,
  drillResults,
  forecast,
  MIN_ANSWERS,
  reliableAccuracy,
  retiredMixUps,
  stageCounts,
  summarize,
  tonePairTrends,
  type ActivityBar,
} from '../../lib/progress.ts'
import type { ReviewStage } from '../../lib/review.ts'
import type { MixUps, PracticeLog, SavedWord, Tally, ToneStats } from '../../types.ts'
import styles from './Progress.module.css'

// `period` goes inside a sentence and `recent` stands alone; Georgian words the two differently.
const RANGES: { days: number; label: MessageKey; period: MessageKey; recent: MessageKey }[] = [
  { days: 7, label: 'progress.range7', period: 'progress.period7', recent: 'progress.recent7' },
  { days: 30, label: 'progress.range30', period: 'progress.period30', recent: 'progress.recent30' },
  { days: 84, label: 'progress.range84', period: 'progress.period84', recent: 'progress.recent84' },
]

// New to mature reads light to dark: an ordinal ramp, so the order shows in the colour.
const STAGES: { id: ReviewStage; label: MessageKey; color: string; ink: string }[] = [
  { id: 'new', label: 'stage.new', color: 'var(--purple-300)', ink: 'var(--ink-on-light)' },
  { id: 'learning', label: 'stage.learning', color: 'var(--purple-400)', ink: 'var(--ink-on-dark)' },
  { id: 'young', label: 'stage.young', color: 'var(--purple-500)', ink: 'var(--ink-on-dark)' },
  { id: 'mature', label: 'stage.mature', color: 'var(--purple-650)', ink: 'var(--ink-on-dark)' },
]

const fromKey = (key: string) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}
const toneLabel = (tone: string) => (tone === '5' ? '·' : tone)
const toneWords = ({ t }: I18n, tone: string) => (tone === '5' ? t('tone.neutral') : tone)
const percentOr = ({ percent }: I18n, tally: Tally, fallback: string) => {
  const ratio = accuracyOf(tally)
  return ratio === null ? fallback : percent(ratio)
}

// A percentage once there are enough answers to judge; until then, just how many there were.
const shareOrCount = (i18n: I18n, tally: Tally) => {
  const count = answerCount(tally)
  if (count === 0) return '–'
  return count < MIN_ANSWERS ? i18n.t('unit.try', { count }) : percentOr(i18n, tally, '–')
}

const inWords = (i18n: I18n, tally: Tally) =>
  answerCount(tally) === 0
    ? i18n.t('progress.notPractised')
    : i18n.t('progress.ofAnswers', {
        percent: percentOr(i18n, tally, '–'),
        answers: i18n.t('unit.answer', { count: answerCount(tally) }),
      })

// A drill recorded under a kind this version doesn't know shows as it was stored.
const drillName = (i18n: I18n, kind: string) => {
  const key = `kind.${kind}`
  return i18n.has(key) ? i18n.t(key) : kind
}

interface ProgressViewProps {
  savedWords: SavedWord[]
  practiceLog: PracticeLog
  toneStats: ToneStats
  mixUps: MixUps
}

export default function ProgressView({ savedWords, practiceLog, toneStats, mixUps }: ProgressViewProps) {
  const i18n = useI18n()
  const { t } = i18n
  const [rangeDays, setRangeDays] = useState(30)
  // Fixed when the page opens, so every number on it is counted from the same moment.
  const [now] = useState(() => Date.now())
  const range = RANGES.find((item) => item.days === rangeDays) ?? RANGES[1]
  const { days } = range
  const period = t(range.period)

  const stages = useMemo(() => stageCounts(savedWords), [savedWords])
  const coming = useMemo(() => forecast(savedWords, 7, now), [savedWords, now])
  const streak = useMemo(() => dayStreak(practiceLog, now), [practiceLog, now])
  const summary = useMemo(() => summarize(lastDays(practiceLog, days, now)), [practiceLog, days, now])
  const bars = useMemo(() => activity(practiceLog, days, now), [practiceLog, days, now])
  const practisedToday = summarize(lastDays(practiceLog, 1, now)).daysPractised > 0
  const pairs = activeMixUps(mixUps)
  const retired = retiredMixUps(mixUps)

  // --- Your words ---

  const segments: Segment[] = STAGES.map((stage) => ({ ...stage, label: t(stage.label), value: stages[stage.id] }))
  const forecastData: ColumnDatum[] = coming.map((day, index) => ({
    id: String(day.date),
    value: day.due,
    axisLabel: index === 0 ? t('progress.today') : i18n.date(day.date, 'weekday'),
    tipValue: t('unit.word', { count: day.due }),
    tipLines: [
      index === 0
        ? t('progress.dueToday')
        : index === 1
          ? t('progress.dueTomorrow')
          : t('progress.dueOn', { date: i18n.date(day.date, 'fullDay') }),
    ],
  }))

  // --- Your practice ---

  const weekly = days > 31
  const answers = answerCount(summary.answers)
  const weekLabel = (bar: ActivityBar) =>
    `${i18n.date(fromKey(bar.from), 'dayMonth')} – ${i18n.date(fromKey(bar.to), 'dayMonth')}`
  const activityData: ColumnDatum[] = bars.map((bar, index) => {
    const fromEnd = bars.length - 1 - index
    const count = answerCount(bar.answers)
    const ratio = accuracyOf(bar.answers)
    const when = weekly
      ? weekLabel(bar)
      : fromEnd === 0
        ? t('progress.today')
        : i18n.date(fromKey(bar.from), 'fullDay')
    let axisLabel: string | undefined
    if (days <= 7) axisLabel = fromEnd === 0 ? t('progress.today') : i18n.date(fromKey(bar.from), 'weekday')
    else if (fromEnd % (weekly ? 4 : 7) === 0)
      axisLabel = fromEnd === 0 && !weekly ? t('progress.today') : i18n.date(fromKey(bar.from), 'dayMonth')
    return {
      id: bar.from,
      value: count,
      axisLabel,
      tipValue: t('unit.answer', { count }),
      tipLines: [
        ...(ratio === null ? [] : [t('progress.right', { percent: i18n.percent(ratio) })]),
        when,
        ...(bar.reviews > 0 ? [t('unit.review', { count: bar.reviews })] : []),
      ],
    }
  })
  const drills = drillResults(summary.kinds)
  const trends = tonePairTrends(toneStats, summary.tonePairs)

  return (
    <div className={styles.progress}>
      <section className={styles.section} aria-labelledby="progress-words">
        <h2 id="progress-words" className={styles.sectionTitle}>
          {t('progress.yourWords')}
        </h2>
        <StatTiles
          stats={[
            { label: t('progress.savedWords'), value: i18n.count(savedWords.length) },
            {
              label: t('progress.dueToday'),
              value: i18n.count(coming[0].due),
              detail: t('progress.tomorrow', { count: coming[1].due }),
            },
            {
              label: t('progress.learned'),
              value: i18n.count(stages.young + stages.mature),
              detail: t('progress.mature', { count: stages.mature }),
            },
            {
              label: t('progress.streak'),
              value: i18n.count(streak),
              detail: practisedToday
                ? t('progress.practisedToday')
                : streak > 0
                  ? t('progress.keepStreak')
                  : t('progress.startStreak'),
            },
          ]}
        />
        <div className={styles.grid}>
          <ChartFigure
            title={t('progress.standTitle')}
            caption={t('progress.standCaption')}
            table={
              savedWords.length > 0 && (
                <DataTable
                  columns={[t('progress.colStage'), t('progress.colWords'), t('progress.colShare')]}
                  rows={segments.map((segment) => [
                    segment.label,
                    i18n.count(segment.value),
                    i18n.percent(segment.value / savedWords.length),
                  ])}
                />
              )
            }
          >
            {savedWords.length > 0 ? (
              <SegmentedBar segments={segments} amount={(count) => t('unit.word', { count })} />
            ) : (
              <EmptyNote>{t('progress.standEmpty')}</EmptyNote>
            )}
          </ChartFigure>
          <ChartFigure
            title={t('progress.dueTitle')}
            caption={t('progress.dueCaption')}
            table={
              savedWords.length > 0 && (
                <DataTable
                  columns={[t('progress.colDay'), t('progress.colWordsDue')]}
                  rows={coming.map((day, index) => [
                    index === 0 ? t('progress.today') : i18n.date(day.date, 'fullDay'),
                    i18n.count(day.due),
                  ])}
                />
              )
            }
          >
            {savedWords.length > 0 ? (
              <ColumnChart data={forecastData} label={t('progress.dueChart')} height={120} />
            ) : (
              <EmptyNote>{t('progress.dueEmpty')}</EmptyNote>
            )}
          </ChartFigure>
        </div>
        <ChartFigure
          title={t('practice.mixUps')}
          caption={t('progress.mixCaption', { count: RETIRE_AFTER })}
        >
          {pairs.length > 0 ? (
            <ul className={styles.mixList}>
              {pairs.slice(0, 8).map((pair) => (
                <li key={pair.words.join('|')} className={styles.mixRow}>
                  <span className={styles.mixWords}>
                    <span lang="zh">{pair.words[0]}</span>
                    <span aria-hidden="true"> ↔ </span>
                    <span className="visually-hidden"> {t('common.and')} </span>
                    <span lang="zh">{pair.words[1]}</span>
                  </span>
                  <span className={styles.mixMisses}>{t('practice.misses', { count: pair.misses })}</span>
                  <span className={styles.mixStreak}>
                    <span className={styles.pips} aria-hidden="true">
                      {Array.from({ length: RETIRE_AFTER }, (_, index) => (
                        <span key={index} className={index < pair.streak ? `${styles.pip} ${styles.pipOn}` : styles.pip} />
                      ))}
                    </span>
                    {t('progress.inARow', { streak: pair.streak, total: RETIRE_AFTER })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>{t('progress.mixEmpty')}</EmptyNote>
          )}
          {(retired > 0 || pairs.length > 8) && (
            <p className={styles.mixFooter}>
              {pairs.length > 8 && `${t('progress.moreToPractise', { count: pairs.length - 8 })} `}
              {retired > 0 && t('progress.sortedOut', { pairs: t('unit.pair', { count: retired }) })}
            </p>
          )}
        </ChartFigure>
      </section>

      <section className={styles.section} aria-labelledby="progress-practice">
        <div className={styles.sectionHead}>
          <h2 id="progress-practice" className={styles.sectionTitle}>
            {t('progress.yourPractice')}
          </h2>
          <div className="segmented" role="group" aria-label={t('progress.rangeLabel')}>
            {RANGES.map((item) => (
              <button
                key={item.days}
                type="button"
                aria-pressed={item.days === days}
                onClick={() => setRangeDays(item.days)}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
        </div>
        <StatTiles
          stats={[
            { label: t('progress.answers'), value: i18n.count(answers) },
            {
              label: t('progress.accuracy'),
              value: percentOr(i18n, summary.answers, '–'),
              detail: answers > 0 ? t('progress.rightOf', { right: summary.answers.right, total: answers }) : undefined,
            },
            {
              label: t('progress.daysPractised'),
              value: i18n.count(summary.daysPractised),
              detail: t('common.ofCount', { count: days }),
            },
            {
              label: t('progress.reviews'),
              value: i18n.count(summary.reviews),
              detail: t('unit.newWord', { count: summary.newWords }),
            },
          ]}
        />
        <ChartFigure
          title={weekly ? t('progress.perWeek') : t('progress.perDay')}
          caption={t('progress.answersCaption')}
          table={
            answers > 0 && (
              <DataTable
                columns={[
                  weekly ? t('progress.colWeek') : t('progress.colDay'),
                  t('progress.colAnswers'),
                  t('progress.colRight'),
                  t('progress.colReviews'),
                ]}
                rows={bars
                  .map((bar) => [
                    weekly ? weekLabel(bar) : i18n.date(fromKey(bar.from), 'fullDay'),
                    i18n.count(answerCount(bar.answers)),
                    percentOr(i18n, bar.answers, '–'),
                    i18n.count(bar.reviews),
                  ])
                  .reverse()}
              />
            )
          }
        >
          {answers > 0 ? (
            <ColumnChart data={activityData} label={t(weekly ? 'progress.perWeekIn' : 'progress.perDayIn', { period })} />
          ) : (
            <EmptyNote>{t('progress.noPractice', { period })}</EmptyNote>
          )}
        </ChartFigure>
        <ChartFigure title={t('progress.accuracyTitle')} caption={t('progress.accuracyCaption')}>
          {drills.length > 0 ? (
            <MeterList
              rows={drills.map((drill) => ({
                id: drill.kind,
                name: drillName(i18n, drill.kind),
                ratio: accuracyOf(drill.tally) ?? 0,
                figure: percentOr(i18n, drill.tally, '–'),
                detail: t('common.ofCount', { count: answerCount(drill.tally) }),
              }))}
            />
          ) : (
            <EmptyNote>{t('progress.accuracyEmpty')}</EmptyNote>
          )}
        </ChartFigure>
        <ChartFigure
          title={t('progress.toneTitle')}
          caption={t('progress.toneCaption', { period, recent: t(range.recent), min: MIN_ANSWERS })}
        >
          {trends.length > 0 ? (
            <Dumbbell
              beforeLabel={t('progress.before')}
              afterLabel={t(range.recent)}
              rows={trends.map((trend) => {
                const [first, second] = trend.pair.split('-')
                return {
                  id: trend.pair,
                  name: `${toneLabel(first)} + ${toneLabel(second)}`,
                  before: reliableAccuracy(trend.before),
                  after: reliableAccuracy(trend.recent),
                  figure: `${shareOrCount(i18n, trend.before)} → ${shareOrCount(i18n, trend.recent)}`,
                  description: t('progress.toneDescription', {
                    first: toneWords(i18n, first),
                    second: toneWords(i18n, second),
                    beforeResult: inWords(i18n, trend.before),
                    recentResult: inWords(i18n, trend.recent),
                    period,
                  }),
                }
              })}
            />
          ) : (
            <EmptyNote>{t('progress.toneEmpty')}</EmptyNote>
          )}
        </ChartFigure>
      </section>
    </div>
  )
}
