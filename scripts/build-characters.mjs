import { readFileSync, writeFileSync } from 'node:fs'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('Usage: npm run characters -- <makemeahanzi dictionary.txt> <output.json>')
  process.exit(1)
}

// Ideographic description characters: ⿲ and ⿳ join three parts, the rest join two.
const TERNARY = new Set(['⿲', '⿳'])
const isOperator = (character) => character >= '⿰' && character <= '⿻'

function parse(characters, index) {
  const character = characters[index]
  if (!isOperator(character)) return { node: character, next: index + 1 }
  const children = []
  let next = index + 1
  for (let k = 0; k < (TERNARY.has(character) ? 3 : 2); k++) {
    const result = parse(characters, next)
    children.push(result.node)
    next = result.next
  }
  return { node: { children }, next }
}

// The directly visible parts: 情 = ⿰忄青 → 忄, 青. Nested groups and unknown parts (？) are skipped.
function topLevelParts(decomposition) {
  const characters = Array.from(decomposition ?? '')
  if (characters.length === 0 || !isOperator(characters[0])) return []
  const { node } = parse(characters, 0)
  return node.children.filter((child) => typeof child === 'string' && child !== '？')
}

const characters = {}
for (const line of readFileSync(input, 'utf8').split('\n')) {
  if (!line.trim()) continue
  const item = JSON.parse(line)
  // Only sound + meaning characters have a sound part, and only for them is the hint a short meaning
  // ("heart" for 情); for other characters the hint is an origin story.
  const isSoundMeaning = item.etymology?.type === 'pictophonetic'
  characters[item.character] = [
    topLevelParts(item.decomposition).join(''),
    item.radical ?? '',
    isSoundMeaning ? (item.etymology.phonetic ?? '') : '',
    isSoundMeaning ? (item.etymology.hint ?? '') : '',
    item.definition ?? '',
  ]
}

writeFileSync(output, JSON.stringify(characters))
console.log(`Wrote ${Object.keys(characters).length} characters → ${output}`)
