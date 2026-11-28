import { cx } from '../../lib/classNames.ts'
import type { ToneStats } from '../../types.ts'
import styles from './Practice.module.css'

const FIRST_TONES = [1, 2, 3, 4]
const SECOND_TONES = [1, 2, 3, 4, 5]
const toneName = (tone: number) => (tone === 5 ? 'neutral' : String(tone))

interface ToneGridProps {
  stats: ToneStats
  selected: ReadonlySet<string>
  onToggle: (pair: string) => void
  onSelect: (pairs: string[]) => void
}

// Rows are the first syllable's tone, columns the second's. Each cell shows how often you got that
// pattern right, and tapping it adds it to the focus set (none selected means every pair).
export default function ToneGrid({ stats, selected, onToggle, onSelect }: ToneGridProps) {
  const accuracy = (pair: string) => {
    const result = stats[pair] as ToneStats[string] | undefined
    const attempts = result ? result.right + result.wrong : 0
    return result && attempts > 0 ? { percent: Math.round((result.right / attempts) * 100), attempts } : null
  }
  const weakest = Object.keys(stats)
    .filter((pair) => (accuracy(pair)?.attempts ?? 0) >= 3)
    .sort((a, b) => (accuracy(a)?.percent ?? 0) - (accuracy(b)?.percent ?? 0))
    .slice(0, 3)

  return (
    <div className={styles.toneGridWrap}>
      <table className={styles.toneGrid}>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">First syllable</span>
            </th>
            {SECOND_TONES.map((tone) => (
              <th key={tone} scope="col">
                + {tone === 5 ? '·' : tone}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FIRST_TONES.map((first) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {SECOND_TONES.map((second) => {
                const pair = `${first}-${second}`
                const result = accuracy(pair)
                return (
                  <td key={pair}>
                    <button
                      type="button"
                      className={cx(
                        styles.pairCell,
                        result && result.percent < 60 && styles.pairWeak,
                        result && result.percent >= 85 && styles.pairStrong,
                      )}
                      aria-pressed={selected.has(pair)}
                      aria-label={`Tones ${first} and ${toneName(second)}${result ? `, ${result.percent}% right in ${result.attempts} tries` : ''}`}
                      onClick={() => onToggle(pair)}
                    >
                      <span className={styles.pairName}>
                        {first}+{second === 5 ? '·' : second}
                      </span>
                      <span className={styles.pairStat}>{result ? `${result.percent}%` : '–'}</span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.gridActions}>
        <span>{selected.size === 0 ? 'Practising all pairs' : `Focusing on ${selected.size} pair${selected.size > 1 ? 's' : ''}`}</span>
        {selected.size > 0 && (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onSelect([])}>
            Clear
          </button>
        )}
        {weakest.length > 0 && (
          <button type="button" className="btn btn-small" onClick={() => onSelect(weakest)}>
            My weakest pairs
          </button>
        )}
      </div>
    </div>
  )
}
