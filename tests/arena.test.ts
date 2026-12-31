import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ARENA_CUTS, ARENA_SHEET } from '../src/audio/arena-cuts.ts'

test('sounds on the arena’s sheet keep clear of each other', () => {
  let end = 0
  for (const [name, [from, length]] of Object.entries(ARENA_CUTS)) {
    assert.ok(from - end > 0.07, name)
    assert.ok(length > 0.1 && length < 7, name)
    end = from + length
  }
})
const takes = new URL('../audio/takes/arena/', import.meta.url)
test('every recording made for the arena is on its sheet', { skip: !existsSync(takes) }, () => {
  const names = readdirSync(takes).map(f => f.replace('.mp3', ''))
  assert.deepEqual(names.filter(n => !['wind', 'sea'].includes(n)).sort(), Object.keys(ARENA_CUTS).sort())
})
const sheet = new URL('../public/assets/sounds/arena.mp3', import.meta.url)
test('the places are those of the sheet that is here', { skip: !existsSync(sheet) }, () => {
  assert.equal(createHash('sha256').update(readFileSync(sheet)).digest('hex').slice(0, 8), ARENA_SHEET)
})
