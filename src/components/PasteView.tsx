import { useState, type FormEvent } from 'react'
import styles from './PasteView.module.css'

const SAMPLE_TEXT = `读书之乐，不在于记住多少知识，而在于与古人对话。每当夜深人静，翻开一本旧书，仿佛推开一扇通往另一个世界的门。

书中的人物早已不在，他们的喜怒哀乐却依然鲜活。字里行间，藏着一个时代的呼吸。`

interface PasteViewProps {
  initialText: string
  onSubmit: (text: string) => void
  onCancel?: () => void
}

export default function PasteView({ initialText, onSubmit, onCancel }: PasteViewProps) {
  const [draft, setDraft] = useState(initialText)
  const [error, setError] = useState('')

  const updateDraft = (value: string) => {
    setDraft(value)
    setError('')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim()) {
      setError('Paste some Chinese text first.')
      return
    }
    onSubmit(draft)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <h1 className={styles.title}>Paste a text to read</h1>
      <p className={styles.hint}>
        An article, a novel chapter, subtitles: any Chinese text. Then tap any word to look it up.
      </p>
      <textarea
        className={styles.textarea}
        lang="zh"
        value={draft}
        onChange={(event) => updateDraft(event.target.value)}
        placeholder="粘贴中文文章、小说章节或字幕"
        aria-label="Chinese text"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'paste-error' : undefined}
      />
      {error && (
        <p id="paste-error" className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="btn btn-primary">
          Start reading
        </button>
        <button type="button" className="btn" onClick={() => updateDraft(SAMPLE_TEXT)}>
          Use sample text
        </button>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
