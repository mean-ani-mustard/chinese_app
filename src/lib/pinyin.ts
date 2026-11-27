// Combining marks for tones 1–4: macron, acute, caron, grave. Tone 5 is neutral (no mark).
const TONE_MARKS = ['\u0304', '\u0301', '\u030C', '\u0300']

function markSyllable(syllable: string): string {
  const normalized = syllable.replace(/u:/g, 'ü').replace(/U:/g, 'Ü')
  const match = /^([a-zA-ZüÜ]+)([1-5])$/.exec(normalized)
  if (!match) return normalized

  const [, letters, toneDigit] = match
  const tone = Number(toneDigit)
  if (tone === 5) return letters

  // Standard placement: a or e takes the mark, then the o of "ou", otherwise the last vowel.
  const lower = letters.toLowerCase()
  let index = lower.search(/[ae]/)
  if (index === -1) index = lower.indexOf('ou')
  if (index === -1) {
    for (let i = lower.length - 1; i >= 0; i--) {
      if ('iouü'.includes(lower[i])) {
        index = i
        break
      }
    }
  }
  // Vowel-less interjections such as ng2 or m4 carry the mark on the nasal.
  if (index === -1) index = lower.search(/[mn]/)
  if (index === -1) return letters

  const marked = letters.slice(0, index + 1) + TONE_MARKS[tone - 1] + letters.slice(index + 1)
  return marked.normalize('NFC')
}

export function toToneMarks(pinyin: string): string {
  return pinyin.split(' ').map(markSyllable).join(' ')
}
