import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { LISTED } from '../relay/options.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { ISLANDS } from '../src/core/island.ts'
import type { Kit } from '../src/core/kit.ts'
import { OUTFITS, tidy } from '../src/core/look.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { VERSION } from '../src/net/messages.ts'
import { only } from './help.ts'
import { given, taken } from './browser.ts'

// What the browser keeps, with a browser of our own: no page, and storage with as much room as a test likes.
const kept = new Map<string, string>()
let room = Infinity
const SAVE = 'snapyard-3',
  used = (but: string) => [...kept].reduce((n, [k, v]) => n + (k === but ? 0 : v.length), 0)
/** Something on a page, as far as a row of buttons needs it. */
const part = (): object => ({ dataset: {}, style: {}, append() {}, setAttribute() {}, replaceChildren() {} })
Object.assign(globalThis, {
  visualViewport: null,
  __BUILD__: 'test',
  __RECORDED__: [],
  localStorage: {
    getItem: (k: string) => given(kept.get(k)),
    setItem(k: string, v: string) {
      if (used(k) + taken(v).length > room) throw Error('full')
      kept.set(k, taken(v))
    },
  },
  location: { pathname: '/' },
  matchMedia: () => ({ matches: false }),
  addEventListener() {},
  window: globalThis,
  document: { addEventListener() {}, body: { classList: { toggle() {} } }, createElement: part },
})
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export const ISLAND = { id: 'island' }, WORLD = 'island', here = {}, settings = {}, page = { going: 'island' }
  export let visit = null
  export const visiting = on => (visit = on)
  export const sound = { tick: no, snap: no, pull: no, deny: no }, tags = {}, map = {}, keysWindow = {}
  export const wardrobe = { look: {}, saved: [] }, friends = {}, games = {}, together = {}, ACCOUNTS = '', RELAY = '', CODE = '', hud = null, fray = null, lap = null, music = null
  export const ui = { kits: [], building: no, hotbar: no, setColor: no, toast: t => said.push(t) }
`)}`
const STUBS: [end: string, url: string][] = [
  ['/page.ts', stub],
  ['.css', 'data:text/javascript,'],
  // Only Vite can gather its pictures.
  ['/menu.ts', 'data:text/javascript,export class Menu {}'],
]
registerHooks({
  resolve(s, c, next) {
    const url = STUBS.find(([end]) => s.endsWith(end))?.[1]
    return url ? { url, shortCircuit: true, format: 'module' } : next(s, c)
  },
})
await RAPIER.init()
// What an older save gains is counted here with Volcano Island alone: another destination's puzzle is one more of the same.
only('volcano-island')
const page = await import(stub),
  store = await import('../src/game/store.ts'),
  { Game } = await import('../src/game/game.ts'),
  { Yard } = await import('../src/game/yard.ts'),
  { Together } = await import('../src/game/together.ts'),
  { Show } = await import('../src/game/show.ts'),
  { publicGames } = await import('../src/game/rooms.ts'),
  { Kits } = await import('../src/game/kits.ts'),
  { slots } = await import('../src/game/toolbox.ts'),
  { Ui } = await import('../src/ui/ui.ts')
const saved = () => JSON.parse(kept.get(SAVE)!)
/** Starts a test with this in the browser. */
const holds = (all: unknown) => {
  kept.clear()
  room = Infinity
  page.said.length = 0
  page.visiting(null)
  delete page.ISLAND.match
  kept.set(SAVE, JSON.stringify(all))
}

test('saving an island leaves what another tab has built on others', () => {
  holds({ world: 'island', places: { island: { yaw: 1 } } })
  const game = {
    sim: {
      build: { save: () => 'ours' },
      character: { pos: { toArray: () => [1, 2, 3] } },
    },
    driver: {},
    yard: { stocked: ['volcano-island'] },
    yaw: 2,
  }
  // Another tab, after this page has opened.
  kept.set(SAVE, JSON.stringify({ world: 'desert', places: { island: { yaw: 1 }, desert: { build: 'theirs' } } }))
  assert.ok(Game.prototype.save.call(game as never))
  assert.equal(saved().places.desert.build, 'theirs')
  assert.equal(saved().places.island.build, 'ours')
  assert.deepEqual(saved().places.island.stocked, ['volcano-island'])
})
test('a tab where nobody has played since leaves a newer island alone, and still keeps its settings', () => {
  let build = 'morning'
  const game = {
      idle: true,
      sim: {
        build: { save: () => build, clear() {} },
        character: { pos: { toArray: () => [1, 2, 3] }, teleport() {} },
        terrain: { heightAt: () => 0 },
        advance() {},
      },
      driver: { leave() {} },
      yard: { stocked: [] },
      yaw: 2,
      save: Game.prototype.save,
    },
    others = (text: string) =>
      kept.set(SAVE, JSON.stringify({ world: 'desert', slots: [], places: { island: { build: text } } })),
    plays = () => Together.prototype.advance.call({ game } as never, 0.1)
  holds({})
  // Nothing was there, so what this tab has is the island.
  assert.ok(game.save())
  assert.equal(saved().places.island.build, 'morning')
  others('evening')
  assert.ok(game.save())
  assert.equal(saved().places.island.build, 'evening')
  assert.deepEqual([saved().slots, saved().world], [[], 'island'])
  // Whoever goes on playing here keeps what they build, also when the game is paused before it is saved.
  build = 'night'
  plays()
  assert.ok(game.save())
  assert.equal(saved().places.island.build, 'night')
  // What is there is our own: it is written as ever.
  build = 'later'
  assert.ok(game.save())
  assert.equal(saved().places.island.build, 'later')
  others('morrow')
  game.save()
  assert.equal(saved().places.island.build, 'morrow')
  // Where there was no room, it is tried again.
  build = 'more'
  plays()
  room = 0
  assert.ok(!game.save())
  room = Infinity
  assert.ok(game.save())
  assert.equal(saved().places.island.build, 'more')
  // Clearing the island from the menu is meant, whatever is there.
  others('dawn')
  build = 'cleared'
  Yard.prototype.reset.call({ game, populate() {} } as never)
  assert.equal(saved().places.island.build, 'cleared')
})
test('a tab left at the main menu keeps its settings, and never puts its old island over what another tab has built', () => {
  /** A tab that has loaded and shows the main menu. */
  const tab = (sim: object) =>
    Object.assign(Object.create(Game.prototype), {
      sim: { character: { pos: { toArray: () => [1, 2, 3] } }, ...sim },
      driver: {},
      yard: { stocked: [] },
      idle: true,
    })
  const build = { save: () => 'old' },
    engineering = { book: () => 'old' },
    advance = () => {}
  for (const [sim, theirs, ours] of [
    [{ build, advance }, { build: 'new' }, 'build'],
    [{ build: {}, engineering, advance }, { engineering: 'new' }, 'engineering'],
  ] as const) {
    const start = () => {
      holds({ world: 'island', places: { island: theirs } })
      return tab(sim)
    }
    page.settings.sound = false
    assert.ok(start().save())
    assert.deepEqual(saved().places.island, theirs)
    assert.equal(saved().settings.sound, false)
    // Another island chosen in the menu is still where the next visit goes.
    page.page.going = 'desert'
    assert.ok(start().save())
    page.page.going = 'island'
    assert.deepEqual([saved().world, saved().places.island], ['desert', theirs])
    // Somebody has gone in, or friends are here: the world moves on, and now it is ours to save.
    const game = start()
    Together.prototype.advance.call({ game } as never, 0.1)
    assert.ok(game.save())
    assert.equal(saved().places.island[ours], 'old')
  }
  delete page.settings.sound
})
/** A tab that has just been opened here, with a store of its own, and somebody building this in it. */
let opened = 0
async function tab(build: string) {
  const own = await import(`../src/game/store.ts?tab${opened++}`)
  return {
    own,
    save: (idle = false) => own.writePlace('island', { build }, { world: 'island', slots: [] }, idle) as boolean,
  }
}
const there = () => saved().places.island
test('of two tabs that are both played in, the one that is behind never puts its island over the newer one', async () => {
  // Yesterday's save has no stamp. It loads, and the first to save it writes as ever.
  holds({ places: { island: { build: 'yesterday', yaw: 1 }, desert: { yaw: 3 } } })
  const a = await tab('a'),
    b = await tab('b')
  assert.equal(a.own.stored.places.island.build, 'yesterday')
  assert.ok(a.save() && a.save())
  assert.ok(!a.own.overtaken && there().stamp)
  assert.deepEqual(saved().places.desert, { yaw: 3 })
  // The other tab is behind now, for as long as it is open.
  for (let i = 0; i < 2; i++) {
    assert.ok(b.save(), 'its settings are kept')
    assert.deepEqual([there().build, b.own.overtaken], ['a', true])
  }
  assert.ok(a.save() && !a.own.overtaken)
  // One that is opened after that has the newer island, and goes on from it.
  const c = await tab('c')
  assert.ok(c.save() && !c.own.overtaken)
  assert.equal(there().build, 'c')
  // An older version leaves no stamp, and nobody is refused for that.
  kept.set(SAVE, JSON.stringify({ places: { island: { build: 'older' } } }))
  assert.ok(a.save() && !a.own.overtaken)
  assert.equal(there().build, 'a')
})
test('a tab that is alone is never refused', async () => {
  holds({})
  const a = await tab('a')
  assert.ok(a.save() && a.save(true) && a.save())
  assert.ok(!a.own.overtaken)
  kept.clear()
  assert.ok(a.save() && !a.own.overtaken)
  assert.equal(there().build, 'a')
  // Where there was no room, the next save is not taken for somebody else's.
  room = 0
  assert.ok(!a.save())
  room = Infinity
  assert.ok(a.save() && !a.own.overtaken)
})
test('closing a tab that nobody has played in since does not get in the way of the one that is played in', async () => {
  holds({})
  const old = await tab('old')
  old.save()
  const now = await tab('now')
  assert.ok(old.save(true))
  assert.ok(now.save() && !now.own.overtaken)
  assert.equal(there().build, 'now')
})
test('on an island never saved before, a tab that only closes takes nothing from the one that is played in', async () => {
  // Two tabs on a first visit. One is closed at its menu, before the other has saved for the first time.
  holds({})
  const [played, closed] = [await tab('played'), await tab('closed')]
  assert.ok(closed.save(true))
  assert.ok(played.save() && !played.own.overtaken)
  assert.equal(there().build, 'played')
  assert.ok(played.save() && !played.own.overtaken, 'and it goes on')
  // The other way around, the one that closes last leaves the island alone.
  assert.ok(closed.save(true))
  assert.equal(there().build, 'played')
  // Nobody plays in either: the first to save is kept, and whoever then begins to play goes on from there.
  holds({})
  const [a, b] = [await tab('a'), await tab('b')]
  assert.ok(a.save(true) && b.save(true) && a.save(true))
  assert.equal(there().build, 'a')
  assert.ok(b.save() && !b.own.overtaken)
  assert.equal(there().build, 'b')
  // By now the other is behind, if somebody plays in it after all.
  assert.ok(a.save() && a.own.overtaken)
  assert.equal(there().build, 'b')
  // Both played in: the first save is the one that stays.
  holds({})
  const [first, second] = [await tab('first'), await tab('second')]
  assert.ok(first.save() && second.save())
  assert.deepEqual([there().build, first.own.overtaken, second.own.overtaken], ['first', false, true])
})
test('that nothing is saved is said at once and about every two minutes, and that another tab is ahead once', () => {
  holds({ places: { island: { build: 'theirs', stamp: 'theirs' } } })
  const show = Object.assign(Object.create(Show.prototype), { unsaved: 0, behind: false }),
    says = (ok: boolean, times: number) => {
      page.said.length = 0
      for (let i = 0; i < times; i++) show.saved(ok)
      return [...page.said]
    },
    full = 'This browser has no room to save your island. Delete a saved build or start an island over'
  assert.deepEqual(says(false, 10), [full])
  assert.deepEqual(says(false, 10), [full])
  assert.deepEqual(says(true, 3), [])
  assert.deepEqual(says(false, 1), [full])
  assert.ok(store.writePlace('island', { yaw: 1 }, { world: 'island', slots: [] } as never))
  assert.ok(store.overtaken)
  assert.deepEqual(says(true, 3), [
    'This island was changed in another tab, so what you build here is not saved. Reload the page for the newer one',
  ])
  assert.deepEqual(says(true, 3), [])
})
test('clearing the island in a tab that is behind another says so, and claims nothing', () => {
  const opens = (stamp?: string) => {
      holds({ places: { island: { build: 'theirs', stamp } } })
      const game = {
        idle: true,
        sim: {
          build: { save: () => 'cleared', clear() {} },
          character: { pos: { toArray: () => [1, 2, 3] }, teleport() {} },
          terrain: { heightAt: () => 0 },
        },
        driver: { leave() {} },
        yard: { stocked: [] },
        save: Game.prototype.save,
      }
      Yard.prototype.reset.call({ game, populate() {} } as never)
      return [saved().places.island.build, ...page.said]
    },
    behind =
      'This island was changed in another tab, so what you build here is not saved. Reload the page for the newer one'
  assert.deepEqual(opens('another tab'), ['theirs', behind])
  assert.deepEqual(opens(), ['cleared', 'Island cleared'])
})
test('whatever a game says of itself on the list of open games is shown there', () => {
  const battle = (phase: string, contest = false) => ({ battle: { phase, contest, round: 3, spec: { waves: 12 } } }),
    match = (phase: string) => ({ match: { phase, round: 2 } }),
    football = (phase: string) => ({ football: { field: { phase } } }),
    sims = [
      {},
      ...['lobby', 'wave', 'rest', 'play', 'won'].map(p => battle(p)),
      battle('wave', true),
      ...['lobby', 'build', 'play', 'over'].map(match),
      ...['lobby', 'play', 'over'].map(football),
    ]
  page.ISLAND.name = 'Green Isle'
  for (const sim of sims) {
    let text = ''
    const door = { list: (t: string) => (text = t) }
    ;(Together.prototype as unknown as { announce(): void }).announce.call({
      public_: true,
      door,
      said: '',
      game: { sim },
    } as never)
    const { rooms } = publicGames([{ code: 'open', text, free: 1 }], new Map(), undefined, () => false)
    assert.equal(rooms[0].state, JSON.parse(text).s)
    assert.equal(JSON.parse(text).v, VERSION, 'a page of another version leaves it out')
    // The relay cuts off a host that says more than it takes.
    for (const { id, name } of ISLANDS) {
      const longest = { ...JSON.parse(text), i: id, n: name.slice(0, 24), h: '漢'.repeat(16) }
      assert.ok(Buffer.byteLength(JSON.stringify(longest)) <= LISTED.text, id)
    }
  }
  delete page.ISLAND.name
})
test('a visit to a match leaves your own slots alone, and a visit to an island keeps them', () => {
  const mine = [{ id: 'jack', color: 1 }]
  holds({ slots: mine })
  page.visiting({})
  page.ISLAND.match = {}
  Game.prototype.save.call({} as never)
  assert.deepEqual(saved().slots, mine)
  delete page.ISLAND.match
  Game.prototype.save.call({} as never)
  assert.equal(saved().slots.length, slots.length)
})
test('a phone where nothing was set starts with softer shadows, and what was set stays', () => {
  const { startSettings } = store
  assert.equal(startSettings(undefined, true).quality, 'medium')
  assert.equal(startSettings(undefined, false).quality, 'high')
  // As page.ts has them from the browser, with what was kept there.
  for (const quality of ['low', 'medium', 'high'] as const)
    for (const touch of [true, false]) {
      holds({ settings: { quality, sound: false } })
      assert.deepEqual(startSettings(store.read().settings, touch), {
        quality,
        sound: false,
        music: true,
        emoteFX: true,
        breakage: true,
      })
    }
  const { quality, ...rest } = startSettings(undefined, true)
  assert.deepEqual([quality, rest], ['medium', { sound: true, music: true, emoteFX: true, breakage: true }])
})
test('a tab that closes leaves the clothes, outfits and settings that another tab has changed since', () => {
  const [a, b, c, d] = OUTFITS.map(o => tidy(o.look)),
    { settings, wardrobe } = page,
    save = () => Game.prototype.save.call({} as never),
    theirs = (all: object) => kept.set(SAVE, JSON.stringify({ ...saved(), ...all }))
  holds({})
  page.visiting({})
  Object.assign(wardrobe, { look: a, saved: [b, b] })
  Object.assign(settings, { quality: 'high', sound: true })
  assert.ok(save())
  assert.deepEqual(saved().outfits, [b, b])
  // Another tab saves an outfit, puts it on and turns the quality down. This one only closes.
  theirs({ look: c, outfits: [c, b, b], settings: { quality: 'low', sound: true } })
  save()
  assert.deepEqual(saved().look, c)
  assert.deepEqual(saved().outfits, [c, b, b])
  assert.equal(saved().settings.quality, 'low')
  // What is changed here is kept as well, and only that.
  wardrobe.saved = [d, b]
  settings.sound = false
  save()
  assert.deepEqual(saved().outfits, [d, c, b])
  assert.deepEqual(saved().settings, { quality: 'low', sound: false })
  assert.deepEqual(saved().look, c)
  // A change that there was no room for is not forgotten.
  wardrobe.look = d
  room = 0
  assert.equal(save(), false)
  room = Infinity
  save()
  assert.deepEqual(saved().look, d)
})
test('whatever is stored, reading it gives something to start from', () => {
  for (const text of ['null', '3', '"x"', '[]', '{', '']) {
    kept.set(SAVE, text)
    assert.deepEqual({ ...store.read() }, {}, text)
    assert.ok(store.read(), text)
  }
})
test('a slot with a color that is not there goes back to its first piece', async () => {
  holds({
    slots: [{ id: 'brick-1x1', color: 999 }, { id: 'brick-1x1', color: 2 }, null],
  })
  const again = await import(`../src/game/store.ts?${1}`)
  assert.deepEqual(
    again.stored.slots.map((s: { id: string }) => s.id),
    ['', 'brick-1x1', ''],
  )
})

const plain = ISLANDS.find(i => i.id === 'island')!
function built() {
  const sim = new Sim(RAPIER, new Terrain(plain))
  startersOf(plain).car(sim, ...CAR_SPOT)
  return JSON.parse(JSON.stringify(sim.build.save()))
}
/** Opens the island with this saved on it. */
function opens(place: object) {
  for (const k of Object.keys(page.here)) delete page.here[k]
  Object.assign(page.here, place)
  const sim = new Sim(RAPIER, new Terrain(plain)),
    game = {
      sim,
      yaw: 0,
      driver: {
        enter() {
          throw Error('no seat')
        },
      },
    }
  new Yard(game as never).populate()
  return sim
}
const lost = () => JSON.parse(kept.get('snapyard-lost-island') ?? 'null')

test('an island that cannot be read is kept before a new one takes its place', () => {
  const build = built()
  build.groups = null
  const place = { build, yaw: 1 }
  holds({ places: { island: place } })
  const sim = opens(place)
  assert.ok(sim.build.parts.size > 0, 'there is a new island to play on')
  assert.deepEqual(lost(), place)
  assert.deepEqual(page.said, ['Some of your island could not be loaded. A copy was kept'])
  // One that says less never takes its place.
  opens({ build: { parts: [1] } })
  assert.deepEqual(lost(), place)
})
test('a piece nobody knows does not cost the island for good', () => {
  const build = built()
  build.parts.at(-1).def = 'piece-of-a-newer-version'
  holds({ places: { island: { build } } })
  opens({ build })
  assert.equal(lost().build.parts.length, build.parts.length)
})
test('where there is no room for a copy, the island moves there', () => {
  const place = { build: { parts: ['x'.repeat(500)] } }
  holds({ world: 'island', places: { island: place, desert: { yaw: 3 } } })
  room = kept.get(SAVE)!.length + 100
  assert.ok(store.writeLost('island', place as never))
  assert.deepEqual(lost(), place)
  assert.deepEqual(saved().places, { desert: { yaw: 3 } })
  // Where nothing can be written, what is there stays as it was.
  holds({ places: { island: place } })
  room = 0
  assert.equal(store.writeLost('island', place as never), false)
  assert.deepEqual(saved().places.island, place)
})
/** The puzzle that Volcano Island got after its first pieces. */
const FLOOR = 'volcano-island/casting-floor'
test('trouble with the seat you were in does not clear what you built', () => {
  const build = built(),
    seat = build.parts.find((p: { def: string }) => p.def.startsWith('seat')).id,
    sim = opens({ build, at: [0, 5, 0], seat, stocked: ['volcano-island', FLOOR] })
  assert.equal(sim.build.parts.size, build.parts.length)
})
test('an island saved before there was a Volcano Island gains its repair bay, once, and one from before the forge its casting floor', () => {
  const build = built(),
    old = opens({ build })
  assert.ok(old.build.parts.size > build.parts.length, 'the bay, the salvage and the casting floor are added')
  // What this version saves: every puzzle that is up is named.
  assert.equal(opens({ build, stocked: ['volcano-island', FLOOR] }).build.parts.size, build.parts.length)
  // What older versions saved. The island's own pieces were up, and nothing was said of the casting floor, which they did
  // not have: the floor is added, and the bay is not put up a second time.
  const before = opens({ build, outpost: true }).build.parts.size
  assert.ok(before > build.parts.length && before < old.build.parts.size, `${before} pieces`)
  assert.equal(opens({ build, stocked: ['volcano-island'] }).build.parts.size, before)
  assert.equal(opens({ build, stocked: ['somewhere-else'] }).build.parts.size, old.build.parts.size)
})

test('what was found on Volcano Island under its first names is still found', () => {
  room = Infinity
  assert.equal(store.found('volcano-island/crown'), false)
  kept.set('snapyard-found-crown', 'yes')
  kept.set('snapyard-found-westLight', 'yes')
  assert.ok(store.found('volcano-island/crown') && store.found('volcano-island/finn/ring1'))
  assert.equal(store.found('volcano-island/finn/ring0'), false)
  assert.equal(store.found('constructor'), false)
  assert.ok(store.discover('gull-rock/feather') && store.found('gull-rock/feather'))
  assert.equal(kept.get('snapyard-found-gull-rock/feather'), 'yes')
})
test('a saved build deleted in another tab leaves its slot', () => {
  const kit = (id: string): Kit => ({
      id,
      name: id,
      at: 0,
      parts: ['jack', 'brick-2x4'].map(def => ({
        def,
        color: colorIndex('Red'),
        pos: [0, 0, 0],
        quat: [0, 0, 0, 1],
      })),
      edges: [],
    }),
    first = { ...slots[2] },
    kits = Object.create(Kits.prototype)
  let shown = 0
  room = Infinity
  kits.game = { toolbox: { slot: 2, showSlots: () => shown++ } }
  slots[2] = { id: 'kit-gone', color: 0 }
  page.ui.kits = [kit('kit-gone'), kit('kit-here')]
  kept.set('snapyard-builds', JSON.stringify([kit('kit-here')]))
  assert.ok(kits.rename(kit('kit-here'), 'Other'))
  assert.deepEqual(slots[2], first)
  assert.equal(kits.game.toolbox.slot, -1)
  assert.ok(shown)
})
test('the slot of a deleted build does not stop the others from being shown', () => {
  let row: { title: string }[] = []
  const bar = { replaceChildren: (...all: typeof row) => (row = all) },
    ui = Object.create(Ui.prototype, { kits: { value: [] } })
  Object.assign(ui, { bar, thumb: () => null, finder: { tag: () => [] }, more: part() })
  ui.hotbar(
    [
      { id: 'kit-gone', color: 0 },
      { id: 'jack', color: 0 },
    ],
    1,
  )
  assert.equal(row.length, 3)
  assert.equal(row[0].title, 'Deleted build')
})
test('Done on a phone takes away what was said at the bench, and not a warning that nothing is saved', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  // There is no page here to find a place on.
  t.mock.method(globalThis, 'queueMicrotask', () => {})
  const was = Object.getOwnPropertyDescriptor(globalThis, 'window'),
    note = { style: {}, hidden: true, isConnected: true, getBoundingClientRect: () => ({ width: 0, height: 0 }) },
    root = { querySelector: () => null, append: () => {} },
    ui = Object.assign(Object.create(Ui.prototype), { note, root })
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
  t.after(() => (was ? Object.defineProperty(globalThis, 'window', was) : Reflect.deleteProperty(globalThis, 'window')))
  ui.toast('Bush removed')
  ui.hush(true)
  assert.ok(note.hidden)
  ui.toast(store.OVERTAKEN, 12)
  ui.hush(true)
  assert.ok(!note.hidden)
  ui.hush()
  assert.ok(note.hidden, 'a new screen takes everything along')
})
