import { registerHooks } from 'node:module'
import { ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Game } from '../src/game/game.ts'
import type { Place } from '../src/game/store.ts'
import { given, taken } from './browser.ts'
import RAPIER from './physics.ts'

/** What the tests of saved games need of a browser: its storage, and the little of a page that saving and loading ask for. */
export const kept = new Map<string, string>()
/** How many characters fit in the storage, and whether it may be used at all. */
export const storage = { room: Infinity, refused: false }
const may = () => {
  if (storage.refused) throw Error('refused')
}
/** Something on a page, as far as a row of buttons needs it. */
const part = (): object => ({ dataset: {}, style: {}, append() {}, setAttribute() {}, replaceChildren() {} })
Object.assign(globalThis, {
  visualViewport: null,
  __BUILD__: 'test',
  __RECORDED__: [],
  localStorage: {
    getItem(k: string) {
      may()
      return given(kept.get(k))
    },
    setItem(k: string, v: string) {
      may()
      const used = [...kept].reduce((n, [key, text]) => n + (key === k ? 0 : text.length), 0)
      if (used + taken(v).length > storage.room) throw Error('full')
      kept.set(k, taken(String(v)))
    },
    removeItem(k: string) {
      may()
      kept.delete(k)
    },
    key: (i: number) => [...kept.keys()][i] ?? null,
    get length() {
      may()
      return kept.size
    },
  },
  location: { pathname: '/', search: '' },
  matchMedia: () => ({ matches: false }),
  addEventListener() {},
  window: globalThis,
  document: { addEventListener() {}, body: { classList: { toggle() {} } }, createElement: part },
})
/** What the page makes once, as src/game/page.ts does it. `goes` takes it to another island, and `visits` to somebody else's. */
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export let ISLAND = { id: 'island' }, WORLD = 'island', here = {}, visit = null
  export const page = { going: 'island' }, settings = {}
  export const visits = to => (visit = to)
  export const goes = (island, place) => {
    ISLAND = island
    WORLD = page.going = island.id
    here = place
  }
  export const sound = { tick: no, snap: no, pull: no, deny: no }, tags = {}, map = {}, keysWindow = {}
  export const wardrobe = { look: {}, saved: [] }, friends = {}, games = {}, together = {}, ACCOUNTS = '', RELAY = '', CODE = '', hud = null, fray = null, lap = null, music = null
  export const ui = { kits: [], building: no, hotbar: no, setColor: no, toast: t => said.push(t) }
`)}`
registerHooks({
  resolve(s, c, next) {
    const url = s.endsWith('/page.ts')
      ? stub
      : s.endsWith('.css')
        ? 'data:text/javascript,'
        : // Only Vite can gather its pictures.
          s.endsWith('/menu.ts')
          ? 'data:text/javascript,export class Menu {}'
          : null
    return url ? { url, shortCircuit: true, format: 'module' } : next(s, c)
  },
})
/** The page's own things. */
export const page = await import(stub)

/** The game's own code. Some of it looks at the storage as it is fetched, as when a page opens: fill that first. */
export async function game() {
  const store = await import('../src/game/store.ts')
  page.ui.kits = store.readKits()
  if (store.stored.look) page.wardrobe.look = store.readLook(store.stored.look)
  page.wardrobe.saved = (store.stored.outfits ?? []).map(store.readLook)
  Object.assign(page.settings, store.stored.settings)
  const { Game } = await import('../src/game/game.ts'),
    { Yard } = await import('../src/game/yard.ts'),
    { Kits } = await import('../src/game/kits.ts'),
    { Show } = await import('../src/game/show.ts'),
    { slots } = await import('../src/game/toolbox.ts')
  /** Goes to an island and puts up what is saved of it, or what a new one has. */
  function visit(id: string, place: Place = store.read().places?.[id] ?? {}) {
    const island = ISLANDS.find(i => i.id === id)!
    page.goes(island, place)
    const sim = new Sim(RAPIER, new Terrain(island)),
      driver = {
        machine: null as { seat: unknown } | null,
        enter: (seat: unknown) => (driver.machine = { seat }),
        leave: () => (driver.machine = null),
      },
      g = {
        sim,
        driver,
        yaw: 0,
        pitch: 0,
        matching: { home() {} },
        toolbox: { slot: 2, showSlots() {}, togglePanel() {} },
        save: (): boolean => Game.prototype.save.call(g as unknown as Game),
      } as unknown as Game,
      yard = new Yard(g),
      kits: InstanceType<typeof Kits> = Object.assign(Object.create(Kits.prototype), { game: g, source: new Map() })
    Object.assign(g, { yard, kits })
    yard.populate()
    return { game: g, sim, yard, kits, driver }
  }
  return { store, slots, visit, Show }
}
