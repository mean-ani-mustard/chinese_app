import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('Usage: npm run dict -- <cedict_1_0_ts_utf-8_mdbg.txt(.gz)> <output.json>')
  process.exit(1)
}

const raw = readFileSync(input)
const text = (input.endsWith('.gz') ? gunzipSync(raw) : raw).toString('utf8')

// CC-CEDICT line format: TRADITIONAL SIMPLIFIED [pin1 yin1] /definition 1/definition 2/
const lineRe = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/
const entries = []
let version = ''
let skipped = 0

for (const line of text.split('\n')) {
  if (line.startsWith('#! date=')) version = line.slice('#! date='.length).trim()
  if (!line.trim() || line.startsWith('#')) continue
  const match = lineRe.exec(line)
  if (!match) {
    skipped++
    continue
  }
  const [, traditional, simplified, pinyin, definitions] = match
  entries.push([simplified, traditional === simplified ? '' : traditional, pinyin, definitions])
}

writeFileSync(output, JSON.stringify({ version, entries }))
console.log(`Wrote ${entries.length} entries (CC-CEDICT ${version}) to ${output}, skipped ${skipped} lines`)
