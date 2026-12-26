// Which file in public/strokes/ holds a character. scripts/build-strokes.mjs uses the same rule.
const CHARACTERS_PER_FILE = 32

export const strokeFileOf = (character: string): string =>
  `${Math.floor((character.codePointAt(0) ?? 0) / CHARACTERS_PER_FILE).toString(16)}.json`
