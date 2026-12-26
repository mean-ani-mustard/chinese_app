// Interface language: English or Georgian. Every word on screen comes from en.ts or ka.ts, never from
// a component, so the two can't drift apart: ka.ts must have exactly en.ts's keys or the build fails.
// Dictionary definitions stay in English, because that's the language CC-CEDICT is written in.
import { en, type Message, type MessageKey } from './en.ts'
import { georgianFormats } from './georgian.ts'
import { ka } from './ka.ts'

export type { MessageKey } from './en.ts'

export type Language = 'en' | 'ka'

export const LANGUAGES: { id: Language; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'ka', name: 'ქართული' },
]

const MESSAGES: Record<Language, Record<MessageKey, Message>> = { en, ka }

export type Params = Record<string, string | number>

// A message chosen by code that doesn't render anything itself, such as a practice question's
// instruction, so the words are picked when it's shown, in the language shown.
export interface Msg {
  key: MessageKey
  params?: Params
}

export const msg = (key: MessageKey, params?: Params): Msg => (params ? { key, params } : { key })

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'ka'
}

// The browser's preferred languages pick Georgian if they list it, English otherwise.
export function detectLanguage(preferred: readonly string[] = globalThis.navigator?.languages ?? []): Language {
  return preferred.some((tag) => tag.toLowerCase().startsWith('ka')) ? 'ka' : 'en'
}

export type IntervalUnit = 'minute' | 'hour' | 'day' | 'month' | 'year'

// "Thu", "24 Dec", "24 Dec 2026", "Thursday 24 December".
export type DateStyle = 'weekday' | 'dayMonth' | 'dayMonthYear' | 'fullDay'

// How a language writes numbers and dates.
export interface Formats {
  number: (value: number) => string
  // For 10,000 and up: 12.9K.
  compact: (value: number) => string
  percent: (ratio: number) => string
  date: (value: Date | number, style: DateStyle) => string
  // "3 days", "3 დღე".
  duration: (value: number, unit: IntervalUnit) => string
  list: (items: string[]) => string
}

export interface I18n extends Omit<Formats, 'compact'> {
  language: Language
  t: (key: MessageKey, params?: Params) => string
  // Whether a key built at run time, such as `usage.${label}`, has a message.
  has: (key: string) => key is MessageKey
  // Renders a Msg made elsewhere.
  tm: (message: Msg) => string
  // The message's template split around placeholders, for wrapping a value in markup.
  parts: (key: MessageKey, params?: Params) => (string | { name: string })[]
  // In full under 10,000 (1,284), compact from there (12.9K).
  count: (value: number) => string
}

function englishFormats(): Formats {
  const whole = new Intl.NumberFormat('en')
  const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 })
  const lists = new Intl.ListFormat('en', { type: 'conjunction' })
  // British order ("Thursday 24 December"), as the app always has.
  const dates: Record<DateStyle, Intl.DateTimeFormat> = {
    weekday: new Intl.DateTimeFormat('en-GB', { weekday: 'short' }),
    dayMonth: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }),
    dayMonthYear: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    fullDay: new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
  }
  return {
    number: (value) => whole.format(value),
    compact: (value) => compact.format(value),
    percent: (ratio) => percent.format(ratio),
    date: (value, style) => dates[style].format(value),
    duration: (value, unit) =>
      new Intl.NumberFormat('en', { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: 1 }).format(value),
    list: (items) => lists.format(items),
  }
}

const PLACEHOLDER = /\{(\w+)\}/g

export function createI18n(language: Language): I18n {
  const messages = MESSAGES[language]
  const { compact, ...formats } = language === 'ka' ? georgianFormats : englishFormats()

  const template = (key: MessageKey, params?: Params): string => {
    const message = messages[key] as Message | undefined
    if (message === undefined) return key
    if (typeof message === 'string') return message
    // The same rule in both languages for the whole numbers the app counts.
    return Number(params?.count ?? 0) === 1 ? message.one : message.other
  }

  const value = (raw: string | number) => (typeof raw === 'number' ? formats.number(raw) : raw)

  const t = (key: MessageKey, params?: Params) =>
    template(key, params).replace(PLACEHOLDER, (match, name: string) =>
      params?.[name] === undefined ? match : value(params[name]),
    )

  const parts = (key: MessageKey, params?: Params) => {
    const result: (string | { name: string })[] = []
    let last = 0
    const text = template(key, params)
    for (const match of text.matchAll(PLACEHOLDER)) {
      const before = text.slice(last, match.index)
      if (before) result.push(before)
      const name = match[1]
      result.push(params?.[name] === undefined ? { name } : value(params[name]))
      last = match.index + match[0].length
    }
    if (last < text.length) result.push(text.slice(last))
    return result
  }

  return {
    ...formats,
    language,
    t,
    has: (key): key is MessageKey => key in messages,
    tm: (message) => t(message.key, message.params),
    parts,
    count: (n) => (n < 10_000 ? formats.number(n) : compact(n)),
  }
}

// A CC-CEDICT usage label ("idiom", "literary") in the interface language; a label the message files
// don't know yet shows as the dictionary wrote it.
export function usageLabel(i18n: I18n, label: string): string {
  const key = `usage.${label}`
  return i18n.has(key) ? i18n.t(key) : label
}
