import { Fragment, useState, type FormEvent } from 'react'
import DefinitionText from './DefinitionText.tsx'
import FolderChips from './FolderChips.tsx'
import { entryForReading, sharedOtherForm, type DictEntry, type Dictionary } from '../lib/dictionary.ts'
import { describeEntry, scriptOf } from '../lib/definitions.ts'
import { toToneMarks } from '../lib/pinyin.ts'
import type { Folder, LibraryText, SavedWord } from '../types.ts'
import styles from './SavedWordsView.module.css'

interface SavedWordsViewProps {
  savedWords: SavedWord[]
  folders: Folder[]
  texts: LibraryText[]
  dictionary: Dictionary | null
  onRemove: (word: string) => void
  onToggleFolder: (word: string, folderId: string) => void
  onCreateFolderFor: (word: string, name: string) => void
  onCreateFolder: (name: string) => void
  onRenameFolder: (folderId: string, name: string) => void
  onDeleteFolder: (folderId: string) => void
  onPractice: (folderId: string | null) => void
  onGoToTexts: () => void
}

type FolderAction = 'rename' | 'delete' | null

export default function SavedWordsView({
  savedWords,
  folders,
  texts,
  dictionary,
  onRemove,
  onToggleFolder,
  onCreateFolderFor,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onPractice,
  onGoToTexts,
}: SavedWordsViewProps) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const [action, setAction] = useState<FolderAction>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [expandedWord, setExpandedWord] = useState<string | null>(null)

  if (savedWords.length === 0) {
    return (
      <section className={styles.empty}>
        <h1 className={styles.title}>Your saved words</h1>
        <p className={styles.emptyText}>
          Tap a word while reading and choose Save word. It shows up here with the sentence you found it in, ready to
          sort into folders and practise.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoToTexts}>
          Go to your texts
        </button>
      </section>
    )
  }

  const activeFolder = folders.find((folder) => folder.id === activeId) ?? null
  const shown = activeFolder ? savedWords.filter((saved) => saved.folderIds.includes(activeFolder.id)) : savedWords

  const selectFolder = (id: string | null) => {
    setActiveId(id)
    setAction(null)
  }

  const createFolder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!nameDraft.trim()) return
    onCreateFolder(nameDraft.trim())
    setNameDraft('')
    setIsCreating(false)
  }

  const renameFolder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (activeFolder && nameDraft.trim()) onRenameFolder(activeFolder.id, nameDraft.trim())
    setAction(null)
  }

  return (
    <section>
      <h1 className={styles.title}>
        Words <span className={styles.count}>{savedWords.length}</span>
      </h1>

      <div className={styles.folderBar}>
        <button
          type="button"
          className={styles.folderTab}
          aria-pressed={activeFolder === null}
          onClick={() => selectFolder(null)}
        >
          All words <span className={styles.tabCount}>{savedWords.length}</span>
        </button>
        {folders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            className={styles.folderTab}
            aria-pressed={activeFolder?.id === folder.id}
            onClick={() => selectFolder(folder.id)}
          >
            {folder.name}{' '}
            <span className={styles.tabCount}>
              {savedWords.filter((saved) => saved.folderIds.includes(folder.id)).length}
            </span>
          </button>
        ))}
        {isCreating ? (
          <form className={styles.inlineForm} onSubmit={createFolder}>
            <input
              className={styles.input}
              autoFocus
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              placeholder="Idioms"
              aria-label="New folder name"
            />
            <button type="submit" className="btn btn-small btn-primary">
              Add
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setIsCreating(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            className={styles.newFolder}
            onClick={() => {
              setNameDraft('')
              setIsCreating(true)
            }}
          >
            + New folder
          </button>
        )}
      </div>

      <div className={styles.actions}>
        {action === 'rename' && activeFolder ? (
          <form className={styles.inlineForm} onSubmit={renameFolder}>
            <input
              className={styles.input}
              autoFocus
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
              aria-label="Folder name"
            />
            <button type="submit" className="btn btn-small btn-primary">
              Save
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setAction(null)}>
              Cancel
            </button>
          </form>
        ) : action === 'delete' && activeFolder ? (
          <div className={styles.inlineForm}>
            <span className={styles.confirmText}>Delete “{activeFolder.name}”? The words stay in All words.</span>
            <button
              type="button"
              className="btn btn-small btn-accent"
              onClick={() => {
                onDeleteFolder(activeFolder.id)
                selectFolder(null)
              }}
            >
              Delete folder
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setAction(null)}>
              Keep
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={shown.length === 0}
              onClick={() => onPractice(activeFolder?.id ?? null)}
            >
              {activeFolder ? 'Practise this folder' : 'Practise all words'}
            </button>
            {activeFolder && (
              <>
                <button
                  type="button"
                  className="btn btn-small btn-ghost"
                  onClick={() => {
                    setNameDraft(activeFolder.name)
                    setAction('rename')
                  }}
                >
                  Rename
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setAction('delete')}>
                  Delete folder
                </button>
              </>
            )}
          </>
        )}
      </div>

      {shown.length === 0 ? (
        <p className={styles.folderEmpty}>
          Nothing in “{activeFolder?.name}” yet. Add words to it from the word panel while reading, or with the Folders
          button on any word in All words.
        </p>
      ) : (
        <ul className={styles.list}>
          {shown.map((saved) => (
            <SavedWordRow
              key={saved.word}
              saved={saved}
              entries={dictionary?.lookup(saved.word) ?? []}
              folders={folders}
              sourceTitle={texts.find((text) => text.id === saved.textId)?.title}
              isExpanded={expandedWord === saved.word}
              onToggleExpanded={() => setExpandedWord(expandedWord === saved.word ? null : saved.word)}
              onToggleFolder={(folderId) => onToggleFolder(saved.word, folderId)}
              onCreateFolder={(name) => onCreateFolderFor(saved.word, name)}
              onRemove={() => onRemove(saved.word)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

interface SavedWordRowProps {
  saved: SavedWord
  entries: readonly DictEntry[]
  folders: Folder[]
  sourceTitle: string | undefined
  isExpanded: boolean
  onToggleExpanded: () => void
  onToggleFolder: (folderId: string) => void
  onCreateFolder: (name: string) => void
  onRemove: () => void
}

function SavedWordRow({
  saved,
  entries,
  folders,
  sourceTitle,
  isExpanded,
  onToggleExpanded,
  onToggleFolder,
  onCreateFolder,
  onRemove,
}: SavedWordRowProps) {
  const entry = entryForReading(entries, saved.pinyin)
  const other = sharedOtherForm(saved.word, entries)
  const senses = entry ? describeEntry(entry, scriptOf(saved.word, entry)).senses.slice(0, 3) : []
  const savedAt = new Date(saved.savedAt)
  const memberFolders = folders.filter((folder) => saved.folderIds.includes(folder.id))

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
        <div className={styles.rowFolders}>
          {memberFolders.map((folder) => (
            <span key={folder.id} className={styles.folderTag}>
              {folder.name}
            </span>
          ))}
          <button type="button" className={styles.foldersButton} aria-expanded={isExpanded} onClick={onToggleExpanded}>
            {isExpanded ? 'Done' : memberFolders.length > 0 ? 'Change folders' : 'Add to folder'}
          </button>
        </div>
        {isExpanded && (
          <div className={styles.folderEditor}>
            <FolderChips folders={folders} selected={saved.folderIds} onToggle={onToggleFolder} onCreate={onCreateFolder} />
          </div>
        )}
      </div>
      <div className={styles.meta}>
        <time dateTime={savedAt.toISOString()}>{savedAt.toLocaleDateString()}</time>
        {sourceTitle && (
          <span className={styles.source} lang="zh">
            {sourceTitle}
          </span>
        )}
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
