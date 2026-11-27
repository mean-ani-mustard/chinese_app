import { Fragment } from 'react'
import DefinitionText from './DefinitionText.tsx'
import { sharedOtherForm, type DictEntry, type Dictionary } from '../lib/dictionary.ts'
import { describeEntry, scriptOf } from '../lib/definitions.ts'
import { toToneMarks } from '../lib/pinyin.ts'
import type { SavedWord } from '../types.ts'
import styles from './SavedWordsView.module.css'

interface SavedWordsViewProps {
  savedWords: SavedWord[]
  dictionary: Dictionary | null
  onRemove: (word: string) => void
  onGoToReader: () => void
}

export default function SavedWordsView({ savedWords, dictionary, onRemove, onGoToReader }: SavedWordsViewProps) {
  if (savedWords.length === 0) {
    return (
      <section className={styles.empty}>
        <h1 className={styles.title}>Your saved words</h1>
        <p className={styles.emptyText}>
          Tap a word while reading and choose Save word. It shows up here with the sentence you found it in.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoToReader}>
          Go to the reader
        </button>
      </section>
    )
  }

  return (
    <section>
      <h1 className={styles.title}>
        Saved words <span className={styles.count}>{savedWords.length}</span>
      </h1>
      <ul className={styles.list}>
        {savedWords.map((saved) => (
          <SavedWordRow
            key={saved.word}
            saved={saved}
            entries={dictionary?.lookup(saved.word) ?? []}
            onRemove={() => onRemove(saved.word)}
          />
        ))}
      </ul>
    </section>
  )
}

interface SavedWordRowProps {
  saved: SavedWord
  entries: readonly DictEntry[]
  onRemove: () => void
}

function SavedWordRow({ saved, entries, onRemove }: SavedWordRowProps) {
  const entry = entries.at(0)
  const other = sharedOtherForm(saved.word, entries)
  const senses = entry ? describeEntry(entry, scriptOf(saved.word, entry)).senses.slice(0, 3) : []
  const savedAt = new Date(saved.savedAt)

  return (
    <li className={styles.row}>
      <div className={styles.head}>
        <span className={styles.word} lang="zh">
          {saved.word}
        </span>
        {other && (
          <span className={styles.other} lang="zh">
            {other}
          </span>
        )}
        {entry && <span className={styles.pinyin}>{toToneMarks(entry.pinyin)}</span>}
      </div>
      <div className={styles.details}>
        {senses.length > 0 && (
          <p className={styles.meaning}>
            {senses.map((sense, k) => (
              <Fragment key={k}>
                {k > 0 && '; '}
                {sense.labels.map((label) => (
                  <span key={label} className="tag">
                    {label}
                  </span>
                ))}
                <DefinitionText parts={sense.parts} />
              </Fragment>
            ))}
          </p>
        )}
        {saved.sentence && (
          <p className={styles.sentence} lang="zh">
            <Highlighted sentence={saved.sentence} word={saved.word} />
          </p>
        )}
      </div>
      <div className={styles.meta}>
        <time dateTime={savedAt.toISOString()}>{savedAt.toLocaleDateString()}</time>
        <button type="button" className="btn btn-ghost btn-small" onClick={onRemove}>
          Remove
        </button>
      </div>
    </li>
  )
}

function Highlighted({ sentence, word }: { sentence: string; word: string }) {
  const index = sentence.indexOf(word)
  if (index === -1) return sentence
  return (
    <>
      {sentence.slice(0, index)}
      <mark>{word}</mark>
      {sentence.slice(index + word.length)}
    </>
  )
}
