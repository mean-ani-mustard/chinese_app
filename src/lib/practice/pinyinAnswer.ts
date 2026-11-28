import { toToneMarks } from '../pinyin.ts'

export type PinyinVerdict = 'correct' | 'wrong' | 'no-tones'

const TONE_MARK = /[̀́̄̌]/g

// Lowercase, ü however it was typed (v, u:, ü), and no spaces or apostrophes.
function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/u:|v/g, 'ü').replace(/[\s'’]/g, '').normalize('NFC')
}

const withNumbers = (text: string) => normalize(text).replace(/5/g, '')
const withMarks = (reading: string) => normalize(toToneMarks(reading))
const withoutTones = (text: string) => normalize(text).normalize('NFD').replace(TONE_MARK, '').replace(/[1-5]/g, '').normalize('NFC')

// Accepts tone numbers (xue2xi2, neutral as 5 or nothing) or tone marks (xuéxí), with or without spaces.
export function checkPinyin(input: string, accepted: string[]): PinyinVerdict {
  const typed = normalize(input)
  if (!typed) return 'wrong'
  const usesNumbers = /[1-5]/.test(typed)
  for (const reading of accepted) {
    if (usesNumbers ? withNumbers(typed) === withNumbers(reading) : typed === withMarks(reading)) return 'correct'
  }
  const hasMarks = typed.normalize('NFD').search(TONE_MARK) !== -1
  if (!usesNumbers && !hasMarks && accepted.some((reading) => withoutTones(reading) === withoutTones(typed))) {
    return 'no-tones'
  }
  return 'wrong'
}
