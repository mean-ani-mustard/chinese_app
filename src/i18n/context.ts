import { createContext, createElement, Fragment, useContext, type ReactNode } from 'react'
import { createI18n, type I18n, type MessageKey, type Params } from './i18n.ts'

// App provides the real value once settings have loaded; English is only the fallback before that.
export const I18nContext = createContext<I18n>(createI18n('en'))

export const useI18n = (): I18n => useContext(I18nContext)

// A message with markup inside, such as "You type {keys}" with the keys in <kbd>: each {name} found
// in `nodes` becomes that node, and `params` fill the rest as text.
export function rich(i18n: I18n, key: MessageKey, nodes: Record<string, ReactNode>, params?: Params): ReactNode[] {
  return i18n
    .parts(key, params)
    .map((part, index) =>
      typeof part === 'string' ? part : createElement(Fragment, { key: index }, nodes[part.name] ?? `{${part.name}}`),
    )
}
