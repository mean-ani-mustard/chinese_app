import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Header from './components/Header.tsx'
import PasteView from './components/PasteView.tsx'
import ReaderView from './components/ReaderView.tsx'
import SavedWordsView from './components/SavedWordsView.tsx'
import { usePersistentState } from './hooks/usePersistentState.ts'
import { loadDictionary, sharedOtherForm, type Dictionary } from './lib/dictionary.ts'
import { segmentText } from './lib/segment.ts'
import type { PinyinMode, SavedWord, View } from './types.ts'
import styles from './App.module.css'

// A saved word also counts in the other script (学习 ↔ 學習) when the mapping is unambiguous.
function formsOf(word: string, dictionary: Dictionary | null): string[] {
  const other = dictionary ? sharedOtherForm(word, dictionary.lookup(word)) : null
  return other ? [word, other] : [word]
}

export default function App() {
  const [dictionary, setDictionary] = useState<Dictionary | null>(null)
  const [loadError, setLoadError] = useState('')
  const [text, setText] = usePersistentState('dushu.text', '')
  const [savedWords, setSavedWords] = usePersistentState<SavedWord[]>('dushu.savedWords', [])
  const [pinyinMode, setPinyinMode] = usePersistentState<PinyinMode>('dushu.pinyinMode', 'saved')
  const [isEditing, setIsEditing] = useState(() => text.trim() === '')
  const [view, setView] = useState<View>('read')

  useEffect(() => {
    let active = true
    loadDictionary().then(
      (loaded) => {
        if (active) setDictionary(loaded)
      },
      (error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : String(error))
      },
    )
    return () => {
      active = false
    }
  }, [])

  const paragraphs = useMemo(() => (dictionary ? segmentText(text, dictionary) : []), [text, dictionary])

  const savedForms = useMemo(
    () => new Set(savedWords.flatMap((saved) => formsOf(saved.word, dictionary))),
    [savedWords, dictionary],
  )

  const toggleSaved = (word: string, sentence: string) => {
    if (savedForms.has(word)) {
      setSavedWords((current) => current.filter((saved) => !formsOf(saved.word, dictionary).includes(word)))
    } else {
      setSavedWords((current) => [{ word, sentence, savedAt: Date.now() }, ...current])
    }
  }

  const removeSaved = (word: string) => {
    setSavedWords((current) => current.filter((saved) => saved.word !== word))
  }

  const startReading = (newText: string) => {
    setText(newText)
    setIsEditing(false)
  }

  let content: ReactNode
  if (loadError) {
    content = (
      <p className={styles.status} role="alert">
        {loadError} Reload the page to try again.
      </p>
    )
  } else if (view === 'saved') {
    content = (
      <SavedWordsView
        savedWords={savedWords}
        dictionary={dictionary}
        onRemove={removeSaved}
        onGoToReader={() => setView('read')}
      />
    )
  } else if (isEditing) {
    content = (
      <PasteView
        initialText={text}
        onSubmit={startReading}
        onCancel={text.trim() ? () => setIsEditing(false) : undefined}
      />
    )
  } else if (!dictionary) {
    content = <p className={styles.status}>Loading the dictionary…</p>
  } else {
    content = (
      <ReaderView
        paragraphs={paragraphs}
        dictionary={dictionary}
        savedForms={savedForms}
        pinyinMode={pinyinMode}
        onPinyinModeChange={setPinyinMode}
        onToggleSaved={toggleSaved}
        onEdit={() => setIsEditing(true)}
      />
    )
  }

  return (
    <div className={styles.app}>
      <Header view={view} onViewChange={setView} savedCount={savedWords.length} />
      <main className={styles.main}>{content}</main>
      <footer className={styles.footer}>
        Dictionary data from{' '}
        <a href="https://cc-cedict.org/wiki/" target="_blank" rel="noreferrer">
          CC-CEDICT
        </a>
        {dictionary && ` (${dictionary.version.slice(0, 10)})`}, licensed under{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-SA 4.0
        </a>
        .
      </footer>
    </div>
  )
}
