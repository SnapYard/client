// When a destination's models and its light are asked for: not while the main menu shows, and in the world after a calm start.
// And baked light that did not come with its models: it is asked for until it does, and what waited for it is then made once with it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test, type TestContext } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { islandOf } from '../src/core/island.ts'
import { MODELS } from '../src/core/models.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Game } from '../src/game/game.ts'
import type { Assets } from '../src/render/assets.ts'
import type { BakedFiles } from '../src/render/baked.ts'
import { only } from './help.ts'

// Vite fills in where the files are when the game is built, and nothing here needs the page around the game.
registerHooks({
  load(url, context, next) {
    if (url.endsWith('/src/game/page.ts'))
      return {
        format: 'module',
        shortCircuit: true,
        source: 'export const said = [], ui = { toast: t => said.push(t) }',
      }
    const got = next(url, context)
    if (!url.endsWith('/src/asset.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
  },
})
const { loadAssets } = await import('../src/render/assets.ts'),
  { WorldRenderer } = await import('../src/render/world.ts'),
  { Arrivals } = await import('../src/game/arrivals.ts'),
  { packLight, packs } = await import('../src/render/late.ts')
await RAPIER.init()
// The forge is the place that comes late here, and the only one: what is asked for and when is counted.
only('volcano-island', 'sunstone-temple')
/** Seconds in the world before a destination that nobody is going to is fetched. */
const CALM = 5

interface Batch {
  meshes: THREE.InstancedMesh[]
}
interface Inside {
  coast: { batches: Map<string, { full?: Batch; plain: Batch }>; shades: Map<string, Batch> }
}
const file = (url: string) => {
  const b = readFileSync(new URL(`../public${url}`, import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}

/** A file of models with none in it. */
const NO_MODELS = '{"asset":{"version":"2.0"},"scene":0,"scenes":[{}]}'

/** An island as the game starts it, with its real models and light, on a line that loses whatever `lost` says. */
async function start(t: TestContext, id: string, lost: (url: string) => boolean) {
  const line = { lost, asked: [] as string[] },
    come = (url: string) => {
      line.asked.push(url)
      if (line.lost(url)) throw new Error('The line was cut')
      return file(url)
    }
  // Every file is fetched as bytes and then read (src/kept-store.ts). Pieces and clothes have no part in this: theirs are empty.
  t.mock.method(
    globalThis,
    'fetch',
    async (url: string) => new Response(/\/(parts\/.*|figure|wardrobe\/.*)\.glb$/.test(url) ? NO_MODELS : come(url)),
  )
  t.mock.method(HDRLoader.prototype, 'createDataTexture', () => new THREE.DataTexture())
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  // Nobody has to wait for the pauses between two tries.
  t.mock.method(globalThis, 'setTimeout', (done: () => void) => setImmediate(done))
  t.mock.method(console, 'error', () => {})
  Object.assign(globalThis, { requestAnimationFrame: (done: () => void) => setImmediate(done) })

  const assets = await loadAssets(islandOf(id), () => {}),
    scene = new THREE.Scene(),
    sim = new Sim(RAPIER, new Terrain(id)),
    world = new WorldRenderer(sim, assets, scene),
    adopted: THREE.Material[] = [],
    camera = new THREE.PerspectiveCamera(),
    stage = { camera, adopt: (made: THREE.Material[]) => adopted.push(...made) },
    arrivals = new Arrivals({ sim, world, stage } as unknown as Game, assets),
    { coast } = world as unknown as Inside
  /** Lets so many seconds go by, and whatever is asked for meanwhile come or fail. */
  const pass = async (seconds: number) => {
    for (let s = 0; s < seconds; s += 0.5) {
      arrivals.update(0.5)
      while ((arrivals as unknown as { busy: boolean }).busy) await new Promise(setImmediate)
    }
  }
  /** Every mesh that landmarks are drawn with, by landmark. */
  const drawn = () =>
    new Map(
      [...coast.batches].map(([key, { full, plain }]) => [
        key,
        [full, plain, coast.shades.get(key)].flatMap(b => b?.meshes ?? []),
      ]),
    )
  const stones = (key: string) =>
    drawn()
      .get(key)!
      .map(m => (m.material as THREE.Material).name)
  /** Somebody goes in from the main menu, and stands where they are until the calm start is over. */
  const enter = () => (arrivals.away(false), pass(CALM))
  return { line, assets, world, scene, camera, adopted, arrivals, pass, enter, drawn, stones }
}
type Started = Awaited<ReturnType<typeof start>>

const noLight = (url: string) => url.endsWith('.light')

/** The light comes: what stands in it is made anew, once, and nothing is left over of what was there or was not touched. */
async function relit(
  { assets, scene, adopted, pass, drawn, stones, line }: Started,
  first: string,
  keys: string[],
  rest = 20,
) {
  const before = drawn(),
    all = scene.children.length,
    gone = new Set<THREE.Object3D>()
  for (const mesh of [...before.values()].flat())
    mesh.addEventListener('dispose' as never, () => {
      assert.ok(!gone.has(mesh), 'thrown away once')
      gone.add(mesh)
    })
  adopted.length = line.asked.length = 0
  line.lost = () => false
  await pass(rest - 1)
  assert.deepEqual(line.asked, [], 'it rests before it asks again')
  await pass(2)
  assert.ok(line.asked.length > 0 && line.asked.every(noLight), 'only the light is fetched, and not the models again')
  assert.deepEqual([...assets.baked.keys()], [first])
  assert.equal(assets.owed.size, 0)
  const after = drawn()
  for (const [key, old] of before) {
    const now = after.get(key)!
    if (!keys.includes(key)) {
      assert.ok(old.length === now.length && old.every((m, i) => m === now[i]), `${key} has no part in it and stays`)
      assert.ok(!old.some(m => gone.has(m)))
      continue
    }
    assert.equal(now.length, old.length)
    assert.ok(!old.some(m => now.includes(m)), `${key} is made anew`)
    assert.ok(
      old.every(m => gone.has(m) && !m.parent),
      'and what it was is out of the picture and thrown away',
    )
    assert.ok(now.every(m => m.parent))
    assert.ok(stones(key).includes('stone') && !stones(key).includes('nature'), `${key}: ${stones(key)}`)
  }
  assert.equal(scene.children.length, all, 'nothing is left over')
  const worn = new Set(keys.flatMap(k => after.get(k)!.map(m => m.material as THREE.Material)))
  assert.equal(adopted.filter(m => m.name === 'stone').length, keys.length * 2)
  for (const m of worn) if (m.name === 'stone') assert.ok(adopted.includes(m), 'the stage has every new material')
  return after
}
/** Nothing more is fetched or made. */
async function quiet({ assets, world, adopted, pass, drawn, line }: Started, was: Map<string, THREE.Object3D[]>) {
  adopted.length = line.asked.length = 0
  await pass(60)
  assert.deepEqual([line.asked, adopted], [[], []])
  assert.deepEqual(world.landed(assets), [])
  for (const [key, now] of drawn()) assert.ok(now.every((m, i) => m === was.get(key)![i]))
}

test('a destination whose light is lost has its models at once, and its light when the line is back', async t => {
  const all = await start(t, 'island', noLight),
    { assets, pass, enter, stones, line, camera, drawn } = all
  assert.deepEqual([...assets.later], ['forge'])
  assert.equal(assets.owed.size, 0, 'light that nobody has asked for yet is not owed')
  await enter()
  assert.equal(assets.later.size, 0)
  assert.ok(assets.scenery.has('forge@0'))
  assert.deepEqual([...assets.owed], ['forge'])
  assert.equal(assets.baked.size, 0)
  assert.ok(!stones('forge').includes('stone'))
  const plain = drawn()
  // It fails for ten minutes: it is asked for ever more seldom, and nothing is made anew for nothing.
  const times: number[] = []
  for (let s = 1; s <= 600; s++) {
    line.asked.length = 0
    await pass(1)
    const tries = line.asked.filter(u => u.endsWith('forge-air.light')).length
    if (tries) times.push(s)
    assert.ok(tries === 0 || tries === 4, 'four tries each time')
  }
  assert.deepEqual(times, [20, 60, 140, 300, 600])
  assert.deepEqual([...assets.owed], ['forge'])
  for (const [key, now] of drawn()) assert.ok(now.every((m, i) => m === plain.get(key)![i]))
  // However far off somebody is by then.
  camera.position.set(-5000, 0, 0)
  await quiet(all, await relit(all, 'forge', ['forge', 'forgeHall', 'forgeDock'], 300))
})

test('light that is lost at the start of the game is owed as well', async t => {
  const all = await start(t, 'rivet-works', noLight),
    { assets, stones } = all
  assert.equal(assets.later.size, 0)
  assert.deepEqual([...assets.owed], ['foundry'])
  assert.ok(!stones('foundry').includes('stone'))
  await quiet(all, await relit(all, 'foundry', ['foundry']))
})

test('when all goes well it comes with the models, and nothing is owed', async t => {
  const all = await start(t, 'island', () => false),
    { assets, enter, stones, drawn } = all
  await enter()
  assert.deepEqual([assets.later.size, assets.owed.size], [0, 0])
  assert.deepEqual([...assets.baked.keys()], ['forge'])
  assert.ok(stones('forge').includes('stone'))
  await quiet(all, drawn())
})

test('models that do not come are asked for again after a rest, and then nothing is owed either', async t => {
  const all = await start(t, 'island', url => url.endsWith('/forge.glb')),
    { assets, pass, enter, stones, line, drawn } = all
  await enter()
  assert.deepEqual([[...assets.later], assets.owed.size, assets.baked.size], [['forge'], 0, 0])
  line.asked.length = 0
  line.lost = () => false
  await pass(19)
  assert.deepEqual(line.asked, [])
  await pass(2)
  assert.deepEqual([assets.later.size, assets.owed.size], [0, 0])
  assert.ok(stones('forge').includes('stone'))
  await quiet(all, drawn())
})

/**
 * Only who is asked for what, and when: packs whose light is owed, and destinations whose models are still to come, so many
 * meters `off`. The main menu shows until somebody goes in.
 */
function owing(t: TestContext, dark: string[], later: string[] = [], off = 5000) {
  t.mock.method(console, 'error', () => {})
  const asked: [second: number, what: string][] = [],
    lost = new Set(dark.concat(later)),
    held = { scenery: new Map(), baked: new Map(), later: new Set(later), owed: new Set(dark) },
    position = new THREE.Vector3(),
    line = { open: Promise.resolve() },
    landed = { times: 0 }
  let now = 0
  /** Models that are asked for from now on are on their way until this is called. */
  const hold = () => {
    let come!: () => void
    line.open = new Promise<void>(done => (come = done))
    return come
  }
  const ensurePack = packs(held, {
    fetchModels: async pack => {
      asked.push([now, `${pack}.glb`])
      await line.open
      return []
    },
    fetchLight: async light => {
      const pack = MODELS.find(m => m.light === light)!.pack
      asked.push([now, pack])
      if (lost.has(pack)) throw new Error('The line was cut')
      return { light } as BakedFiles
    },
    nameOf: () => '',
    piecesOf: () => [],
  })
  const offshore = later.map(pack => ({
      spec: { name: pack, sites: [{ kind: packLight(pack)!.of[0].site }] },
      x: off,
      z: 0,
    })),
    world = { landed: () => (landed.times++, []), lacking: false },
    game = { sim: { terrain: { offshore } }, stage: { camera: { position }, adopt() {} }, world },
    arrivals = new Arrivals(game as unknown as Game, { ...held, ensurePack } as unknown as Assets)
  /** Goes on until this second, and says what was asked for on the way. Not `settled`, it does not wait for what is held. */
  const until = async (second: number, settled = true) => {
    asked.length = 0
    while (now < second) {
      now += 0.5
      arrivals.update(0.5)
      while (settled && (arrivals as unknown as { busy: boolean }).busy) await new Promise(setImmediate)
    }
    return [...asked]
  }
  return { held, lost, position, world, landed, arrivals, hold, until }
}
test('each pack has a rest of its own, and light that comes makes that of the others short again', async t => {
  const { held, lost, until } = owing(t, ['forge', 'temple'])
  // Both at once, and one at a time: the second is asked for at the next look.
  assert.deepEqual(await until(200), [
    [20, 'forge'],
    [20.5, 'temple'],
    [60, 'forge'],
    [60.5, 'temple'],
    [140, 'forge'],
    [140.5, 'temple'],
  ])
  lost.delete('temple')
  assert.deepEqual(await until(300.5), [
    [300, 'forge'],
    [300.5, 'temple'],
  ])
  assert.deepEqual([...held.owed], ['forge'])
  assert.deepEqual(await until(400), [
    [320.5, 'forge'],
    [360.5, 'forge'],
  ])
  lost.clear()
  assert.deepEqual(await until(2000), [[440.5, 'forge']])
  assert.equal(held.owed.size, 0)
})
test('light that never comes holds up nobody, and rests shortly again when another pack is owed its own', async t => {
  const { held, position, arrivals, until } = owing(t, ['foundry'], ['forge', 'temple'])
  arrivals.away(false)
  // The nearest destination comes wherever it is. The other waits for somebody to be on the way.
  assert.deepEqual(await until(CALM), [
    [CALM, 'forge.glb'],
    [CALM, 'forge'],
  ])
  assert.deepEqual([...held.owed], ['foundry', 'forge'])
  assert.deepEqual((await until(400)).slice(-2), [
    [300 + CALM, 'foundry'],
    [300.5 + CALM, 'forge'],
  ])
  position.set(4900, 0, 0)
  assert.deepEqual(await until(425), [
    [400.5, 'temple.glb'],
    [400.5, 'temple'],
    [420.5, 'foundry'],
    [421, 'forge'],
    [421.5, 'temple'],
  ])
})

test('nothing of a destination is asked for while the main menu shows, and in the world not before a calm start', async t => {
  const { arrivals, until } = owing(t, [], ['forge'])
  // However long it shows: another island may yet be chosen there.
  assert.deepEqual(await until(600), [])
  arrivals.away(false)
  assert.deepEqual(await until(600 + CALM - 0.5), [], 'the first moments in the world have enough to do')
  assert.deepEqual(await until(600 + CALM), [
    [600 + CALM, 'forge.glb'],
    [600 + CALM, 'forge'],
  ])
})
test('whoever is on the way to it within reach does not wait for the calm start to be over', async t => {
  // As far off as Volcano Island is from where Green Isle starts: within reach wherever somebody stands there.
  const { arrivals, position, until } = owing(t, [], ['forge'], 615)
  arrivals.away(false)
  assert.deepEqual(await until(1), [], 'standing within reach is not being on the way')
  position.set(30, 0, 0)
  assert.deepEqual(await until(2), [], 'nor are a few steps')
  position.set(45, 0, 0)
  assert.deepEqual(await until(2.5), [
    [2.5, 'forge.glb'],
    [2.5, 'forge'],
  ])
  // Out of reach it is as it was: the nearest wherever it is, but only after the calm start.
  const far = owing(t, [], ['forge'])
  far.arrivals.away(false)
  await far.until(1)
  far.position.set(4000, 0, 0)
  assert.deepEqual(await far.until(2), [])
  far.position.set(4150, 0, 0)
  assert.deepEqual(await far.until(2.5), [
    [2.5, 'forge.glb'],
    [2.5, 'forge'],
  ])
})
test('somebody who left the game at a destination has it while the main menu still shows', async t => {
  // They are there the moment they go in.
  const near = owing(t, [], ['forge'], 250)
  assert.deepEqual(await near.until(0.5), [
    [0.5, 'forge.glb'],
    [0.5, 'forge'],
  ])
  // Further out than that, but right in front of something of it.
  const before = owing(t, [], ['forge'], 400)
  assert.deepEqual(await before.until(60), [])
  before.world.lacking = true
  assert.deepEqual(await before.until(60.5), [
    [60.5, 'forge.glb'],
    [60.5, 'forge'],
  ])
})
test('what is on its way when somebody goes back to the main menu comes all the same, and is asked for once', async t => {
  const { arrivals, held, lost, landed, hold, until } = owing(t, [], ['forge'])
  lost.clear()
  const come = hold()
  arrivals.away(false)
  assert.deepEqual(await until(CALM, false), [
    [CALM, 'forge.glb'],
    [CALM, 'forge'],
  ])
  arrivals.away(true)
  assert.deepEqual(await until(60, false), [])
  arrivals.away(false)
  assert.deepEqual(await until(120, false), [], 'nor a second time, back in the world')
  arrivals.away(true)
  come()
  assert.deepEqual(await until(121), [])
  assert.deepEqual([held.later.size, held.owed.size, landed.times], [0, 0, 1], 'it is put up though the menu shows')
  arrivals.away(false)
  assert.deepEqual(await until(600), [], 'and nothing is left to ask for')
})
test('light that a destination is owed waits while the main menu shows, and that of the island itself does not', async t => {
  const { arrivals, held, position, until } = owing(t, ['foundry'], ['forge'])
  arrivals.away(false)
  await until(CALM)
  assert.deepEqual([...held.owed], ['foundry', 'forge'])
  arrivals.away(true)
  const home = await until(400)
  assert.ok(home.length > 2 && home.every(([, what]) => what === 'foundry'), JSON.stringify(home))
  // Unless somebody left the game at the place.
  position.set(4800, 0, 0)
  assert.deepEqual(await until(400.5), [[400.5, 'forge']])
  position.set(0, 0, 0)
  const far = await until(800)
  assert.ok(far.length > 0 && far.every(([, what]) => what === 'foundry'), JSON.stringify(far))
  arrivals.away(false)
  assert.deepEqual(await until(800.5), [[800.5, 'forge']])
})
test('whoever waits at a destination whose models failed is told so, until they are asked for again', async t => {
  t.mock.method(console, 'error', () => {})
  const { said } = (await import('../src/game/page.ts')) as unknown as { said: string[] },
    offshore = [{ spec: { name: 'Volcano Island', sites: [{ kind: 'forge' }] }, x: 0, z: 0 }],
    arrivals = new Arrivals(
      {
        sim: { terrain: { offshore } },
        stage: { camera: { position: new THREE.Vector3() } },
        world: { lacking: true },
      } as unknown as Game,
      {
        later: new Set(['forge']),
        owed: new Set(),
        ensurePack: () => Promise.reject(Error('The line was cut')),
      } as unknown as Assets,
    ),
    look = async () => {
      said.length = 0
      arrivals.update(0.5)
      await new Promise(setImmediate)
      return said.join()
    }
  assert.equal(await look(), 'Loading Volcano Island…')
  assert.match(await look(), /^Volcano Island did not load\. Check your connection/)
  for (let i = 0; i < 38; i++) await look()
  assert.equal(await look(), 'Loading Volcano Island…')
})
test('on the island itself nothing of its destination is fetched at the main menu, and all of it after the calm start', async t => {
  const { assets, arrivals, pass, line, stones } = await start(t, 'island', () => false),
    ofIt = () => line.asked.filter(url => /\/forge(\.glb|-[a-z-]+\.light)$/.test(url))
  assert.ok(
    line.asked.some(url => url.endsWith('/forge-far.glb')),
    'what it looks like from afar came with the start',
  )
  await pass(120)
  assert.deepEqual(ofIt(), [])
  arrivals.away(false)
  await pass(CALM - 0.5)
  assert.deepEqual([ofIt(), [...assets.later]], [[], ['forge']])
  await pass(0.5)
  assert.ok(ofIt().some(url => url.endsWith('/forge.glb')) && ofIt().some(noLight), JSON.stringify(ofIt()))
  assert.deepEqual([assets.later.size, assets.owed.size], [0, 0])
  assert.ok(stones('forge').includes('stone'))
})
