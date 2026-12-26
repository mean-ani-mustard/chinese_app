// Georgian dates and numbers, written out here because Chrome ships without Georgian locale data: its
// Intl silently answers in English ("Sat", "3 days"). The output matches the standard Georgian forms
// (CLDR), which the tests check against Node's full data.
import type { Formats, IntervalUnit } from './i18n.ts'

const MONTHS = [
  'იანვარი',
  'თებერვალი',
  'მარტი',
  'აპრილი',
  'მაისი',
  'ივნისი',
  'ივლისი',
  'აგვისტო',
  'სექტემბერი',
  'ოქტომბერი',
  'ნოემბერი',
  'დეკემბერი',
]
// Sunday first, as Date.getDay() counts.
const WEEKDAYS = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი']

// The noun stays singular after any number.
const UNITS: Record<IntervalUnit, string> = { minute: 'წუთი', hour: 'საათი', day: 'დღე', month: 'თვე', year: 'წელი' }

const NO_BREAK_SPACE = '\u00a0'

// 1284, 12 345, 1,5: a decimal comma, and thousands set apart from five digits up.
const english = new Intl.NumberFormat('en', { useGrouping: 'min2', maximumFractionDigits: 3 })
const tenths = (value: number) => Math.round(value * 10) / 10
const number = (value: number) =>
  english
    .formatToParts(value)
    .map((part) => (part.type === 'group' ? NO_BREAK_SPACE : part.type === 'decimal' ? ',' : part.value))
    .join('')

export const georgianFormats: Formats = {
  number,
  compact: (value) =>
    value < 1_000_000
      ? `${number(tenths(value / 1000))}${NO_BREAK_SPACE}ათ.`
      : `${number(tenths(value / 1_000_000))}${NO_BREAK_SPACE}მლნ.`,
  percent: (ratio) => `${number(Math.round(ratio * 100))}%`,
  date: (when, style) => {
    const date = new Date(when)
    const day = date.getDate()
    const month = MONTHS[date.getMonth()]
    const weekday = WEEKDAYS[date.getDay()]
    switch (style) {
      case 'weekday':
        return weekday.slice(0, 3)
      case 'dayMonth':
        return `${day} ${month.slice(0, 3)}`
      case 'dayMonthYear':
        return `${day} ${month.slice(0, 3)}. ${date.getFullYear()}`
      case 'fullDay':
        return `${weekday}, ${day} ${month}`
    }
  },
  duration: (value, unit) => `${number(tenths(value))} ${UNITS[unit]}`,
  list: (items) =>
    items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} და ${items[items.length - 1]}`,
}
