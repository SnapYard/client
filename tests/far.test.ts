import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { islandOf, ISLANDS, laterOf, modelsOf } from '../src/core/island.ts'
import { checkModels, farFile, isPack, MODELS } from '../src/core/models.ts'

const assets = new URL('../public/assets/', import.meta.url)
interface View {
  byteLength: number
  extensions: { EXT_meshopt_compression: { byteOffset: number; byteLength: number } & Record<string, unknown> }
}
interface Gltf {
  scenes: { nodes?: number[] }[]
  nodes?: { name: string; mesh: number }[]
  meshes?: {
    primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[]
  }[]
  accessors?: ({ bufferView: number } & Record<string, unknown>)[]
  bufferViews?: View[]
  materials?: { name: string }[]
}
/** A model file: what it says about itself, and the bytes that follow. */
function open(file: string) {
  const glb = readFileSync(new URL(`${file}.glb`, assets)),
    long = glb.readUInt32LE(12)
  return { gltf: JSON.parse(glb.subarray(20, 20 + long).toString()) as Gltf, bytes: glb.subarray(20 + long + 8) }
}
/** Everything that a model is drawn from, by name: its shapes as they are stored, byte for byte, and what each is made of. */
function models({ gltf, bytes }: ReturnType<typeof open>) {
  const out = new Map<string, unknown>()
  for (const n of gltf.scenes[0].nodes ?? []) {
    const node = gltf.nodes![n]
    out.set(
      node.name,
      gltf.meshes![node.mesh].primitives.map(p => ({
        mode: p.mode ?? 4,
        material: p.material === undefined ? null : gltf.materials![p.material].name,
        data: Object.entries({ ...p.attributes, indices: p.indices })
          .filter(([, a]) => a !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, a]) => {
            const { bufferView, ...accessor } = gltf.accessors![a!],
              { extensions, ...view } = gltf.bufferViews![bufferView],
              { byteOffset, ...packed } = extensions.EXT_meshopt_compression
            return {
              key,
              accessor,
              view: { ...view, byteOffset: 0 },
              packed,
              bytes: bytes.subarray(byteOffset, byteOffset + packed.byteLength).toString('base64'),
            }
          }),
      })),
    )
  }
  return out
}

test('beside every pack is a file of what it looks like from afar, the same byte for byte', () => {
  assert.ok(MODELS.length >= 3)
  for (const { pack } of MODELS) {
    const whole = models(open(pack)),
      far = models(open(farFile(pack))),
      want = [...whole.keys()].filter(k => k.endsWith('@1'))
    assert.ok(want.length, `${pack} has models for far off`)
    assert.deepEqual([...far.keys()], want, `${pack}: run node blender/build.mjs ${pack}`)
    for (const k of want) assert.deepEqual(far.get(k), whole.get(k), `${pack}: ${k} is not as in the pack`)
  }
})
test('making that file again changes nothing, and leaves the pack alone', t => {
  // The tool is plain Python. Where there is none, as on some Windows machines, the test above still holds the files to the pack.
  if (spawnSync('python3', ['--version']).status !== 0) return t.skip('needs python3')
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-far-'))
  try {
    for (const { pack } of MODELS) {
      copyFileSync(new URL(`${pack}.glb`, assets), join(dir, `${pack}.glb`))
      execFileSync('python3', [
        '-c',
        'import sys; sys.path.insert(0, sys.argv[1]); import far; far.far_of(sys.argv[2])',
        fileURLToPath(new URL('../blender/', import.meta.url)),
        join(dir, `${pack}.glb`),
      ])
      assert.ok(
        readFileSync(join(dir, `${pack}-far.glb`)).equals(readFileSync(new URL(`${farFile(pack)}.glb`, assets))),
      )
      assert.ok(readFileSync(join(dir, `${pack}.glb`)).equals(readFileSync(new URL(`${pack}.glb`, assets))))
    }
  } finally {
    rmSync(dir, { recursive: true })
  }
})
test('a destination’s pack comes after the start, and an island’s own with it', () => {
  assert.ok(laterOf(islandOf('island')).includes('forge'))
  assert.ok(laterOf(islandOf('desert')).includes('temple'))
  // The works hall is where Rivet Works starts: it is all there at once.
  assert.deepEqual(laterOf(islandOf('rivet-works')), [])
  assert.ok(modelsOf(islandOf('rivet-works')).includes('foundry'))
  for (const i of ISLANDS) {
    const later = laterOf(i)
    assert.ok(later.every(isPack), `${i.id}: only packs of landmarks can come later`)
    assert.ok(
      later.every(p => modelsOf(i).includes(p)),
      `${i.id}: what comes later is still among what it needs`,
    )
  }
})
test('no pack can take the name of a file of far models', () => {
  const [forge] = MODELS.filter(m => m.pack === 'forge')
  assert.deepEqual(checkModels({ ...forge, pack: 'forge-far' }, []), [
    'pack: a name that ends in -far is taken by the file of far models. Choose another',
  ])
  assert.deepEqual(checkModels(forge, []), [])
})
