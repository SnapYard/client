import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { MODELS } from '../src/core/models.ts'
import { atPoints } from '../src/render/copies.ts'

const at = (path: string) => new URL(`../${path}`, import.meta.url)
/** The materials that the models in a file are made of. */
const madeOf = (pack: string): string[] => {
  const file = readFileSync(at(`public/assets/${pack}.glb`))
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).materials.map(
    (m: { name: string }) => m.name,
  )
}

test('faces take their light from their points by the name of their material, and no other name will do', () => {
  assert.ok(atPoints('rock') && atPoints('ornament'))
  for (const name of ['stone', 'rocks', 'rock.001', 'rocky', 'Rock', 'bedrock', 'plastic', 'glow', ''])
    assert.ok(!atPoints(name), name)
})

test('only what is called rock has the surface of stone, and it stands where there is baked light', () => {
  const rocky = MODELS.filter(m => madeOf(m.pack).includes('rock'))
  assert.deepEqual(
    rocky.map(m => m.pack),
    ['skyworks'],
    'another pack has the material `rock`. If that is meant, add it here',
  )
  for (const m of rocky) assert.ok(m.light, `${m.pack} has rock and no light of its own, so it would be drawn plain`)
})

test('the picture of the grain is small', () => {
  assert.ok(statSync(at('public/assets/stone.webp')).size <= 200 * 1024)
})
