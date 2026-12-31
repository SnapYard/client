import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { DESTINATIONS } from '../src/core/destination.ts'
import { HOME, ISLANDS } from '../src/core/island.ts'
import { farFile, MODELS } from '../src/core/models.ts'
import { inOrder } from '../src/places/order.ts'

const root = fileURLToPath(new URL('..', import.meta.url)),
  names = (folder: string) => readdirSync(join(root, folder)).filter(f => f.endsWith('.json')),
  fixture = (name: string) => JSON.parse(readFileSync(join(root, 'tests/fixtures', name), 'utf8'))
const check = (at: string) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(at, 'scripts/check-places.ts')], {
    encoding: 'utf8',
  })
  return { status, says: stdout, stderr }
}

// A copy of what the lists need, where files can be added and broken without the other tests seeing them.
const copy = mkdtempSync(join(tmpdir(), 'snapyard-places-'))
after(() => rmSync(copy, { recursive: true, force: true }))
for (const part of ['src/core', 'src/places', 'islands', 'scripts', 'package.json'])
  cpSync(join(root, part), join(copy, part), { recursive: true })
symlinkSync(join(root, 'node_modules'), join(copy, 'node_modules'), 'junction')
mkdirSync(join(copy, 'public/assets'), { recursive: true })
for (const m of MODELS)
  for (const file of [m.pack, farFile(m.pack)]) writeFileSync(join(copy, `public/assets/${file}.glb`), '')
const put = (path: string, v: unknown) =>
    writeFileSync(join(copy, path), typeof v === 'string' ? v : JSON.stringify(v, null, 2)),
  drop = (path: string) => rmSync(join(copy, path))

test('every file in islands/ is sound, is named after its id and is in the game', () => {
  const { status, says, stderr } = check(root)
  assert.equal(status, 0, `these files need mending:\n${says || stderr}`)
  assert.deepEqual(ISLANDS.map(i => `${i.id}.json`).sort(), names('islands').sort())
  assert.deepEqual(DESTINATIONS.map(d => `${d.id}.json`).sort(), names('islands/destinations').sort())
  assert.deepEqual(MODELS.map(m => `${m.pack}.json`).sort(), names('islands/models').sort())
})

test('the places that were there first keep their order, and a new one comes after them unless it says where', () => {
  const first = ['island', 'desert', 'blitz-bay', 'siege-isles', 'four-forts', 'beacon-keep', 'training-ground'],
    ids = ISLANDS.map(i => i.id)
  assert.equal(HOME.id, 'island', 'Green Isle is where the game starts: give your island an order above 0')
  assert.deepEqual(
    ids.filter(id => first.includes(id)),
    first,
  )
  const old = ['volcano-island', 'sunstone-temple']
  assert.deepEqual(
    DESTINATIONS.map(d => d.id).filter(id => old.includes(id)),
    old,
  )
  const files = { 'z.json': { order: 2 }, 'c.json': {}, 'b.json': {}, 'y.json': { order: 1.5 }, 'x.json': null }
  assert.deepEqual(inOrder(files), [files['y.json'], files['z.json'], files['b.json'], files['c.json']])
})

test('the browser is given the same files as Node', async () => {
  const server = await createServer({
    root,
    configFile: false,
    // Not the usual one, which `npm run dev` may be using.
    cacheDir: join(copy, '.vite'),
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, watch: null },
  })
  try {
    const code = async (url: string) => (await server.environments.client.transformRequest(url))!.code
    assert.match(await code('/src/core/island.ts'), /\/src\/places\/page\.ts/)
    const page = await code('/src/places/page.ts'),
      found = new Set([...page.matchAll(/islands\/[a-z0-9/-]+\.json/g)].map(m => m[0]))
    const want = ['islands', 'islands/destinations', 'islands/models'].flatMap(d => names(d).map(f => `${d}/${f}`))
    assert.deepEqual([...found].sort(), want.sort())
  } finally {
    await server.close()
  }
})

test('an island, a destination and a pack of models are in the game once their files are there', () => {
  const gull = fixture('gull-rock.json')
  put('islands/frost.json', fixture('frost.json'))
  put('islands/models/shrine.json', { pack: 'shrine', sites: { spire: { draw: [60, 400], size: 6, blocks: [] } } })
  put('public/assets/shrine.glb', '')
  put('public/assets/shrine-far.glb', '')
  put('islands/destinations/gull-rock.json', { ...gull, sites: [{ kind: 'spire', x: 0, z: 0 }] })
  const { status, says, stderr } = check(copy)
  assert.equal(status, 0, says + stderr)
  const lists = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { islandOf, ISLANDS, modelsOf } = await import('./src/core/island.ts'),
        { DESTINATIONS } = await import('./src/core/destination.ts')
      console.log(JSON.stringify([ISLANDS.map(i => i.id), DESTINATIONS.map(d => d.id), modelsOf(islandOf('${gull.world}'))]))`,
    ],
    { cwd: copy, encoding: 'utf8' },
  )
  assert.equal(lists.status, 0, lists.stderr)
  const [islands, destinations, models] = JSON.parse(lists.stdout) as string[][]
  assert.ok(islands.includes('frost'), islands.join())
  assert.ok(destinations.includes('gull-rock'), destinations.join())
  assert.ok(models.includes('shrine'))
})

test('a broken file is named, with its field, and the sound ones are still checked', () => {
  const says = (path: string, v: unknown, like: RegExp) => {
    put(path, v)
    const r = check(copy)
    drop(path)
    assert.equal(r.status, 1, r.stderr)
    assert.match(r.says, like)
    const others = r.says
      .trim()
      .split('\n')
      .filter(l => !l.startsWith(`${path}: `))
    assert.deepEqual(others, [], 'only the broken file is blamed')
  }
  const frost = fixture('frost.json'),
    gull = fixture('gull-rock.json'),
    shrine = { pack: 'bell', sites: { bell: { draw: [60, 400], size: 6, blocks: [] } } }
  says('islands/fog.json', '{ "id": ', /^islands\/fog\.json: is not JSON: /m)
  says('islands/fog.json', 'null', /^islands\/fog\.json: should be a group of fields/m)
  says('islands/fog.json', { ...frost, id: 'fog', order: -1 }, /^islands\/fog\.json: order should be a number from 0/m)
  says('islands/fog.json', { ...frost, id: 'mist' }, /^islands\/fog\.json: id is mist, and the file is called fog/m)
  says('islands/fog.json', { ...frost, id: 'desert' }, /id is desert, and islands\/desert\.json has that already/)
  const place = 'islands/destinations/fog.json'
  says(place, { ...gull, id: 'fog', at: 'here' }, /^islands\/destinations\/fog\.json: at should be a list/m)
  says(place, { ...gull, id: 'fog', finds: 3, puzzles: 'x' }, /^islands\/destinations\/fog\.json: finds should be/m)
  // And how things stand, once the file is right in itself.
  const there = { ...gull, id: 'fog', at: [-560, 420] },
    [{ x, z }] = gull.builds,
    brazier = { kind: 'brazier', x: 48, y: 90, z: 52 }
  says(
    'islands/fog.json',
    { ...frost, id: 'fog', landmarks: [brazier] },
    /^islands\/fog\.json: landmarks\[0\]: the brazier/m,
  )
  says(place, { ...there, builds: [...gull.builds, ...gull.builds] }, /fog\.json: builds\[1\] runs into builds\[0\]/)
  says(
    place,
    { ...there, people: [{ ...gull.people[0], walk: [[x, z]] }] },
    /fog\.json: Marlo would walk through builds\[0\]/,
  )
  says('islands/models/bell.json', { ...shrine, sites: 4 }, /^islands\/models\/bell\.json: sites should be/m)
  says('islands/models/bell.json', { pack: 'bell' }, /^islands\/models\/bell\.json: sites is missing/m)
  says(place, { ...gull, id: 'fog', at: undefined }, /^islands\/destinations\/fog\.json: at is missing/m)
  says('islands/fog.json', { id: 'fog' }, /^islands\/fog\.json: heights is missing/m)
  says('islands/models/bell.json', shrine, /no public\/assets\/bell\.glb\. Run: node blender\/build\.mjs bell/)
  // A pack is two files: its models, and what they look like from afar, which an island starts with.
  put('public/assets/bell.glb', '')
  says('islands/models/bell.json', shrine, /no public\/assets\/bell-far\.glb\. Run: node blender\/build\.mjs bell/)
  drop('public/assets/bell.glb')
  says('islands/models/gong.json', shrine, /^islands\/models\/gong\.json: pack is bell, and the file is called gong/m)
})
