import type { View } from '../types.ts'
import styles from './Header.module.css'

interface HeaderProps {
  view: View
  onViewChange: (view: View) => void
  savedCount: number
}

const TABS: { view: View; label: string }[] = [
  { view: 'texts', label: 'Texts' },
  { view: 'words', label: 'Words' },
  { view: 'practice', label: 'Practice' },
]

export default function Header({ view, onViewChange, savedCount }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <span className={styles.brand} lang="zh">
          读书
        </span>
        <nav className={styles.nav} aria-label="Main">
          {TABS.map((tab) => (
            <button
              key={tab.view}
              type="button"
              className={styles.tab}
              aria-current={view === tab.view ? 'page' : undefined}
              onClick={() => onViewChange(tab.view)}
            >
              {tab.label}
              {tab.view === 'words' && <span className={styles.count}>{savedCount}</span>}
            </button>
          ))}
        </nav>
      </div>
    </header>
  )
}
