import { useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/context.ts'
import type { Folder } from '../types.ts'
import styles from './FolderChips.module.css'

interface FolderChipsProps {
  folders: Folder[]
  selected: string[]
  onToggle: (folderId: string) => void
  onCreate: (name: string) => void
}

export default function FolderChips({ folders, selected, onToggle, onCreate }: FolderChipsProps) {
  const { t } = useI18n()
  const [isCreating, setIsCreating] = useState(false)
  const [name, setName] = useState('')

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    onCreate(trimmed)
    setName('')
    setIsCreating(false)
  }

  return (
    <div className={styles.chips}>
      {folders.map((folder) => {
        const isIn = selected.includes(folder.id)
        return (
          <button
            key={folder.id}
            type="button"
            className="chip"
            aria-pressed={isIn}
            onClick={() => onToggle(folder.id)}
          >
            {isIn && <span aria-hidden="true">✓ </span>}
            {folder.name}
          </button>
        )
      })}
      {isCreating ? (
        <form className={styles.newFolder} onSubmit={create}>
          <input
            className={styles.input}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setIsCreating(false)
            }}
            placeholder={t('folders.placeholder')}
            aria-label={t('folders.newName')}
          />
          <button type="submit" className="btn btn-small btn-primary">
            {t('common.add')}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setIsCreating(false)}>
            {t('common.cancel')}
          </button>
        </form>
      ) : (
        <button type="button" className="chip chip-add" onClick={() => setIsCreating(true)}>
          {t('folders.new')}
        </button>
      )}
    </div>
  )
}
