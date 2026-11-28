import { readFileSync, writeFileSync } from 'node:fs'

const [jiebaPath, dictionaryPath, output] = process.argv.slice(2)
if (!jiebaPath || !dictionaryPath || !output) {
  console.error('Usage: npm run frequency -- <jieba dict.txt> <public/cedict.json> <output.json>')
  process.exit(1)
}

// Only words the dictionary can look up are useful, so keep the jieba words that are also in CC-CEDICT.
const { entries } = JSON.parse(readFileSync(dictionaryPath, 'utf8'))
const forms = new Set()
for (const [simplified, traditional] of entries) {
  forms.add(simplified)
  if (traditional) forms.add(traditional)
}

// jieba line format: word frequency part-of-speech
const words = {}
let total = 0
for (const line of readFileSync(jiebaPath, 'utf8').split('\n')) {
  const [word, count] = line.trim().split(' ')
  const frequency = Number(count)
  if (!word || !Number.isFinite(frequency)) continue
  total += frequency
  if (forms.has(word)) words[word] = Math.max(words[word] ?? 0, frequency)
}

writeFileSync(output, JSON.stringify({ total, words }))
console.log(`Kept ${Object.keys(words).length} words that are also in CC-CEDICT (corpus total ${total}) → ${output}`)
