import type { Dictionary } from './dictionary.ts'

export interface Token {
  text: string
  start: number
  isWord: boolean
}

export interface Paragraph {
  text: string
  tokens: Token[]
}

interface Piece {
  text: string
  isWord: boolean
}

const HAN = /\p{Script=Han}/u
const RUN_CHARACTER = /[\p{Script=Han}A-Za-z0-9]/u
const SENTENCE_END = /[。！？!?；;…]/
const CLOSING_MARK = /[”’」』）)》〉]/
// Dictionary words missing from the frequency list still beat splitting into rare pieces.
const UNLISTED_WORD_COUNT = 2

export function segmentText(text: string, dictionary: Dictionary): Paragraph[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => ({ text: line, tokens: segmentParagraph(line, dictionary) }))
}

function segmentParagraph(paragraph: string, dictionary: Dictionary): Token[] {
  const pieces: Piece[] = []
  let run: string[] = []
  const flushRun = () => {
    if (run.length > 0) pieces.push(...segmentRun(run, dictionary))
    run = []
  }

  for (const character of paragraph) {
    if (RUN_CHARACTER.test(character)) {
      run.push(character)
    } else {
      flushRun()
      pieces.push({ text: character, isWord: false })
    }
  }
  flushRun()

  const tokens: Token[] = []
  let start = 0
  for (const piece of pieces) {
    const previous = tokens[tokens.length - 1]
    if (previous && !previous.isWord && !piece.isWord) previous.text += piece.text
    else tokens.push({ ...piece, start })
    start += piece.text.length
  }
  return tokens
}

// Most-probable segmentation, as in jieba: every way of cutting the run into dictionary words is
// scored by how common those words are (sum of log frequencies), and the best-scoring cut wins.
// best[i] is the best score for the characters from i to the end; next[i] is where the first word ends.
function segmentRun(characters: string[], dictionary: Dictionary): Piece[] {
  const n = characters.length
  const logTotal = Math.log(dictionary.totalFrequency)
  const best = new Array<number>(n + 1).fill(-Infinity)
  const next = new Array<number>(n + 1).fill(n)
  best[n] = 0

  for (let start = n - 1; start >= 0; start--) {
    const limit = Math.min(n, start + dictionary.maxWordLength)
    let candidate = ''
    for (let end = start + 1; end <= limit; end++) {
      candidate += characters[end - 1]
      const isKnown = dictionary.lookup(candidate).length > 0 && HAN.test(candidate)
      if (!isKnown && end > start + 1) continue
      const count = isKnown ? dictionary.frequency(candidate) || UNLISTED_WORD_COUNT : 1
      const score = Math.log(count) - logTotal + best[end]
      if (score > best[start]) {
        best[start] = score
        next[start] = end
      }
    }
  }

  const pieces: Piece[] = []
  for (let start = 0; start < n; start = next[start]) {
    const text = characters.slice(start, next[start]).join('')
    pieces.push({ text, isWord: HAN.test(text) })
  }
  return pieces
}

export function sentenceAround(paragraph: string, start: number, length: number): string {
  let from = start
  while (from > 0 && !SENTENCE_END.test(paragraph[from - 1])) from--
  while (from < start && CLOSING_MARK.test(paragraph[from])) from++

  let to = start + length
  while (to < paragraph.length && !SENTENCE_END.test(paragraph[to])) to++
  while (to < paragraph.length && (SENTENCE_END.test(paragraph[to]) || CLOSING_MARK.test(paragraph[to]))) to++

  return paragraph.slice(from, to).trim()
}
