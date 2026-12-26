import Avatar from './Avatar.tsx'
import type { AccountState } from '../hooks/useAccount.ts'
import { useI18n } from '../i18n/context.ts'
import { LANGUAGES, type Language, type MessageKey } from '../i18n/i18n.ts'
import { accountsAvailable } from '../lib/firebaseConfig.ts'
import type { View } from '../types.ts'
import styles from './Header.module.css'

interface HeaderProps {
  view: View
  onViewChange: (view: View) => void
  savedCount: number
  dueCount: number
  account: AccountState
  onOpenAccount: () => void
  onLanguageChange: (language: Language) => void
}

const TABS: { view: View; label: MessageKey }[] = [
  { view: 'texts', label: 'nav.texts' },
  { view: 'words', label: 'nav.words' },
  { view: 'practice', label: 'nav.practice' },
]

// Short enough to fit beside the account button on a phone.
const SHORT_NAMES: Record<Language, string> = { en: 'EN', ka: 'ქა' }

export default function Header({
  view,
  onViewChange,
  savedCount,
  dueCount,
  account,
  onOpenAccount,
  onLanguageChange,
}: HeaderProps) {
  const { t, language } = useI18n()
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <span className={styles.brand} lang="zh">
          读书
        </span>
        <nav className={styles.nav} aria-label={t('nav.label')}>
          {TABS.map((tab) => (
            <button
              key={tab.view}
              type="button"
              className={styles.tab}
              aria-current={view === tab.view ? 'page' : undefined}
              onClick={() => onViewChange(tab.view)}
            >
              {t(tab.label)}
              {tab.view === 'words' && <span className={styles.count}>{savedCount}</span>}
              {tab.view === 'practice' && dueCount > 0 && (
                <span className={`${styles.count} ${styles.due}`}>
                  {dueCount}
                  <span className="visually-hidden"> {t('nav.due')}</span>
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className={styles.account}>
          <div className={styles.languages} role="group" aria-label={t('language.label')}>
            {LANGUAGES.map((option) => (
              <button
                key={option.id}
                type="button"
                lang={option.id}
                aria-pressed={language === option.id}
                aria-label={option.name}
                title={option.name}
                onClick={() => onLanguageChange(option.id)}
              >
                {SHORT_NAMES[option.id]}
              </button>
            ))}
          </div>
          {account.status === 'signed-in' ? (
            <button
              type="button"
              className={styles.accountButton}
              aria-label={t('account.buttonLabel', {
                name: account.user.displayName || account.user.email || t('account.signedInFallback'),
              })}
              onClick={onOpenAccount}
            >
              <Avatar user={account.user} />
              <span className={styles.accountName}>
                {(account.user.displayName || account.user.email || '').split(/[\s@]/)[0]}
              </span>
            </button>
          ) : (
            accountsAvailable && (
              <button
                type="button"
                className={styles.signIn}
                disabled={account.status === 'loading'}
                onClick={onOpenAccount}
              >
                {account.status === 'loading' ? t('account.signingIn') : t('account.signIn')}
              </button>
            )
          )}
        </div>
      </div>
    </header>
  )
}
