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
  // Keeps folders in creation order once they come back from the cloud, which has no array order.
  createdAt?: number
}

export interface SavedWord {
  word: string
  sentence: string
  savedAt: number
  folderIds: string[]
  textId?: string
  // The reading chosen for words with several, as in CC-CEDICT: "lei4" for 累 in 我累了.
  pinyin?: string
}

export interface Settings {
  pinyinMode: PinyinMode
  openTextId: string | null
  lastFolderIds: string[]
}

// Results per two-syllable tone pattern, keyed like "2-3".
export type ToneStats = Record<string, { right: number; wrong: number }>
