import { Fragment, type Ref } from 'react'
import DefinitionText from './DefinitionText.tsx'
import FolderChips from './FolderChips.tsx'
import { cx } from '../lib/classNames.ts'
import { distinctReadings, otherForm, sharedOtherForm, type DictEntry } from '../lib/dictionary.ts'
import { describeEntry, partsToText, scriptOf } from '../lib/definitions.ts'
import { toToneMarks } from '../lib/pinyin.ts'
import type { Folder, SavedWord } from '../types.ts'
import styles from './WordPanel.module.css'

interface WordPanelProps {
  ref?: Ref<HTMLElement>
  word: string
  entries: readonly DictEntry[]
  saved: SavedWord | undefined
  folders: Folder[]
  onToggleSaved: () => void
  onToggleFolder: (folderId: string) => void
  onCreateFolder: (name: string) => void
  onChooseReading: (pinyin: string) => void
  onClose: () => void
}

// "lèi tired", so each reading chip says what it means.
function readingLabel(word: string, entry: DictEntry): string {
  const sense = partsToText(describeEntry(entry, scriptOf(word, entry)).senses[0]?.parts ?? [])
  const short = sense.length > 24 ? `${sense.slice(0, 23).trimEnd()}…` : sense
  return `${toToneMarks(entry.pinyin)} ${short}`.trim()
}

export default function WordPanel({
  ref,
  word,
  entries,
  saved,
  folders,
  onToggleSaved,
  onToggleFolder,
  onCreateFolder,
  onChooseReading,
  onClose,
}: WordPanelProps) {
  const sharedForm = sharedOtherForm(word, entries)
  const isSaved = saved !== undefined
  const readings = distinctReadings(entries)
  const chosenReading = saved?.pinyin ?? readings[0]?.pinyin

  return (
    <section ref={ref} className={styles.panel} aria-label={`Dictionary entry for ${word}`}>
      <div className={styles.header}>
        <h2 className={styles.headword} lang="zh">
          {word}
          {sharedForm && <span className={styles.otherForm}>{sharedForm}</span>}
        </h2>
        <div className={styles.actions}>
          <button type="button" className={cx('btn', isSaved ? 'btn-saved' : 'btn-accent')} onClick={onToggleSaved}>
            {isSaved ? '✓ Saved' : 'Save word'}
          </button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
      </div>

      {saved && (
        <div className={styles.savedOptions}>
          {readings.length > 1 && (
            <div className={styles.optionRow}>
              <span className={styles.optionLabel}>Reading here</span>
              <div className={styles.chips} role="group" aria-label="Reading of this word in the text">
                {readings.map((entry) => (
                  <button
                    key={entry.pinyin}
                    type="button"
                    className="chip"
                    aria-pressed={entry.pinyin === chosenReading}
                    onClick={() => onChooseReading(entry.pinyin)}
                  >
                    {readingLabel(word, entry)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className={styles.optionRow}>
            <span className={styles.optionLabel}>Folders</span>
            <FolderChips
              folders={folders}
              selected={saved.folderIds}
              onToggle={onToggleFolder}
              onCreate={onCreateFolder}
            />
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className={styles.empty}>This word isn't in CC-CEDICT.</p>
      ) : (
        entries.map((entry, index) => (
          <EntryView key={index} entry={entry} word={word} showOtherForm={!sharedForm} />
        ))
      )}

      <p className={styles.keyHint}>← → next word · Esc to close</p>
    </section>
  )
}

function EntryView({ entry, word, showOtherForm }: { entry: DictEntry; word: string; showOtherForm: boolean }) {
  const { senses, measureWords } = describeEntry(entry, scriptOf(word, entry))
  const other = showOtherForm ? otherForm(entry, word) : null

  return (
    <div className={styles.entry}>
      <p className={styles.reading}>
        <span className={styles.pinyin}>{toToneMarks(entry.pinyin)}</span>
        {other && (
          <span className={styles.entryForm} lang="zh">
            {other}
          </span>
        )}
      </p>
      <ol className={styles.senses}>
        {senses.map((sense, k) => (
          <li key={k}>
            {sense.labels.map((label) => (
              <span key={label} className="tag">
                {label}
              </span>
            ))}
            <DefinitionText parts={sense.parts} />
          </li>
        ))}
      </ol>
      {measureWords.length > 0 && (
        <p className={styles.measureWords}>
          <span className={styles.measureLabel}>Measure word{measureWords.length > 1 ? 's' : ''}:</span>{' '}
          {measureWords.map((parts, k) => (
            <Fragment key={k}>
              {k > 0 && ', '}
              <DefinitionText parts={parts} />
            </Fragment>
          ))}
        </p>
      )}
    </div>
  )
}
