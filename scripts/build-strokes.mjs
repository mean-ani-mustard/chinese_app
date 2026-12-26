import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strokeFileOf } from '../src/lib/strokeFiles.ts'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('Usage: npm run strokes -- <hanzi-writer-data folder> <output folder>')
  process.exit(1)
}

// One file per character would mean 9,500 files, and one file for all would be a 30 MB download, so
// neighbouring characters share a file.
const files = new Map()
let count = 0
for (const name of readdirSync(input).sort()) {
  const character = name.replace(/\.json$/, '')
  if (character === name || Array.from(character).length !== 1) continue
  const { strokes, medians, radStrokes } = JSON.parse(readFileSync(join(input, name), 'utf8'))
  const file = strokeFileOf(character)
  if (!files.has(file)) files.set(file, {})
  files.get(file)[character] = radStrokes ? { strokes, medians, radStrokes } : { strokes, medians }
  count += 1
}

rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })
for (const [file, characters] of files) writeFileSync(join(output, file), JSON.stringify(characters))
// The license asks for its text to travel with the data.
copyFileSync(join(input, 'ARPHICPL.TXT'), join(output, 'LICENSE.txt'))
console.log(`Wrote ${count} characters in ${files.size} files → ${output}`)
