import { expect, test } from 'vitest'
import { PATTERNS } from '../model/patterns'
import { FONT_IDS } from '../model/text'
import { STICKERS } from '../stickers/library'
import en from './en.json'

const sources = import.meta.glob<string>('../**/*.{vue,ts}', { query: '?raw', import: 'default', eager: true })

function keysOf(texts: object, prefix = ''): string[] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : keysOf(value as object, `${prefix}${key}.`),
  )
}

test('every text in en.json is used and every used text exists', () => {
  const groups = Object.keys(en).join('|')
  const used = new Set<string>()
  for (const [file, source] of Object.entries(sources)) {
    if (file.endsWith('.test.ts')) continue
    for (const match of source.matchAll(new RegExp(`'((?:${groups})\\.[A-Za-z.]+)'`, 'g'))) used.add(match[1]!)
  }
  // The app puts these together from the list of stickers.
  for (const [group, names] of Object.entries(STICKERS)) {
    used.add(`stickerGroups.${group}`)
    for (const name of names) used.add(`stickers.${name}`)
  }
  for (const pattern of PATTERNS) used.add(`patterns.${pattern}`)
  for (const font of FONT_IDS) used.add(`fonts.${font}`)
  expect([...used].sort()).toEqual(keysOf(en).sort())
})
