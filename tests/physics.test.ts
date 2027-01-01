// Every world in a test file has to be in the same physics. Asked twice at once, Rapier starts twice, and whoever finishes last takes
// the place of the first: worlds that were made meanwhile are then freed in memory that isn't theirs.
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

// The tests of The Lost Heart share their files with these, so they all ask here, its test files too.
const HEART = '../heart/tests/',
  texts = [
    ...globSync('*.ts', { cwd: import.meta.dirname, exclude: ['*.test.ts'] }),
    ...globSync('*.mjs', { cwd: new URL(HEART, import.meta.url) }).map(f => HEART + f),
  ].map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8')] as const),
  { instantiate } = WebAssembly
let starts = 0
WebAssembly.instantiate = ((...a: Parameters<typeof instantiate>) => {
  starts++
  return instantiate(...a)
}) as typeof instantiate

test('the physics starts once, however many of the files that tests share ask for it', async () => {
  await Promise.all(
    [
      './dock.ts',
      './rigs.ts',
      './worlds.ts',
      './asking.ts',
      ...['builders', 'course', 'crew', 'gait', 'wing'].map(f => `${HEART}${f}.mjs`),
    ].map(f => import(new URL(f, import.meta.url).href)),
  )
  assert.equal(starts, 1)
})

test('only physics.ts starts it for them', () => {
  const own = texts.filter(
    ([f, text]) =>
      f !== 'physics.ts' && /['"]@dimforge\/rapier3d-compat['"]/.test(text.replace(/^import type .*$/gm, '')),
  )
  assert.deepEqual(
    own.map(([f]) => f),
    [],
    'import RAPIER from tests/physics.ts, which has started it',
  )
})
