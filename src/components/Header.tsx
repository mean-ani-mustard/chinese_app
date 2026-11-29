import Avatar from './Avatar.tsx'
import type { AccountState } from '../hooks/useAccount.ts'
import type { View } from '../types.ts'
import styles from './Header.module.css'

interface HeaderProps {
  view: View
  onViewChange: (view: View) => void
  savedCount: number
  dueCount: number
  account: AccountState
  onOpenAccount: () => void
}

const TABS: { view: View; label: string }[] = [
  { view: 'texts', label: 'Texts' },
  { view: 'words', label: 'Words' },
  { view: 'practice', label: 'Practice' },
]

export default function Header({ view, onViewChange, savedCount, dueCount, account, onOpenAccount }: HeaderProps) {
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
              {tab.view === 'practice' && dueCount > 0 && (
                <span className={`${styles.count} ${styles.due}`}>
                  {dueCount}
                  <span className="visually-hidden"> due for review</span>
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className={styles.account}>
          {account.status === 'signed-in' ? (
            <button
              type="button"
              className={styles.accountButton}
              aria-label={`Your account: ${account.user.displayName || account.user.email || 'signed in'}`}
              onClick={onOpenAccount}
            >
              <Avatar user={account.user} />
              <span className={styles.accountName}>
                {(account.user.displayName || account.user.email || '').split(/[\s@]/)[0]}
              </span>
            </button>
          ) : (
            <button
              type="button"
              className={styles.signIn}
              disabled={account.status === 'loading'}
              onClick={onOpenAccount}
            >
              {account.status === 'loading' ? 'Signing in…' : 'Sign in'}
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
