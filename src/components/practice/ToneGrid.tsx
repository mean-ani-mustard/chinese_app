import { useI18n } from '../../i18n/context.ts'
import { cx } from '../../lib/classNames.ts'
import type { ToneStats } from '../../types.ts'
import styles from './Practice.module.css'

const FIRST_TONES = [1, 2, 3, 4]
const SECOND_TONES = [1, 2, 3, 4, 5]

interface ToneGridProps {
  stats: ToneStats
  selected: ReadonlySet<string>
  onToggle: (pair: string) => void
  onSelect: (pairs: string[]) => void
}

// Rows are the first syllable's tone, columns the second's. Each cell shows how often you got that
// pattern right, and tapping it adds it to the focus set (none selected means every pair).
export default function ToneGrid({ stats, selected, onToggle, onSelect }: ToneGridProps) {
  const { t, percent } = useI18n()
  const toneName = (tone: number) => (tone === 5 ? t('tone.neutral') : String(tone))
  const accuracy = (pair: string) => {
    const result = stats[pair] as ToneStats[string] | undefined
    const attempts = result ? result.right + result.wrong : 0
    return result && attempts > 0 ? { ratio: result.right / attempts, attempts } : null
  }
  const weakest = Object.keys(stats)
    .filter((pair) => (accuracy(pair)?.attempts ?? 0) >= 3)
    .sort((a, b) => (accuracy(a)?.ratio ?? 0) - (accuracy(b)?.ratio ?? 0))
    .slice(0, 3)

  return (
    <div className={styles.toneGridWrap}>
      <table className={styles.toneGrid}>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">{t('toneGrid.firstSyllable')}</span>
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
                        result && result.ratio < 0.6 && styles.pairWeak,
                        result && result.ratio >= 0.85 && styles.pairStrong,
                      )}
                      aria-pressed={selected.has(pair)}
                      aria-label={
                        result
                          ? t('toneGrid.cellResult', {
                              first,
                              second: toneName(second),
                              percent: percent(result.ratio),
                              count: result.attempts,
                            })
                          : t('toneGrid.cell', { first, second: toneName(second) })
                      }
                      onClick={() => onToggle(pair)}
                    >
                      <span className={styles.pairName}>
                        {first}+{second === 5 ? '·' : second}
                      </span>
                      <span className={styles.pairStat}>{result ? percent(result.ratio) : '–'}</span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.gridActions}>
        <span>{selected.size === 0 ? t('toneGrid.allPairs') : t('toneGrid.focusing', { count: selected.size })}</span>
        {selected.size > 0 && (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onSelect([])}>
            {t('toneGrid.clear')}
          </button>
        )}
        {weakest.length > 0 && (
          <button type="button" className="btn btn-small" onClick={() => onSelect(weakest)}>
            {t('toneGrid.weakest')}
          </button>
        )}
      </div>
    </div>
  )
}
