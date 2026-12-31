// Clothes that nobody wears at the start come after it. What the start waits for, and that nobody is drawn before their clothes are here.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { staff } from '../src/core/engineering/crew.ts'
import { HEROES, RAIDERS } from '../src/core/heroes.ts'
import { ISLANDS, islandOf } from '../src/core/island.ts'
import { CLOTHES } from '../src/core/look/files.ts'
import { DESERT_OUTFITS, lookOf, OUTFITS, startLook, type Look } from '../src/core/look.ts'
import type { Game } from '../src/game/game.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import type { Stage } from '../src/render/stage.ts'
import type { Sim } from '../src/core/sim.ts'
import { holdings } from '../wardrobe.ts'
import './on-foot.ts'

// The page round the game is only pretended, and Vite fills in where the files are when the game is built.
const PAGE = `
  export const said = [], opened = [], sound = { tick() {}, deny() {} }, map = {}
  export const ui = { toast: t => said.push(t), unsay: t => said.push('-' + t), aside() {}, wheel: {} }
  export const wardrobe = { isOpen: false, open: () => opened.push('open') }`
registerHooks({
  load(url, context, next) {
    if (url.endsWith('/src/game/page.ts')) return { format: 'module', shortCircuit: true, source: PAGE }
    const got = next(url, context)
    if (!url.endsWith('/src/asset.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
  },
})
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false }),
  requestAnimationFrame: (done: () => void) => setImmediate(done),
})
const { Closet, filesOf, packed } = await import('../src/render/closet.ts'),
  { loadAssets } = await import('../src/render/assets.ts'),
  { People } = await import('../src/render/people.ts'),
  { Dressing } = await import('../src/game/dressing.ts'),
  { worn } = await import('../src/render/dress.ts'),
  page = (await import('../src/game/page.ts')) as unknown as { said: string[]; opened: string[] }

const holds = holdings(),
  /** The files that these models are in, wherever somebody has moved them. */
  having = (...items: string[]) => CLOTHES.filter(kind => holds[kind].some(i => items.includes(i))),
  START = having('head/hardhat', 'hair/curls', 'shirt/dungarees', 'glider/delta', 'gear/winch', 'gear/harpoon'),
  DRESSED = lookOf({ head: 'cap', hair: 'none', shirt: 'plain', glider: 'kite', held: 'sword' }),
  settle = async () => {
    for (let i = 0; i < 200; i++) await new Promise(setImmediate)
  }

const parse = (kind: string) => {
  const b = readFileSync(new URL(`../public/assets/wardrobe/${kind}.glb`, import.meta.url))
  return new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')
}
const nameOf = (node: THREE.Object3D) => (node.userData.name as string | undefined) ?? node.name,
  piecesOf = (node: THREE.Object3D) => {
    const out: Piece[] = []
    node.traverse(o => {
      if (o instanceof THREE.Mesh) out.push({ geometry: o.geometry, material: o.material.name })
    })
    return out
  }
/** Clothes that come from the real files, once `line` lets them. The rests between two tries take no time. */
function closet(later: string[]) {
  const line = { open: Promise.resolve(), lost: false, asked: [] as string[], rests: 0 },
    clothes = new Closet(
      later,
      {
        nameOf,
        piecesOf,
        wait: async () => void line.rests++,
        fetch: async kind => {
          line.asked.push(kind)
          await line.open
          if (line.lost) throw new Error('The line was cut')
          return parse(kind)
        },
      },
      holds,
    )
  return { line, clothes }
}
/** A line that brings nothing until it is told to. */
function held(line: { open: Promise<void> }) {
  let go = () => {}
  line.open = new Promise(done => (go = done))
  return () => go()
}

test('the start waits for the clothes that somebody has on, and for no others', () => {
  const [now, later] = packed(islandOf('island'), startLook(), holds)
  assert.deepEqual(now, START)
  assert.deepEqual([...now, ...later].sort(), [...CLOTHES].sort(), 'the others come later, each once')
  assert.deepEqual(
    packed(islandOf('island'), DRESSED, holds)[0],
    having('head/cap', 'glider/kite', 'held/sword', 'gear/winch', 'gear/harpoon'),
  )
})

test('whoever an island draws at once is dressed at the start', () => {
  for (const [island, cast] of [
    ['beacon-keep', HEROES],
    ['four-forts', RAIDERS],
    ['rivet-works', staff],
  ] as const) {
    const [now] = packed(islandOf(island), startLook(), holds)
    for (const { name, look } of cast)
      for (const kind of filesOf([look], holds)) assert.ok(now.includes(kind), `${island}, ${name}: ${kind}`)
  }
  assert.deepEqual(packed(islandOf('blitz-bay'), startLook(), holds), [CLOTHES, []], 'the teams’ kits are not listed')
})

test('without word of what is in the files, or of what is worn, the start waits for all', () => {
  assert.deepEqual(packed(islandOf('island'), startLook(), null), [CLOTHES, []])
  assert.deepEqual(packed(islandOf('island'), undefined, holds), [CLOTHES, []])
  const [now] = packed(islandOf('island'), startLook(), { ...holds, masks: undefined as unknown as string[] })
  assert.ok(now.includes('masks'), 'and for a file that nothing is known of')
})

test('the game asks for just those files before it starts', async t => {
  const asked: string[] = []
  Object.assign(globalThis, { __WARDROBE__: holds })
  t.after(() => Object.assign(globalThis, { __WARDROBE__: undefined }))
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const kind = url.match(/wardrobe\/(.+)\.glb$/)?.[1]
    if (kind) asked.push(kind)
    return new Response(
      url.endsWith('.json')
        ? '{"sun":[0,1,0],"horizon":[1,1,1]}'
        : '{"asset":{"version":"2.0"},"scene":0,"scenes":[{}]}',
    )
  })
  t.mock.method(HDRLoader.prototype, 'createDataTexture', () => new THREE.DataTexture())
  t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => new THREE.Texture())
  const { clothes } = await loadAssets(islandOf('island'), () => {}, false, startLook())
  assert.deepEqual(asked.sort(), START)
  assert.ok(clothes.has(startLook()) && !clothes.has(DRESSED) && !clothes.has())
  await clothes.rest()
  assert.deepEqual(asked.sort(), CLOTHES)
  assert.ok(clothes.has())
})

test('a look is whole as soon as the closet says that it is here', async () => {
  const all = closet(CLOTHES)
  await all.clothes.rest()
  const wears = (wardrobe: Assets['wardrobe'], l: Look) =>
    worn({ figure: new Map(), wardrobe } as Assets, l, true).length
  for (const { name, look } of [...OUTFITS, ...DESERT_OUTFITS, ...HEROES]) {
    const { clothes, line } = closet(CLOTHES)
    await clothes.ready([look])
    assert.equal(wears(clothes.models, look), wears(all.clothes.models, look), name)
    assert.deepEqual(line.asked, filesOf([look], holds), `${name}: nothing else was fetched for it`)
  }
})

test('the rest comes one file at a time, and what is asked for does not wait for its turn', async () => {
  const { clothes, line } = closet([...CLOTHES]),
    go = held(line)
  void clothes.rest()
  await settle()
  assert.deepEqual(line.asked, [CLOTHES[0]])
  const ready = clothes.ready([DRESSED])
  await settle()
  assert.deepEqual(new Set(line.asked), new Set([CLOTHES[0], ...filesOf([DRESSED], holds)]))
  go()
  await ready
  assert.ok(clothes.has(DRESSED))
})

test('a file that is lost is asked for again until it comes', async t => {
  t.mock.method(console, 'error', () => {})
  const { clothes, line } = closet(['hats'])
  let failed = 0
  line.lost = true
  await clothes.ready([DRESSED], () => {
    assert.ok(!clothes.has(DRESSED))
    if (++failed === 3) line.lost = false
  })
  assert.deepEqual([failed, line.rests, line.asked.length], [3, 3, 4])
  assert.ok(clothes.has(DRESSED))
})

function crowd(later: string[]) {
  const { clothes, line } = closet(later),
    assets = {
      figure: new Map(),
      wardrobe: clothes.models,
      clothes,
      plastic: new THREE.Texture(),
    } as unknown as Assets,
    stage = { scene: new THREE.Scene(), adopt() {}, release() {} } as unknown as Stage
  return { clothes, line, stage, people: new People({ worms: { list: [] } } as unknown as Sim, assets, stage) }
}
/** Lets go of the line, and waits until all has come. */
async function arrive(go: () => void, clothes: InstanceType<typeof Closet>) {
  go()
  await clothes.ready()
  await settle()
}

test('a friend is drawn when all that they wear is here, and not before', async () => {
  const { clothes, line, stage, people } = crowd([...CLOTHES]),
    go = held(line)
  people.add(1, startLook())
  people.add(2, startLook())
  people.wear(1, DRESSED)
  people.remove(2)
  await settle()
  assert.equal(people.figure(1), undefined)
  assert.equal(stage.scene.children.length, 0, 'nothing of them is in the picture')
  await arrive(go, clothes)
  assert.deepEqual(people.figure(1)!.wears, DRESSED, 'in what they wear by now')
  assert.equal(people.figure(2), undefined, 'and whoever has left does not come back')
})

test('a friend who changes goes on in the old clothes until the new ones are here', async () => {
  const { clothes, line, people } = crowd(CLOTHES.filter(k => !START.includes(k))),
    look = startLook(),
    go = held(line)
  people.add(1, look)
  await settle()
  const figure = people.figure(1)!
  people.wear(1, DRESSED)
  await settle()
  assert.equal(figure.wears, look)
  people.wear(1, look)
  await arrive(go, clothes)
  assert.equal(figure.wears, look, 'back in the first before the second came')
  people.wear(1, DRESSED)
  await settle()
  assert.equal(figure.wears, DRESSED)
})

test('the shaders of other figures are there from the start, for every finish, and nobody is seen for it', async () => {
  const { clothes, stage, people } = crowd([...CLOTHES])
  await clothes.ready([startLook()])
  people.warm(startLook())
  const batches = stage.scene.children.filter(o => o instanceof THREE.BatchedMesh),
    names = batches.map(b => (b.material as THREE.Material).name).sort()
  assert.deepEqual(names, ['figure', 'figure-glass', 'figure-glow', 'figure-metal'])
  assert.ok(
    stage.scene.children.every(o => !o.visible),
    'nothing of it shows',
  )
})

test('clothes that cannot be made ahead keep nobody after them from being drawn', async t => {
  const said = t.mock.method(console, 'error', () => {}),
    { clothes, line, people } = crowd([...CLOTHES]),
    go = held(line),
    { models } = clothes,
    get = models.get.bind(models)
  let broken = true
  // Whatever is made ahead first goes wrong, once.
  t.mock.method(models, 'get', (name: string) => {
    if (broken && clothes.has(DRESSED)) {
      broken = false
      throw new Error('A model that cannot be read')
    }
    return get(name)
  })
  people.add(1, DRESSED)
  people.add(2, startLook())
  await arrive(go, clothes)
  assert.ok(!broken, 'it did go wrong')
  assert.equal(said.mock.callCount(), 1, 'and was told of')
  assert.equal(people.figure(1)?.wears, DRESSED, 'they are drawn all the same')
  assert.ok(people.figure(2), 'and so is whoever came after them')
  people.add(3, DRESSED)
  await settle()
  assert.ok(people.figure(3))
})

function mirror(t: TestContext) {
  t.mock.method(console, 'error', () => {})
  page.said.length = page.opened.length = 0
  const { clothes, line } = closet(['hats']),
    game = {
      playing: false,
      driver: {},
      sim: { character: { pos: new THREE.Vector3() }, physics: { castShape: () => null } },
      input: { keys: new Set(), releasePointer() {} },
      view: { room: {} },
    },
    dressing = new Dressing(game as unknown as Game, { sun: new THREE.Vector3(0, 1, 0), clothes })
  return { clothes, line, game, dressing }
}
test('the wardrobe opens once everything is here, and says so meanwhile', async t => {
  const { clothes, line, dressing } = mirror(t),
    go = held(line)
  dressing.dress(true)
  dressing.dress(true)
  await settle()
  assert.deepEqual(page.opened, [])
  assert.equal(page.said.at(-1), 'Loading the wardrobe…')
  await arrive(go, clothes)
  assert.deepEqual(page.opened, ['open'], 'once')
  assert.ok(page.said.includes('-Loading the wardrobe…'), 'the message is taken away')
})
test('the wardrobe does not open on somebody who has gone in meanwhile', async t => {
  const { clothes, line, game, dressing } = mirror(t),
    go = held(line)
  dressing.dress(true)
  game.playing = true
  await arrive(go, clothes)
  assert.deepEqual(page.opened, [])
})

test('every file of clothes is in the list, and says what it holds', () => {
  assert.deepEqual(Object.keys(holds).sort(), [...CLOTHES].sort())
  for (const kind of CLOTHES)
    assert.ok(
      holds[kind].every(name => /^[a-z]+\/[a-z~-]+$/.test(name)),
      kind,
    )
  for (const island of ISLANDS)
    assert.equal(packed(island, startLook(), holds).flat().length, CLOTHES.length, island.id)
})
