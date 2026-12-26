import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import AccountDialog from './components/AccountDialog.tsx'
import Header from './components/Header.tsx'
import LibraryView from './components/LibraryView.tsx'
import PasteView from './components/PasteView.tsx'
import PracticeView from './components/practice/PracticeView.tsx'
import ReaderView from './components/ReaderView.tsx'
import SavedWordsView from './components/SavedWordsView.tsx'
import type { ReviewAnswer } from './components/practice/ReviewSession.tsx'
import CharacterDialog from './components/writing/CharacterDialog.tsx'
import { ShowCharacterContext } from './components/writing/context.ts'
import { useAccount } from './hooks/useAccount.ts'
import { useCloudCollection, useCloudField, useCloudRecord } from './hooks/useCloudData.ts'
import { useNow } from './hooks/useNow.ts'
import { useStoredState } from './hooks/useStoredState.ts'
import { I18nContext } from './i18n/context.ts'
import { createI18n, detectLanguage, isLanguage, type I18n, type Language } from './i18n/i18n.ts'
import { loadDictionary, sharedOtherForm, type Dictionary } from './lib/dictionary.ts'
import { mixUpKey, recordMix, recordMixResult } from './lib/practice/mixups.ts'
import { pairKey } from './lib/practice/tones.ts'
import type { Question } from './lib/practice/types.ts'
import { addAnswer } from './lib/practiceLog.ts'
import { isDue, type ReviewState } from './lib/review.ts'
import { segmentText } from './lib/segment.ts'
import { readLegacyValue } from './lib/storage.ts'
import type {
  DayLog,
  Folder,
  LibraryText,
  MixUp,
  MixUps,
  PinyinMode,
  PracticeLog,
  SavedWord,
  Settings,
  ToneStats,
  View,
} from './types.ts'
import styles from './App.module.css'

const DEFAULT_SETTINGS: Settings = { pinyinMode: 'saved', openTextId: null, lastFolderIds: [] }

// Version 1 kept one text, the saved words and the pinyin setting in localStorage.
function legacyTexts(): LibraryText[] | undefined {
  const content = readLegacyValue<string>('dushu.text')
  if (!content?.trim()) return undefined
  const now = Date.now()
  return [{ id: crypto.randomUUID(), title: 'My first text', content, createdAt: now, openedAt: now }]
}

function legacyWords(): SavedWord[] | undefined {
  return readLegacyValue<Omit<SavedWord, 'folderIds'>[]>('dushu.savedWords')?.map((saved) => ({
    ...saved,
    folderIds: [],
  }))
}

function legacySettings(): Settings | undefined {
  const pinyinMode = readLegacyValue<PinyinMode>('dushu.pinyinMode')
  return pinyinMode ? { ...DEFAULT_SETTINGS, pinyinMode } : undefined
}

// A saved word also counts in the other script (学习 ↔ 學習) when the mapping is unambiguous.
function formsOf(word: string, dictionary: Dictionary | null): string[] {
  const other = dictionary ? sharedOtherForm(word, dictionary.lookup(word)) : null
  return other ? [word, other] : [word]
}

// How account data is keyed and ordered. Defined once here so the sync hooks get stable functions.
const NO_TONE_STATS: ToneStats = {}
const NO_PRACTICE_LOG: PracticeLog = {}
const NO_MIX_UPS: MixUps = {}
const textId = (text: LibraryText) => text.id
const wordId = (saved: SavedWord) => saved.word
const folderId = (folder: Folder) => folder.id
const dayId = (day: DayLog) => day.date
const mixUpId = (pair: MixUp) => mixUpKey(...pair.words)
const byRecentlyOpened = (a: LibraryText, b: LibraryText) => b.openedAt - a.openedAt
const byNewestSaved = (a: SavedWord, b: SavedWord) => b.savedAt - a.savedAt
const byCreation = (a: Folder, b: Folder) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.name.localeCompare(b.name)
const byDate = (a: DayLog, b: DayLog) => a.date.localeCompare(b.date)
const byLastMissed = (a: MixUp, b: MixUp) => a.lastMissed - b.lastMissed

function describeMove(i18n: I18n, texts: number, words: number): string {
  const parts = [
    texts > 0 ? i18n.t('app.movedTexts', { count: texts }) : '',
    words > 0 ? i18n.t('app.movedWords', { count: words }) : '',
  ].filter(Boolean)
  return parts.length > 0 ? i18n.list(parts) : i18n.t('app.movedData')
}

export default function App() {
  const [dictionary, setDictionary] = useState<Dictionary | null>(null)
  const [loadError, setLoadError] = useState('')
  const [syncError, setSyncError] = useState('')
  // What moved from this device into the account at sign-in, and why a move failed, kept as data so
  // the banner speaks whichever language is chosen when it shows.
  const [moved, setMoved] = useState<{ texts: number; words: number } | null>(null)
  const [moveError, setMoveError] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  // The character whose writing is being shown.
  const [shownCharacter, setShownCharacter] = useState<string | null>(null)
  const reportSyncError = useCallback((message: string) => setSyncError(message), [])

  // Signed out, everything lives in this browser; signed in, it lives in the account.
  const account = useAccount()
  const uid = account.state.status === 'signed-in' ? account.state.user.uid : null
  const deviceTexts = useStoredState<LibraryText[]>('texts', [], legacyTexts)
  const deviceWords = useStoredState<SavedWord[]>('savedWords', [], legacyWords)
  const deviceFolders = useStoredState<Folder[]>('folders', [])
  const deviceToneStats = useStoredState<ToneStats>('toneStats', NO_TONE_STATS)
  const devicePracticeLog = useStoredState<PracticeLog>('practiceLog', NO_PRACTICE_LOG)
  const deviceMixUps = useStoredState<MixUps>('mixUps', NO_MIX_UPS)
  const accountTexts = useCloudCollection(account.cloud, uid, 'texts', textId, byRecentlyOpened, reportSyncError)
  const accountWords = useCloudCollection(account.cloud, uid, 'words', wordId, byNewestSaved, reportSyncError)
  const accountFolders = useCloudCollection(account.cloud, uid, 'folders', folderId, byCreation, reportSyncError)
  const accountToneStats = useCloudField(account.cloud, uid, 'toneStats', NO_TONE_STATS, reportSyncError)
  const accountPracticeLog = useCloudRecord(account.cloud, uid, 'practiceLog', dayId, byDate, reportSyncError)
  const accountMixUps = useCloudRecord(account.cloud, uid, 'mixUps', mixUpId, byLastMissed, reportSyncError)

  const [texts, setTexts, textsLoaded] = uid ? accountTexts : deviceTexts
  const [savedWords, setSavedWords, wordsLoaded] = uid ? accountWords : deviceWords
  const [folders, setFolders, foldersLoaded] = uid ? accountFolders : deviceFolders
  const [toneStats, setToneStats, toneStatsLoaded] = uid ? accountToneStats : deviceToneStats
  const [practiceLog, setPracticeLog, practiceLogLoaded] = uid ? accountPracticeLog : devicePracticeLog
  const [mixUps, setMixUps, mixUpsLoaded] = uid ? accountMixUps : deviceMixUps
  // Settings such as the pinyin mode and the open text belong to this device, signed in or not.
  const [settings, setSettings, settingsLoaded] = useStoredState<Settings>('settings', DEFAULT_SETTINGS, legacySettings)
  const language: Language = isLanguage(settings.language) ? settings.language : detectLanguage()
  const i18n = useMemo(() => createI18n(language), [language])
  const { t } = i18n
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const [view, setView] = useState<View>('texts')
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [practiceFolderId, setPracticeFolderId] = useState<string | null>(null)
  const loaded =
    account.state.status !== 'loading' &&
    textsLoaded &&
    wordsLoaded &&
    foldersLoaded &&
    settingsLoaded &&
    toneStatsLoaded &&
    practiceLogLoaded &&
    mixUpsLoaded

  // After signing in, whatever was saved on this device moves into the account, then the device copy
  // is cleared so nothing is added twice. If the move fails, the device copy stays untouched.
  const moving = useRef(false)
  const [deviceTextList, setDeviceTexts, deviceTextsLoaded] = deviceTexts
  const [deviceWordList, setDeviceWords, deviceWordsLoaded] = deviceWords
  const [deviceFolderList, setDeviceFolders, deviceFoldersLoaded] = deviceFolders
  const [deviceStats, setDeviceToneStats, deviceStatsLoaded] = deviceToneStats
  const [deviceLog, setDevicePracticeLog, deviceLogLoaded] = devicePracticeLog
  const [deviceMixUpList, setDeviceMixUps, deviceMixUpsLoaded] = deviceMixUps
  useEffect(() => {
    const cloud = account.cloud
    if (!uid || !cloud || moving.current) return
    if (!deviceTextsLoaded || !deviceWordsLoaded || !deviceFoldersLoaded || !deviceStatsLoaded) return
    if (!deviceLogLoaded || !deviceMixUpsLoaded) return
    const device = {
      texts: deviceTextList,
      words: deviceWordList,
      folders: deviceFolderList,
      toneStats: deviceStats,
      practiceLog: deviceLog,
      mixUps: deviceMixUpList,
    }
    const hasData =
      device.texts.length > 0 ||
      device.words.length > 0 ||
      device.folders.length > 0 ||
      [device.toneStats, device.practiceLog, device.mixUps].some((record) => Object.keys(record).length > 0)
    if (!hasData) return
    moving.current = true
    cloud
      .moveIntoAccount(uid, device)
      .then(
        (moved) => {
          setDeviceTexts([])
          setDeviceWords([])
          setDeviceFolders([])
          setDeviceToneStats(NO_TONE_STATS)
          setDevicePracticeLog(NO_PRACTICE_LOG)
          setDeviceMixUps(NO_MIX_UPS)
          setMoved({ texts: moved.texts, words: moved.words })
        },
        (error: unknown) => setMoveError(String(error)),
      )
      .finally(() => {
        moving.current = false
      })
  }, [
    uid,
    account.cloud,
    deviceTextList,
    deviceWordList,
    deviceFolderList,
    deviceStats,
    deviceLog,
    deviceMixUpList,
    deviceTextsLoaded,
    deviceWordsLoaded,
    deviceFoldersLoaded,
    deviceStatsLoaded,
    deviceLogLoaded,
    deviceMixUpsLoaded,
    setDeviceTexts,
    setDeviceWords,
    setDeviceFolders,
    setDeviceToneStats,
    setDevicePracticeLog,
    setDeviceMixUps,
  ])

  useEffect(() => {
    let active = true
    loadDictionary().then(
      (loadedDictionary) => {
        if (active) setDictionary(loadedDictionary)
      },
      (error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : String(error))
      },
    )
    return () => {
      active = false
    }
  }, [])

  const openText = texts.find((text) => text.id === settings.openTextId)
  const openContent = openText?.content ?? ''
  const paragraphs = useMemo(
    () => (dictionary ? segmentText(openContent, dictionary) : []),
    [openContent, dictionary],
  )

  const savedForms = useMemo(
    () => new Set(savedWords.flatMap((saved) => formsOf(saved.word, dictionary))),
    [savedWords, dictionary],
  )
  const savedReadings = useMemo(
    () =>
      new Map(
        savedWords.flatMap((saved) =>
          saved.pinyin ? formsOf(saved.word, dictionary).map((form) => [form, saved.pinyin] as [string, string]) : [],
        ),
      ),
    [savedWords, dictionary],
  )
  const findSaved = (word: string) => savedWords.find((saved) => formsOf(saved.word, dictionary).includes(word))

  // --- Texts ---

  const openTextById = (id: string) => {
    setTexts((current) => current.map((text) => (text.id === id ? { ...text, openedAt: Date.now() } : text)))
    setSettings((current) => ({ ...current, openTextId: id }))
    setEditingTextId(null)
  }

  const saveText = (title: string, content: string) => {
    if (editingTextId && editingTextId !== 'new') {
      setTexts((current) => current.map((text) => (text.id === editingTextId ? { ...text, title, content } : text)))
      setSettings((current) => ({ ...current, openTextId: editingTextId }))
    } else {
      const now = Date.now()
      const text: LibraryText = { id: crypto.randomUUID(), title, content, createdAt: now, openedAt: now }
      setTexts((current) => [text, ...current])
      setSettings((current) => ({ ...current, openTextId: text.id }))
    }
    setEditingTextId(null)
  }

  const deleteText = (id: string) => {
    setTexts((current) => current.filter((text) => text.id !== id))
    setSettings((current) => (current.openTextId === id ? { ...current, openTextId: null } : current))
  }

  const closeText = () => {
    setSettings((current) => ({ ...current, openTextId: null }))
    setEditingTextId(null)
  }

  // --- Saved words and folders ---

  const toggleSaved = (word: string, sentence: string) => {
    if (savedForms.has(word)) {
      setSavedWords((current) => current.filter((saved) => !formsOf(saved.word, dictionary).includes(word)))
      return
    }
    // New words go into the folders you used last, so a reading session can fill one folder.
    const folderIds = settings.lastFolderIds.filter((id) => folders.some((folder) => folder.id === id))
    const saved: SavedWord = { word, sentence, savedAt: Date.now(), folderIds }
    if (settings.openTextId) saved.textId = settings.openTextId
    setSavedWords((current) => [saved, ...current])
  }

  const setWordFolders = (word: string, folderIds: string[], rememberForNewWords: boolean) => {
    setSavedWords((current) => current.map((saved) => (saved.word === word ? { ...saved, folderIds } : saved)))
    if (rememberForNewWords) setSettings((current) => ({ ...current, lastFolderIds: folderIds }))
  }

  const toggleFolder = (word: string, folderId: string, rememberForNewWords: boolean) => {
    const saved = savedWords.find((item) => item.word === word)
    if (!saved) return
    const folderIds = saved.folderIds.includes(folderId)
      ? saved.folderIds.filter((id) => id !== folderId)
      : [...saved.folderIds, folderId]
    setWordFolders(word, folderIds, rememberForNewWords)
  }

  const createFolder = (name: string): string => {
    const folder: Folder = { id: crypto.randomUUID(), name, createdAt: Date.now() }
    setFolders((current) => [...current, folder])
    return folder.id
  }

  const createFolderFor = (word: string, name: string, rememberForNewWords: boolean) => {
    const saved = savedWords.find((item) => item.word === word)
    const id = createFolder(name)
    if (saved) setWordFolders(word, [...saved.folderIds, id], rememberForNewWords)
  }

  const renameFolder = (id: string, name: string) => {
    setFolders((current) => current.map((folder) => (folder.id === id ? { ...folder, name } : folder)))
  }

  const deleteFolder = (id: string) => {
    setFolders((current) => current.filter((folder) => folder.id !== id))
    setSavedWords((current) =>
      current.map((saved) =>
        saved.folderIds.includes(id) ? { ...saved, folderIds: saved.folderIds.filter((other) => other !== id) } : saved,
      ),
    )
    setSettings((current) => ({ ...current, lastFolderIds: current.lastFolderIds.filter((other) => other !== id) }))
  }

  const chooseReading = (word: string, pinyin: string) => {
    setSavedWords((current) => current.map((saved) => (saved.word === word ? { ...saved, pinyin } : saved)))
  }

  const removeSaved = (word: string) => {
    setSavedWords((current) => current.filter((saved) => saved.word !== word))
  }

  // --- Practice ---

  const recordTonePair = (pair: string, correct: boolean) => {
    setToneStats((current) => {
      const previous = current[pair] ?? { right: 0, wrong: 0 }
      return {
        ...current,
        [pair]: correct ? { ...previous, right: previous.right + 1 } : { ...previous, wrong: previous.wrong + 1 },
      }
    })
  }

  // Every answer goes into the practice log for the Progress page. Picking one Chinese word for
  // another keeps the pair as a mix-up, and answers in the mix-up drill move that pair's streak.
  const recordAnswer = (question: Question, correct: boolean, chosen?: string, review?: ReviewAnswer) => {
    const tonePair = question.type === 'tones' && question.tones.length === 2 ? pairKey(question.tones) : undefined
    setPracticeLog((current) =>
      addAnswer(current, { kind: question.kind, correct, tonePair, review: review?.review, newWord: review?.newWord }),
    )
    if (tonePair) recordTonePair(tonePair, correct)
    if (question.type !== 'choice') return
    if (question.kind === 'mix-up') {
      const [first, second] = question.options
      setMixUps((current) => recordMixResult(current, mixUpKey(first.text, second.text), correct))
    } else if (!correct && chosen && question.options.every((option) => option.chinese)) {
      const target = question.options[question.answer].text
      setMixUps((current) => recordMix(current, target, chosen, question.kind))
    }
  }

  const recordReview = (word: string, state: ReviewState) => {
    setSavedWords((current) => current.map((saved) => (saved.word === word ? { ...saved, review: state } : saved)))
  }

  const now = useNow()
  const dueCount = useMemo(() => savedWords.filter((saved) => isDue(saved.review, now)).length, [savedWords, now])

  // --- Navigation ---

  const changeView = (next: View) => {
    // Clicking Texts again while reading goes back to the list of texts.
    if (next === 'texts' && view === 'texts') closeText()
    if (next === 'practice' && view !== 'practice') setPracticeFolderId(null)
    setView(next)
  }

  const practise = (folderId: string | null) => {
    setPracticeFolderId(folderId)
    setView('practice')
  }

  const status = (text: string) => <p className={styles.status}>{text}</p>
  const editingText = editingTextId && editingTextId !== 'new' ? texts.find((text) => text.id === editingTextId) : undefined

  let content: ReactNode
  if (loadError) {
    content = (
      <p className={styles.status} role="alert">
        {t('app.reloadToRetry', { error: loadError })}
      </p>
    )
  } else if (!loaded) {
    content = status(t('app.loadingLibrary'))
  } else if (view === 'words') {
    content = (
      <SavedWordsView
        savedWords={savedWords}
        folders={folders}
        texts={texts}
        dictionary={dictionary}
        onRemove={removeSaved}
        onToggleFolder={(word, folderId) => toggleFolder(word, folderId, false)}
        onCreateFolderFor={(word, name) => createFolderFor(word, name, false)}
        onCreateFolder={createFolder}
        onRenameFolder={renameFolder}
        onDeleteFolder={deleteFolder}
        onPractice={practise}
        onGoToTexts={() => changeView('texts')}
      />
    )
  } else if (view === 'practice') {
    content = dictionary ? (
      <PracticeView
        key={practiceFolderId ?? 'all'}
        dictionary={dictionary}
        savedWords={savedWords}
        folders={folders}
        toneStats={toneStats}
        practiceLog={practiceLog}
        mixUps={mixUps}
        initialFolderId={practiceFolderId}
        onAnswer={recordAnswer}
        onReviewed={recordReview}
      />
    ) : (
      status(t('app.loadingDictionary'))
    )
  } else if (editingTextId) {
    content = (
      <PasteView
        key={editingTextId}
        heading={editingText ? t('paste.headingEdit') : t('paste.headingAdd')}
        initialTitle={editingText?.title ?? ''}
        initialText={editingText?.content ?? ''}
        onSubmit={saveText}
        onCancel={() => setEditingTextId(null)}
      />
    )
  } else if (openText) {
    content = dictionary ? (
      <ReaderView
        key={openText.id}
        title={openText.title}
        paragraphs={paragraphs}
        dictionary={dictionary}
        savedForms={savedForms}
        savedReadings={savedReadings}
        folders={folders}
        findSaved={findSaved}
        pinyinMode={settings.pinyinMode}
        onPinyinModeChange={(pinyinMode) => setSettings((current) => ({ ...current, pinyinMode }))}
        onToggleSaved={toggleSaved}
        onToggleFolder={(word, folderId) => toggleFolder(word, folderId, true)}
        onCreateFolder={(word, name) => createFolderFor(word, name, true)}
        onChooseReading={chooseReading}
        onEdit={() => setEditingTextId(openText.id)}
        onBack={closeText}
      />
    ) : (
      status(t('app.loadingDictionary'))
    )
  } else {
    content = (
      <LibraryView texts={texts} onOpen={openTextById} onAdd={() => setEditingTextId('new')} onDelete={deleteText} />
    )
  }

  return (
    <I18nContext.Provider value={i18n}>
      <div className={styles.app}>
        <Header
          view={view}
          onViewChange={changeView}
          savedCount={savedWords.length}
          dueCount={dueCount}
          account={account.state}
          onOpenAccount={() => setAccountOpen(true)}
          onLanguageChange={(next) => setSettings((current) => ({ ...current, language: next }))}
        />
        {(moved || moveError || syncError) && (
          <div className={styles.banners}>
            {moved && (
              <p className={styles.notice} role="status">
                {t('app.moved', { what: describeMove(i18n, moved.texts, moved.words) })}
                <button type="button" className="btn btn-ghost btn-small" onClick={() => setMoved(null)}>
                  {t('common.dismiss')}
                </button>
              </p>
            )}
            {(moveError || syncError) && (
              <p className={styles.syncError} role="alert">
                {moveError ? t('app.moveFailed', { error: moveError }) : syncError}
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    setMoveError('')
                    setSyncError('')
                  }}
                >
                  {t('common.dismiss')}
                </button>
              </p>
            )}
          </div>
        )}
        <ShowCharacterContext.Provider value={setShownCharacter}>
          <main className={styles.main}>{content}</main>
          <CharacterDialog character={shownCharacter} dictionary={dictionary} onClose={() => setShownCharacter(null)} />
        </ShowCharacterContext.Provider>
        <AccountDialog
          open={accountOpen}
          state={account.state}
          connect={account.connect}
          onUserUpdated={account.updateUser}
          onClose={() => setAccountOpen(false)}
        />
        <footer className={styles.footer}>
          {t('footer.dictionary')} <a href="https://cc-cedict.org/wiki/">CC-CEDICT</a>
          {dictionary && ` (${dictionary.version.slice(0, 10)})`},{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. {t('footer.frequencies')}{' '}
          <a href="https://github.com/fxsjy/jieba">jieba</a>, MIT. {t('footer.characters')}{' '}
          <a href="https://github.com/skishore/makemeahanzi">Make Me a Hanzi</a>,{' '}
          <a href="https://www.gnu.org/licenses/lgpl-3.0.html">LGPL 3.0</a>. {t('footer.strokes')}{' '}
          <a href="https://github.com/chanind/hanzi-writer-data">Hanzi Writer</a>,{' '}
          <a href={`${import.meta.env.BASE_URL}strokes/LICENSE.txt`}>Arphic Public License</a>.
        </footer>
      </div>
    </I18nContext.Provider>
  )
}
