// The small set of charts the Progress page uses, built from plain HTML so they follow the page's
// width. Every chart has a hover and keyboard readout and a table view with the same numbers.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { cx } from '../../lib/classNames.ts'
import { useI18n } from '../../i18n/context.ts'
import styles from './Progress.module.css'

// A tap on a phone ends with the pointer "leaving", which would hide the readout at once; there the
// readout stays until you tap elsewhere.
const leftWithMouse = (event: PointerEvent) => event.pointerType === 'mouse'

// Positions and widths in CSS, which always want "87%" whatever the interface language.
const cssPercent = (ratio: number) => `${Math.round(ratio * 100)}%`

// --- Frame ---

interface ChartFigureProps {
  title: string
  caption?: ReactNode
  // The same numbers as a table, for screen readers and for reading exact values.
  table?: ReactNode
  children: ReactNode
}

export function ChartFigure({ title, caption, table, children }: ChartFigureProps) {
  const { t } = useI18n()
  const [showTable, setShowTable] = useState(false)
  const titleId = useId()
  return (
    <figure className={styles.figure} aria-labelledby={titleId}>
      <div className={styles.figureHead}>
        <h3 id={titleId} className={styles.figureTitle}>
          {title}
        </h3>
        {table && (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setShowTable((current) => !current)}>
            {showTable ? t('chart.showChart') : t('chart.showTable')}
          </button>
        )}
      </div>
      {caption && <p className={styles.figureCaption}>{caption}</p>}
      {showTable && table ? table : children}
    </figure>
  )
}

export function DataTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th key={column} scope="col" className={index > 0 ? styles.numeric : undefined}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={index} className={styles.numeric}>
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>
}

// --- Stat tiles ---

export interface Stat {
  label: string
  value: string
  detail?: string
}

export function StatTiles({ stats }: { stats: Stat[] }) {
  return (
    <dl className={styles.tiles}>
      {stats.map((stat) => (
        <div key={stat.label} className={styles.tile}>
          <dt className={styles.tileLabel}>{stat.label}</dt>
          <dd className={styles.tileValue}>{stat.value}</dd>
          {stat.detail && <dd className={styles.tileDetail}>{stat.detail}</dd>}
        </div>
      ))}
    </dl>
  )
}

// --- Readout ---

type Align = 'start' | 'center' | 'end'
const ALIGN: Record<Align, string> = { start: styles.tipStart, center: styles.tipCenter, end: styles.tipEnd }

// The value leads; what it is follows in quieter text.
function Tip({ value, lines, align, bottom }: { value: string; lines: string[]; align: Align; bottom?: string }) {
  return (
    <span className={cx(styles.tip, ALIGN[align])} style={bottom ? { bottom } : undefined}>
      <strong className={styles.tipValue}>{value}</strong>
      {lines.map((line) => (
        <span key={line} className={styles.tipLine}>
          {line}
        </span>
      ))}
    </span>
  )
}

const alignAt = (index: number, count: number): Align =>
  index < count / 4 ? 'start' : index >= (count * 3) / 4 ? 'end' : 'center'

// --- Columns ---

export interface ColumnDatum {
  id: string
  value: number
  // Shown under the column; leave it out to keep a long axis uncluttered.
  axisLabel?: string
  tipValue: string
  tipLines: string[]
}

// Round tick values (0 / 5 / 10, 0 / 20 / 40 / 60), about three steps, whole numbers only.
function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1]
  const rough = max / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(1, [1, 2, 5, 10].map((factor) => factor * power).find((size) => size >= rough) ?? 10 * power)
  const top = Math.ceil(max / step) * step
  return Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step)
}

export function ColumnChart({ data, label, height = 140 }: { data: ColumnDatum[]; label: string; height?: number }) {
  const i18n = useI18n()
  const [active, setActive] = useState<number | null>(null)
  const [spoken, setSpoken] = useState('')
  const max = Math.max(0, ...data.map((datum) => datum.value))
  const ticks = niceTicks(max)
  const top = ticks[ticks.length - 1]
  // Only the tallest column carries its number; the axis and the readout cover the rest.
  const peak = max > 0 ? data.findIndex((datum) => datum.value === max) : -1
  const heightOf = (value: number) => `${(value / top) * 100}%`

  const show = (index: number) => {
    const next = Math.max(0, Math.min(data.length - 1, index))
    setActive(next)
    setSpoken([data[next].tipValue, ...data[next].tipLines].join(', '))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active ?? data.length - 1
    const targets: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: data.length - 1 }
    if (!(event.key in targets)) return
    event.preventDefault()
    show(targets[event.key])
  }

  return (
    <div className={styles.columnChart}>
      <div className={styles.plot} style={{ height }}>
        {ticks.map((tick) => (
          <div key={tick} className={cx(styles.gridline, tick === 0 && styles.baseline)} style={{ bottom: heightOf(tick) }}>
            <span className={styles.tick}>{i18n.count(tick)}</span>
          </div>
        ))}
        <div
          className={styles.columns}
          role="group"
          aria-label={i18n.t('chart.keyboard', { label })}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onFocus={() => show(active ?? data.length - 1)}
          onBlur={() => setActive(null)}
          onPointerLeave={(event) => leftWithMouse(event) && setActive(null)}
        >
          {data.map((datum, index) => (
            <div key={datum.id} className={styles.slot} onPointerEnter={() => setActive(index)}>
              {datum.value > 0 && (
                <div
                  className={cx(styles.column, active === index && styles.columnActive)}
                  style={{ height: heightOf(datum.value) }}
                >
                  {index === peak && <span className={styles.capLabel}>{i18n.count(datum.value)}</span>}
                </div>
              )}
              {active === index && (
                <Tip
                  value={datum.tipValue}
                  lines={datum.tipLines}
                  align={alignAt(index, data.length)}
                  bottom={`calc(${heightOf(datum.value)} + 8px)`}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <div className={styles.axis} aria-hidden="true">
        {data.map((datum) => (
          <span key={datum.id} className={styles.axisSlot}>
            {datum.axisLabel && <span className={styles.axisLabel}>{datum.axisLabel}</span>}
          </span>
        ))}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {spoken}
      </p>
    </div>
  )
}

// --- One whole in parts ---

export interface Segment {
  id: string
  label: string
  value: number
  color: string
  // Text colour inside the block: white on the darker steps, near-black on the lightest.
  ink: string
}

const SEGMENT_GAP = 2

// `amount` writes a value with its unit, in the interface language ("12 words").
export function SegmentedBar({ segments, amount }: { segments: Segment[]; amount: (value: number) => string }) {
  const i18n = useI18n()
  const barRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const shown = segments.filter((segment) => segment.value > 0)
  const room = width - SEGMENT_GAP * (shown.length - 1)

  return (
    <div>
      <div ref={barRef} className={styles.segments} style={{ gap: SEGMENT_GAP }}>
        {shown.map((segment, index) => {
          const share = segment.value / total
          const percent = i18n.percent(share)
          // The share is printed only where it fits with padding on both sides (about 7.5px a
          // character at this size); otherwise the readout and the table carry it.
          const fits = share * room >= percent.length * 7.5 + 16
          return (
            <div
              key={segment.id}
              role="img"
              tabIndex={0}
              aria-label={`${segment.label}: ${amount(segment.value)}, ${percent}`}
              className={cx(styles.segment, active === segment.id && styles.segmentActive)}
              style={{ flexGrow: segment.value, background: segment.color, color: segment.ink }}
              onPointerEnter={() => setActive(segment.id)}
              onPointerLeave={(event) => leftWithMouse(event) && setActive(null)}
              onFocus={() => setActive(segment.id)}
              onBlur={() => setActive(null)}
            >
              {fits && <span className={styles.segmentLabel}>{percent}</span>}
              {active === segment.id && (
                <Tip
                  value={amount(segment.value)}
                  lines={[segment.label, i18n.t('chart.ofAll', { percent })]}
                  align={index === 0 ? 'start' : index === shown.length - 1 ? 'end' : 'center'}
                />
              )}
            </div>
          )
        })}
      </div>
      <ul className={styles.legend}>
        {segments.map((segment) => (
          <li key={segment.id} className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: segment.color }} aria-hidden="true" />
            {segment.label}
            <span className={styles.legendValue}>{i18n.count(segment.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// --- Ratios, one per row ---

export interface MeterRow {
  id: string
  name: string
  ratio: number
  figure: string
  detail: string
}

export function MeterList({ rows }: { rows: MeterRow[] }) {
  return (
    <ul className={styles.meters}>
      {rows.map((row) => (
        <li key={row.id} className={styles.meterRow}>
          <span className={styles.meterName}>{row.name}</span>
          <span className={styles.meterTrack} aria-hidden="true">
            <span className={styles.meterFill} style={{ width: cssPercent(row.ratio) }} />
          </span>
          <span className={styles.meterFigure}>
            {row.figure} <span className={styles.meterDetail}>{row.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

// --- Before and after, one per row ---

export interface DumbbellRow {
  id: string
  name: string
  // Ratios from 0 to 1; null where there's nothing to show for that period.
  before: number | null
  after: number | null
  figure: string
  // The whole row in words, for screen readers.
  description: string
}

export function Dumbbell({ rows, beforeLabel, afterLabel }: { rows: DumbbellRow[]; beforeLabel: string; afterLabel: string }) {
  const at = cssPercent
  return (
    <div>
      <ul className={styles.legend}>
        <li className={styles.legendItem}>
          <span className={cx(styles.dot, styles.dotBefore, styles.legendDot)} aria-hidden="true" />
          {beforeLabel}
        </li>
        <li className={styles.legendItem}>
          <span className={cx(styles.dot, styles.dotAfter, styles.legendDot)} aria-hidden="true" />
          {afterLabel}
        </li>
      </ul>
      <div className={cx(styles.dumbbellRow, styles.dumbbellScale)} aria-hidden="true">
        <span />
        <span className={styles.scaleTrack}>
          <span style={{ left: '0%' }}>0%</span>
          <span style={{ left: '50%' }}>50%</span>
          <span style={{ left: '100%' }}>100%</span>
        </span>
        <span />
      </div>
      <ul className={styles.dumbbellRows}>
        {rows.map((row) => (
          <li key={row.id} className={styles.dumbbellRow}>
            <span className="visually-hidden">{row.description}</span>
            <span className={styles.dumbbellName} aria-hidden="true">
              {row.name}
            </span>
            <span className={styles.dumbbellTrack} aria-hidden="true">
              {row.before !== null && row.after !== null && (
                <span
                  className={styles.dumbbellLink}
                  style={{ left: at(Math.min(row.before, row.after)), width: at(Math.abs(row.after - row.before)) }}
                />
              )}
              {row.before !== null && <span className={cx(styles.dot, styles.dotBefore)} style={{ left: at(row.before) }} />}
              {row.after !== null && <span className={cx(styles.dot, styles.dotAfter)} style={{ left: at(row.after) }} />}
            </span>
            <span className={styles.dumbbellFigure} aria-hidden="true">
              {row.figure}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
