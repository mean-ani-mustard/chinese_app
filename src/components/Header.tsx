import type { View } from '../types.ts'
import styles from './Header.module.css'

interface HeaderProps {
  view: View
  onViewChange: (view: View) => void
  savedCount: number
}

export default function Header({ view, onViewChange, savedCount }: HeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <span className={styles.brand} lang="zh">
          读书
        </span>
        <nav className={styles.nav} aria-label="Main">
          <button
            type="button"
            className={styles.tab}
            aria-current={view === 'read' ? 'page' : undefined}
            onClick={() => onViewChange('read')}
          >
            Read
          </button>
          <button
            type="button"
            className={styles.tab}
            aria-current={view === 'saved' ? 'page' : undefined}
            onClick={() => onViewChange('saved')}
          >
            Saved words
            <span className={styles.count}>{savedCount}</span>
          </button>
        </nav>
      </div>
    </header>
  )
}
