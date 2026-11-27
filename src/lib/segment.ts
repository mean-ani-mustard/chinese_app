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

// Bidirectional maximum matching: segment the run greedily from both ends and keep the result
// with fewer pieces, then fewer single characters. Ties go to the backward pass, which is
// usually more accurate for Chinese (研究生命 → 研究 / 生命, not 研究生 / 命).
function segmentRun(characters: string[], dictionary: Dictionary): Piece[] {
  const forward = maxMatch(characters, dictionary, true)
  const backward = maxMatch(characters, dictionary, false)
  if (forward.length !== backward.length) return forward.length < backward.length ? forward : backward
  return countSingles(forward) < countSingles(backward) ? forward : backward
}

function maxMatch(characters: string[], dictionary: Dictionary, forward: boolean): Piece[] {
  const pieces: Piece[] = []
  let position = forward ? 0 : characters.length

  while (forward ? position < characters.length : position > 0) {
    const room = forward ? characters.length - position : position
    let matched = 0

    for (let length = Math.min(dictionary.maxWordLength, room); length > 0; length--) {
      const slice = forward
        ? characters.slice(position, position + length)
        : characters.slice(position - length, position)
      const candidate = slice.join('')
      if (dictionary.lookup(candidate).length > 0 && HAN.test(candidate)) {
        pieces.push({ text: candidate, isWord: true })
        matched = length
        break
      }
    }

    if (matched === 0) {
      const character = forward ? characters[position] : characters[position - 1]
      pieces.push({ text: character, isWord: HAN.test(character) })
      matched = 1
    }
    position += forward ? matched : -matched
  }

  return forward ? pieces : pieces.reverse()
}

function countSingles(pieces: Piece[]): number {
  return pieces.filter((piece) => piece.isWord && Array.from(piece.text).length === 1).length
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
