import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SEATED } from '../src/render/supporters/seated.ts'

// The crowds are the figure with few triangles, modeled by blender/supporters.py and moved by the shader in
// src/render/supporters/. There are thousands of them, so what one may cost is held here.
const script = readFileSync(new URL('../blender/supporters.py', import.meta.url), 'utf8')
/** What the script gives to a list of names, as numbers. */
const told = (names: string) => {
  const line = script.split('\n').find(l => l.startsWith(`${names} = `))
  assert.ok(line, `blender/supporters.py sets ${names}`)
  return line
    .slice(names.length + 3)
    .match(/-?\d*\.?\d+/g)!
    .map(Number)
}
const LEVELS = [
  { most: 3430, kinds: 12 },
  { most: 408, kinds: 12 },
  { most: 90, kinds: 6 },
]
const FIXED = 0,
  SHIRT = 1,
  FACE = 4,
  PRINT = 6

async function crowd(file: string, prefix: string) {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  const out = new Map<string, THREE.BufferGeometry>()
  scene.traverse(o => {
    if (o instanceof THREE.Mesh && new RegExp(`^${prefix}\\d_`).test(o.name))
      out.set(o.name, o.geometry as THREE.BufferGeometry)
  })
  return out
}
/** The widest that one kind of paint is between two heights. */
function wide(g: THREE.BufferGeometry, paint: number, low: number, high: number) {
  const at = g.getAttribute('position'),
    color = g.getAttribute('color')
  let most = 0
  for (let i = 0; i < at.count; i++)
    if (Math.round(color.getW(i) * 255) % 16 === paint && at.getY(i) >= low && at.getY(i) <= high)
      most = Math.max(most, Math.abs(at.getX(i)))
  return most
}

test('the shader moves the crowd where Blender made it bend, and prints where it left room', () => {
  assert.deepEqual(told('DROP'), [SEATED.drop])
  assert.deepEqual(told('KNEE, SOLES').slice(0, 2), SEATED.knee)
  assert.deepEqual(told('FACES, SHIRTS, BADGES'), [...SEATED.face, ...SEATED.shirt, ...SEATED.badge])
  assert.deepEqual(told('SCARVES, FOAMS, FLAGS'), [...SEATED.scarf, ...SEATED.foam, ...SEATED.flag])
  assert.deepEqual(told('MITT, POLE'), [...SEATED.mitt, ...SEATED.pole])
})

test('nobody in the crowd costs more than there is room for, and all have our outline from near and far', async () => {
  for (const [file, prefix] of [
    ['stadium', 'bayFan'],
    ['works', 'worksFan'],
  ]) {
    const all = await crowd(file, prefix)
    assert.equal(all.size, 30, file)
    for (const [level, { most, kinds }] of LEVELS.entries())
      for (let kind = 0; kind < kinds; kind++) {
        const name = `${prefix}${level}_${kind}`,
          g = all.get(name)
        assert.ok(g, name)
        assert.ok(g.index!.count / 3 <= most, `${name} has ${g.index!.count / 3} triangles, and ${most} is the most`)
        const jaw = wide(g, FACE, 0, SEATED.neck + 0.06),
          brow = wide(g, FACE, SEATED.neck + 0.2, 2),
          waist = wide(g, PRINT, 0, SEATED.hip + 0.2),
          chest = wide(g, PRINT, SEATED.hip + 0.3, 2)
        assert.ok(brow > jaw * 1.12, `${name} is broad at the brow: ${brow} and ${jaw}`)
        assert.ok(chest > waist * 1.25, `${name} is narrow at the waist: ${waist} and ${chest}`)
        assert.ok(wide(g, SHIRT, 0, 2) > SEATED.shoulder[0], `${name} has its arms at the shoulders`)
        assert.ok(wide(g, FIXED, 0, SEATED.hip + 0.12) < 0.3, `${name} has hips narrower than its shoulders`)
      }
  }
})
