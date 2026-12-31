import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { extras, PARTS } from '../src/core/catalog.ts'

const dir = new URL('../public/assets/parts/', import.meta.url),
  all = new URL('../public/assets/', import.meta.url)
interface Gltf {
  nodes: { name: string }[]
  extensionsRequired?: string[]
  accessors: { componentType: number; normalized?: boolean }[]
  meshes?: { primitives: { attributes: Record<string, number> }[] }[]
}
/** What a model says about itself, which is the first part of the file. */
const read = (at: URL) => {
  const glb = readFileSync(at)
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as Gltf
}

test('every piece has its own model, near and far, and no model is left over', () => {
  const files = readdirSync(dir)
    .filter(f => f.endsWith('.glb'))
    .map(f => f.slice(0, -4))
  const ids = PARTS.map(p => p.id),
    missing = ids.filter(id => !files.includes(id)),
    left = files.filter(f => !ids.includes(f))
  assert.deepEqual(missing, [], `no model yet. Run: node blender/build.mjs parts:${missing.join(',')}`)
  assert.deepEqual(left, [], 'no piece has these ids any more: delete their files from public/assets/parts/')
  for (const p of PARTS) {
    const info = read(new URL(`${p.id}.glb`, dir))
    const want = [0, 1].flatMap(lod => Array.from({ length: p.links + extras(p) }, (_, i) => `${p.id}#${i}@${lod}`))
    assert.deepEqual(
      info.nodes.map(n => n.name).sort(),
      want.sort(),
      `its model is older than its entry. Run: node blender/build.mjs parts:${p.id}`,
    )
  }
})

// Pieces from many files are drawn as one mesh. One model whose normals are kept another way stops the game at start.
test('every model is packed the way the game reads it', () => {
  const files = (readdirSync(all, { recursive: true }) as string[]).filter(f => f.endsWith('.glb')).sort()
  assert.ok(files.length > PARTS.length)
  const loose = files.filter(f => {
    const g = read(new URL(f, all)),
      normals = (g.meshes ?? []).flatMap(m => m.primitives.map(p => g.accessors[p.attributes.NORMAL]))
    return (
      !g.extensionsRequired?.includes('EXT_meshopt_compression') ||
      normals.some(n => n && !(n.componentType === 5120 && n.normalized))
    )
  })
  assert.deepEqual(
    loose,
    [],
    'these were not written by export in blender/kit.py: build them again with node blender/build.mjs',
  )
})
