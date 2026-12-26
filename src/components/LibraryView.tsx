import { useState } from 'react'
import { useI18n } from '../i18n/context.ts'
import type { LibraryText } from '../types.ts'
import styles from './LibraryView.module.css'

interface LibraryViewProps {
  texts: LibraryText[]
  onOpen: (id: string) => void
  onAdd: () => void
  onDelete: (id: string) => void
}

const countCharacters = (text: string) => text.match(/\p{Script=Han}/gu)?.length ?? 0

export default function LibraryView({ texts, onOpen, onAdd, onDelete }: LibraryViewProps) {
  const { t, date } = useI18n()
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  if (texts.length === 0) {
    return (
      <section className={styles.empty}>
        <h1 className={styles.title}>{t('library.title')}</h1>
        <p className={styles.emptyText}>{t('library.emptyText')}</p>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          {t('library.add')}
        </button>
      </section>
    )
  }

  const recentFirst = [...texts].sort((a, b) => b.openedAt - a.openedAt)

  return (
    <section>
      <div className={styles.heading}>
        <h1 className={styles.title}>
          {t('library.title')} <span className={styles.count}>{texts.length}</span>
        </h1>
        <button type="button" className="btn btn-primary" onClick={onAdd}>
          {t('library.add')}
        </button>
      </div>
      <ul className={styles.list}>
        {recentFirst.map((text) => (
          <li key={text.id} className={styles.row}>
            <button type="button" className={styles.open} onClick={() => onOpen(text.id)}>
              <span className={styles.textTitle} lang="zh">
                {text.title}
              </span>
              <span className={styles.preview} lang="zh">
                {text.content.replace(/\s+/g, ' ').slice(0, 80)}
              </span>
              <span className={styles.meta}>
                {t('library.meta', {
                  count: countCharacters(text.content),
                  date: date(text.createdAt, 'dayMonthYear'),
                })}
              </span>
            </button>
            {confirmingId === text.id ? (
              <div className={styles.confirm}>
                <span>{t('library.confirmDelete')}</span>
                <button type="button" className="btn btn-small btn-accent" onClick={() => onDelete(text.id)}>
                  {t('common.delete')}
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setConfirmingId(null)}>
                  {t('common.keep')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-small btn-ghost"
                aria-label={t('library.deleteLabel', { title: text.title })}
                onClick={() => setConfirmingId(text.id)}
              >
                {t('common.delete')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
