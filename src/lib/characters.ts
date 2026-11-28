import { fetchJson } from './fetchJson.ts'

export interface CharacterInfo {
  character: string
  parts: string[]
  radical: string
  phonetic: string
  hint: string
  definition: string
}

type RawCharacter = [parts: string, radical: string, phonetic: string, hint: string, definition: string]

export interface PartGroup {
  part: string
  characters: string[]
}

export interface CharacterData {
  get: (character: string) => CharacterInfo | undefined
  sharingRadical: (character: string) => PartGroup | null
  sharingSoundPart: (character: string) => PartGroup | null
}

// The parts that aren't the radical, sound part first: for 情 (忄 + 青) that's 青.
export function otherParts(info: CharacterInfo): string[] {
  return [...new Set([info.phonetic, ...info.parts])].filter((part) => part && part !== info.radical)
}

export function buildCharacterData(raw: Record<string, RawCharacter>): CharacterData {
  const infos = new Map<string, CharacterInfo>()
  const byRadical = new Map<string, string[]>()
  const bySoundPart = new Map<string, string[]>()
  const add = (map: Map<string, string[]>, key: string, character: string) => {
    const list = map.get(key)
    if (list) list.push(character)
    else map.set(key, [character])
  }

  for (const [character, [parts, radical, phonetic, hint, definition]] of Object.entries(raw)) {
    const info: CharacterInfo = { character, parts: Array.from(parts), radical, phonetic, hint, definition }
    infos.set(character, info)
    if (radical && radical !== character) add(byRadical, radical, character)
    if (phonetic) add(bySoundPart, phonetic, character)
  }

  const group = (map: Map<string, string[]>, part: string, character: string): PartGroup | null =>
    part && part !== character
      ? { part, characters: (map.get(part) ?? []).filter((other) => other !== character) }
      : null

  return {
    get: (character) => infos.get(character),
    sharingRadical: (character) => group(byRadical, infos.get(character)?.radical ?? '', character),
    sharingSoundPart: (character) => group(bySoundPart, infos.get(character)?.phonetic ?? '', character),
  }
}

let pending: Promise<CharacterData> | null = null

export function loadCharacters(): Promise<CharacterData> {
  pending ??= fetchJson<Record<string, RawCharacter>>('characters.json')
    .then(buildCharacterData)
    .catch((error: unknown) => {
      pending = null
      throw error
    })
  return pending
}
