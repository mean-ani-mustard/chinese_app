// What the Writing page teaches. The words are in the message files; the characters are here so tests
// can check them against the stroke data.
import type { MessageKey } from '../i18n/i18n.ts'

export interface BasicStroke {
  name: string
  pinyin: string
  // The character that shows it, and which of its strokes (from 0) it is.
  example: string
  stroke: number
  text: MessageKey
}

export const BASIC_STROKES: BasicStroke[] = [
  { name: '横', pinyin: 'héng', example: '一', stroke: 0, text: 'writing.stroke.heng' },
  { name: '竖', pinyin: 'shù', example: '十', stroke: 1, text: 'writing.stroke.shu' },
  { name: '撇', pinyin: 'piě', example: '人', stroke: 0, text: 'writing.stroke.pie' },
  { name: '捺', pinyin: 'nà', example: '人', stroke: 1, text: 'writing.stroke.na' },
  { name: '点', pinyin: 'diǎn', example: '六', stroke: 0, text: 'writing.stroke.dian' },
  { name: '提', pinyin: 'tí', example: '打', stroke: 2, text: 'writing.stroke.ti' },
  { name: '折', pinyin: 'zhé', example: '口', stroke: 1, text: 'writing.stroke.zhe' },
  { name: '钩', pinyin: 'gōu', example: '小', stroke: 0, text: 'writing.stroke.gou' },
]

export interface OrderRule {
  title: MessageKey
  text: MessageKey
  examples: string[]
}

export const ORDER_RULES: OrderRule[] = [
  { title: 'writing.rule.top.title', text: 'writing.rule.top.text', examples: ['三', '言'] },
  { title: 'writing.rule.left.title', text: 'writing.rule.left.text', examples: ['川', '你'] },
  { title: 'writing.rule.horizontal.title', text: 'writing.rule.horizontal.text', examples: ['十', '干'] },
  { title: 'writing.rule.falling.title', text: 'writing.rule.falling.text', examples: ['人', '文'] },
  { title: 'writing.rule.outside.title', text: 'writing.rule.outside.text', examples: ['月', '同'] },
  { title: 'writing.rule.close.title', text: 'writing.rule.close.text', examples: ['日', '国'] },
  { title: 'writing.rule.middle.title', text: 'writing.rule.middle.text', examples: ['小', '水'] },
  { title: 'writing.rule.through.title', text: 'writing.rule.through.text', examples: ['中', '半'] },
  { title: 'writing.rule.dot.title', text: 'writing.rule.dot.text', examples: ['犬', '我'] },
  { title: 'writing.rule.walk.title', text: 'writing.rule.walk.text', examples: ['这', '远'] },
]
