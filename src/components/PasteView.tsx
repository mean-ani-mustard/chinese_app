import { useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/context.ts'
import type { MessageKey } from '../i18n/i18n.ts'
import styles from './PasteView.module.css'

const SAMPLE_TITLE = '读书之乐'
const SAMPLE_TEXT = `读书之乐，不在于记住多少知识，而在于与古人对话。每当夜深人静，翻开一本旧书，仿佛推开一扇通往另一个世界的门。

书中的人物早已不在，他们的喜怒哀乐却依然鲜活。字里行间，藏着一个时代的呼吸。`

// Each text is stored as one Firestore document, and those are capped at 1 MiB. A Chinese character
// takes 3 bytes in UTF-8, so this allows about 300,000 characters.
const MAX_TEXT_BYTES = 900_000

interface PasteViewProps {
  heading: string
  initialTitle: string
  initialText: string
  onSubmit: (title: string, text: string) => void
  onCancel: () => void
}

// Without a title, use the start of the first line: "第一章 风起" or "读书之乐，不在于记住多少知…".
function titleFrom(text: string): string {
  const firstLine = text.trim().split(/\r?\n/)[0].trim()
  const characters = Array.from(firstLine)
  return characters.length > 16 ? `${characters.slice(0, 16).join('')}…` : firstLine
}

export default function PasteView({ heading, initialTitle, initialText, onSubmit, onCancel }: PasteViewProps) {
  const [title, setTitle] = useState(initialTitle)
  const [draft, setDraft] = useState(initialText)
  const { t } = useI18n()
  const [error, setError] = useState<MessageKey | null>(null)

  const updateDraft = (value: string) => {
    setDraft(value)
    setError(null)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim()) {
      setError('paste.errorEmpty')
      return
    }
    if (new TextEncoder().encode(draft).length > MAX_TEXT_BYTES) {
      setError('paste.errorTooLong')
      return
    }
    onSubmit(title.trim() || titleFrom(draft), draft)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <h1 className={styles.title}>{heading}</h1>
      <p className={styles.hint}>{t('paste.hint')}</p>
      <input
        className={styles.titleInput}
        lang="zh"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={t('paste.titlePlaceholder')}
        aria-label={t('paste.titleLabel')}
      />
      <textarea
        className={styles.textarea}
        lang="zh"
        value={draft}
        onChange={(event) => updateDraft(event.target.value)}
        placeholder="粘贴中文文章、小说章节或字幕"
        aria-label={t('paste.textLabel')}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'paste-error' : undefined}
      />
      {error && (
        <p id="paste-error" className={styles.error} role="alert">
          {t(error)}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="btn btn-primary">
          {t('paste.submit')}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setTitle(SAMPLE_TITLE)
            updateDraft(SAMPLE_TEXT)
          }}
        >
          {t('paste.sample')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
