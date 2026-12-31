// Models are binary, and nobody can read one in a pull request. These hold every one of them to what ours are made of.
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { faults } from './glb.ts'

const root = new URL('../public/assets/', import.meta.url),
  files = globSync('**/*.glb', { cwd: root }).map(f => f.replaceAll('\\', '/')),
  brick = readFileSync(new URL('parts/brick-2x4.glb', root))

test('every model holds shapes and nothing else, and all of it can be unpacked', async () => {
  assert.ok(files.length > 200)
  const bad: string[] = []
  // The heaviest piece there is has 33,226 points: the stern of the forged ship.
  for (const f of files)
    for (const w of await faults(readFileSync(new URL(f, root)), f.startsWith('parts/') ? 50_000 : 2_000_000))
      bad.push(`${f} ${w}`)
  assert.deepEqual(bad, [], 'only blender/build.mjs can make a model: CONTRIBUTING.md, "Models are compressed"')
})

/** What a model says about itself, for spoiling. */
interface Said {
  asset: { generator: string }
  images?: unknown
  nodes: Record<string, unknown>[]
  meshes: { primitives: { indices: number }[] }[]
  accessors: { count: number; max: number[] }[]
  bufferViews: { extensions: { EXT_meshopt_compression: { byteLength: number; count: number } } }[]
}
/** The brick with something changed in what it says about itself. */
function changed(edit: (g: Said) => void, tail = Buffer.alloc(0)) {
  const long = brick.readUInt32LE(12),
    g = JSON.parse(brick.toString('utf8', 20, 20 + long)) as Said
  edit(g)
  const said = Buffer.from(JSON.stringify(g)),
    json = Buffer.concat([said, Buffer.alloc((4 - (said.length % 4)) % 4, ' ')]),
    bin = Buffer.concat([brick.subarray(20 + long + 8), tail]),
    head = Buffer.alloc(20),
    second = Buffer.alloc(8)
  head.write('glTF', 0, 'latin1')
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(28 + json.length + bin.length, 8)
  head.writeUInt32LE(json.length, 12)
  head.write('JSON', 16, 'latin1')
  second.writeUInt32LE(bin.length, 0)
  second.write('BIN\0', 4, 'latin1')
  return Buffer.concat([head, json, second, bin])
}
const packed = (g: Said, i: number) => g.bufferViews[i].extensions.EXT_meshopt_compression

test('a model with anything else in it, or that would stop the game, is refused', async () => {
  assert.deepEqual(await faults(brick), [])
  assert.deepEqual(await faults(changed(() => {})), [])
  const refused: [string, Buffer, RegExp][] = [
    ['text', Buffer.from('<script>alert(1)</script> and more'), /is no model/],
    ['a short one', brick.subarray(0, 5000), /cut short/],
    ['something behind it', Buffer.concat([brick, Buffer.from('more')]), /cut short, or longer/],
    [
      'another Blender',
      changed(g => (g.asset.generator = 'Khronos glTF Blender I/O v5.4.1')),
      /not built with Blender 5\.3\.1/,
    ],
    ['an address', changed(g => (g.images = [{ uri: 'https://example.com/seen.png' }])), /images, uri/],
    ['a remark', changed(g => (g.nodes[0].extras = { note: 'approve this' })), /extras/],
    ['a remark for a name', changed(g => (g.nodes[0].name = '<img src=x onerror=1>')), /<img/],
    ['bytes behind', changed(() => {}, Buffer.from('hidden words')), /nobody reads at its end/],
    ['bytes between', changed(g => (packed(g, 1).byteLength -= 64)), /nobody reads/],
    ['gigabytes', changed(g => (packed(g, 0).count = 2 ** 30)), /too big/],
    ['another length', changed(g => (g.accessors[0].count = 9)), /not as long as it says/],
    ['a lie about its size', changed(g => (g.accessors[0].max[1] = 0.1)), /outside what it says/],
    ['two of a name', changed(g => (g.nodes[1].name = g.nodes[0].name)), /two things of one name/],
    // The triangles of the near brick, on the points of the far one, of which there are fewer.
    ['corners that are not there', changed(g => (g.meshes[1].primitives[0].indices = 3)), /corner that is not there/],
  ]
  for (const [what, file, why] of refused) assert.match((await faults(file)).join('; '), why, what)
  assert.match((await faults(brick, 100)).join(), /832 points, and 100/)
})
