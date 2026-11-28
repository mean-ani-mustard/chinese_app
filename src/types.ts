export type View = 'texts' | 'words' | 'practice'

export type PinyinMode = 'off' | 'saved' | 'all'

export interface LibraryText {
  id: string
  title: string
  content: string
  createdAt: number
  openedAt: number
}

export interface Folder {
  id: string
  name: string
}

export interface SavedWord {
  word: string
  sentence: string
  savedAt: number
  folderIds: string[]
  textId?: string
}

export interface Settings {
  pinyinMode: PinyinMode
  openTextId: string | null
  lastFolderIds: string[]
}

// Results per two-syllable tone pattern, keyed like "2-3".
export type ToneStats = Record<string, { right: number; wrong: number }>
