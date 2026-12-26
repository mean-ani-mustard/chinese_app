import type { Msg } from '../../i18n/i18n.ts'

export type QuizKind = 'word-meaning' | 'meaning-word' | 'fill-gap' | 'word-pinyin'
export type LookalikeKind = 'shared-parts' | 'shared-character' | 'same-pinyin'
export type PracticeKind = QuizKind | LookalikeKind | 'tones' | 'mix-up'

export interface ComparisonRow {
  text: string
  pinyin: string
  meaning: string
  parts?: string
  isAnswer: boolean
}

export interface Prompt {
  chinese?: string
  sentence?: { before: string; after: string }
  meaning?: string
  keys?: string
}

interface QuestionBase {
  id: string
  kind: PracticeKind
  // What the screen shows, as messages so they appear in the interface language.
  label: Msg
  instruction: Msg
  target: string
  prompt: Prompt
  comparison: ComparisonRow[]
  note?: Msg
}

export interface ChoiceOption {
  text: string
  chinese: boolean
}

export interface ChoiceQuestion extends QuestionBase {
  type: 'choice'
  options: ChoiceOption[]
  answer: number
}

export interface PinyinQuestion extends QuestionBase {
  type: 'pinyin'
  accepted: string[]
}

export interface ToneQuestion extends QuestionBase {
  type: 'tones'
  syllables: string[]
  tones: number[]
  speak?: string
}

export type Question = ChoiceQuestion | PinyinQuestion | ToneQuestion
