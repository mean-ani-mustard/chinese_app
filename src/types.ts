export type View = 'read' | 'saved'

export type PinyinMode = 'off' | 'saved' | 'all'

export interface SavedWord {
  word: string
  sentence: string
  savedAt: number
}
