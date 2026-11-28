import { cx } from '../lib/classNames.ts'
import type { AccountUser } from '../hooks/useAccount.ts'
import styles from './Avatar.module.css'

export default function Avatar({ user, large = false }: { user: AccountUser; large?: boolean }) {
  const initial = (user.displayName || user.email || '?').slice(0, 1).toUpperCase()
  return user.photoURL ? (
    <img className={cx(styles.avatar, large && styles.large)} src={user.photoURL} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className={cx(styles.avatar, styles.initial, large && styles.large)} aria-hidden="true">
      {initial}
    </span>
  )
}
