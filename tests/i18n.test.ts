import assert from 'node:assert/strict'
import { test } from 'node:test'
import { en, type Message, type MessageKey } from '../src/i18n/en.ts'
import { createI18n, detectLanguage, msg, usageLabel, type DateStyle } from '../src/i18n/i18n.ts'
import { ka } from '../src/i18n/ka.ts'

const english = createI18n('en')
const georgian = createI18n('ka')
const keys = Object.keys(en) as MessageKey[]

const formsOf = (message: Message) => (typeof message === 'string' ? [message] : [message.one, message.other])
const placeholders = (message: Message) =>
  [...new Set(formsOf(message).flatMap((form) => [...form.matchAll(/\{(\w+)\}/g)].map((match) => match[1])))].sort()

test('both languages have the same messages, none of them empty', () => {
  assert.deepEqual(Object.keys(ka).sort(), [...keys].sort())
  for (const messages of [en, ka] as Record<MessageKey, Message>[]) {
    for (const key of keys) assert.ok(formsOf(messages[key]).every((form) => form.trim() !== ''), key)
  }
})

test('both languages fill in the same values', () => {
  for (const key of keys) {
    // Georgian names the period in the form that stands alone, so it takes {recent} instead.
    if (key === 'progress.toneCaption') continue
    assert.deepEqual(placeholders(ka[key]), placeholders(en[key]), key)
  }
  assert.deepEqual(placeholders(en['progress.toneCaption']), ['min', 'period'])
  assert.deepEqual(placeholders(ka['progress.toneCaption']), ['min', 'recent'])
})

test('counts pick the right form: English changes the noun, Georgian keeps it singular', () => {
  assert.equal(english.t('unit.word', { count: 1 }), '1 word')
  assert.equal(english.t('unit.word', { count: 0 }), '0 words')
  assert.equal(english.t('unit.word', { count: 1284 }), '1,284 words')
  assert.equal(georgian.t('unit.word', { count: 1 }), '1 სიტყვა')
  assert.equal(georgian.t('unit.word', { count: 5 }), '5 სიტყვა')
})

test('messages keep a placeholder nobody filled, and split around it for markup', () => {
  assert.equal(english.t('question.youType'), 'You type {keys}')
  assert.deepEqual(english.parts('question.youType'), ['You type ', { name: 'keys' }])
  assert.equal(georgian.parts('question.youType', { keys: 'quanli' }).join(''), 'შენ კრეფ: quanli')
  assert.equal(georgian.tm(msg('question.toneOfSyllable', { number: 2 })), 'მარცვალი 2 – ტონი')
})

test('English numbers and dates, with big numbers shortened', () => {
  assert.equal(english.count(1284), '1,284')
  assert.equal(english.count(12_900), '12.9K')
  assert.equal(english.percent(0.756), '76%')
  const day = new Date(2026, 11, 24)
  assert.equal(english.date(day, 'weekday'), 'Thu')
  assert.equal(english.date(day, 'dayMonth'), '24 Dec')
  assert.equal(english.date(day, 'dayMonthYear'), '24 Dec 2026')
  assert.equal(english.date(day, 'fullDay'), 'Thursday 24 December')
  assert.equal(english.list(['a', 'b']), 'a and b')
})

// The app writes Georgian out itself because Chrome has no data for it; Node does, so compare.
test('Georgian numbers and dates match the standard forms', () => {
  assert.deepEqual(Intl.DateTimeFormat.supportedLocalesOf('ka'), ['ka'], 'this Node has Georgian data')
  const styles: Record<DateStyle, Intl.DateTimeFormatOptions> = {
    weekday: { weekday: 'short' },
    dayMonth: { day: 'numeric', month: 'short' },
    dayMonthYear: { day: 'numeric', month: 'short', year: 'numeric' },
    fullDay: { weekday: 'long', day: 'numeric', month: 'long' },
  }
  // Every month and every weekday.
  for (let month = 0; month < 12; month++) {
    for (let day = 1; day <= 7; day++) {
      const date = new Date(2026, month, day)
      for (const style of Object.keys(styles) as DateStyle[]) {
        assert.equal(georgian.date(date, style), new Intl.DateTimeFormat('ka', styles[style]).format(date), style)
      }
    }
  }
  const whole = new Intl.NumberFormat('ka')
  for (const value of [0, 7, 1284, 12_345, 1_234_567]) assert.equal(georgian.number(value), whole.format(value))
  const compact = new Intl.NumberFormat('ka', { notation: 'compact', maximumFractionDigits: 1 })
  for (const value of [10_000, 12_900, 2_500_000]) assert.equal(georgian.count(value), compact.format(value))
  assert.equal(georgian.percent(0.756), new Intl.NumberFormat('ka', { style: 'percent' }).format(0.756))
  for (const unit of ['minute', 'hour', 'day', 'month', 'year'] as const) {
    const format = new Intl.NumberFormat('ka', { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: 1 })
    for (const value of [1, 1.5, 5]) assert.equal(georgian.duration(value, unit), format.format(value))
  }
  const list = new Intl.ListFormat('ka')
  for (const items of [[], ['a'], ['a', 'b'], ['a', 'b', 'c']]) assert.equal(georgian.list(items), list.format(items))
})

test('the browser picks Georgian when it lists it, and English otherwise', () => {
  assert.equal(detectLanguage(['ka-GE', 'en-US']), 'ka')
  assert.equal(detectLanguage(['en-GB', 'ka']), 'ka')
  assert.equal(detectLanguage(['fr-FR']), 'en')
  assert.equal(detectLanguage([]), 'en')
})

test('usage labels are translated, and unknown ones show as the dictionary wrote them', () => {
  assert.equal(usageLabel(georgian, 'idiom'), 'იდიომა')
  assert.equal(usageLabel(georgian, 'nautical'), 'nautical')
})
