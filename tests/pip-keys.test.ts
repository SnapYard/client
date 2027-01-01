// A companion at home on Green Isle takes no key from somebody who builds, walks or drives: each does what it does where there is none.
// It has keys of its own only while one rides it or watches it. The real companion's rules and the real keys, in a game that writes down.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import './page.ts'

const told: string[] = [],
  /** Has what is given. Whatever else is asked for is a function that writes down its name. */
  writer = (path: string, has: object): object =>
    new Proxy(has, {
      get: (t, k) =>
        k in t ? t[k as keyof typeof t] : (...a: unknown[]) => void told.push(`${path}${String(k)} ${typeof a[0]}`),
    })
Object.assign(globalThis, {
  localStorage: { getItem: () => null, setItem() {} },
  __BUILD__: 'test',
  __RECORDED__: [],
  stand: {
    map: { isOpen: false },
    keysWindow: writer('keysWindow.', { isOpen: false, key: null }),
    ui: writer('ui.', { panelOpen: false }),
    sound: writer('sound.', {}),
  },
})
const stub = `data:text/javascript,${encodeURIComponent(`
  export const { map, keysWindow, ui, sound } = globalThis.stand
  export const ISLAND = {}, WORLD = 'island', here = {}, settings = {}, page = {}, visit = null, tags = {}
  export const wardrobe = { look: { glider: ['delta'] } }, music = null
`)}`
registerHooks({
  resolve(s, c, next) {
    const url =
      s.endsWith('/page.ts') && !c.parentURL?.includes('/tests/')
        ? stub
        : s.endsWith('.css')
          ? 'data:text/javascript,'
          : null
    return url ? { url, shortCircuit: true, format: 'module' } : next(s, c)
  },
})
const { Input } = await import('../src/game/input.ts'),
  { KEYS } = await import('../src/game/input/keys.ts'),
  { Traveler } = await import('../src/game/traveler.ts')

const EVERY = [...Object.keys(KEYS), ...Array.from({ length: 9 }, (_, n) => `Digit${n + 1}`), 'KeyK', 'KeyL', 'KeyN'],
  WITH = [{}, { shiftKey: true }, { altKey: true }]
interface Now {
  building?: boolean
  machine?: object
  flying?: boolean
}
const ORDINARY: Record<string, Now> = {
  building: { building: true },
  walking: {},
  'in a seat': { machine: { seat: { id: 1 } } },
  'flying while building': { building: true, flying: true },
}
/** Green Isle, with a companion at home or without one. `watch` has the player look on as it plays, and `ride` get on its back. */
function yard(now: Now, home: boolean, { watch = false, ride = false } = {}) {
  const friend = writer('pip.', {
      ...{ riding: ride, stowed: false, position: {}, height: 1, extent: 1, door: undefined, target: undefined },
      throw: () => (told.push('pip.throw'), ''),
      leave: () => (told.push('pip.leave'), {}),
    }),
    game: Record<string, unknown> = {
      ...{ playing: true, building: false, fly: null, clock: 1, yaw: 0, pitch: 0, inLobby: false, ...now },
      ...{ stadium: undefined, workshop: undefined, eye: { clone: () => ({}) } },
      driver: writer('driver.', { machine: now.machine ?? null }),
      emotes: { stop() {} },
      matching: { matchKey: () => false },
      fighting: { battleKey: () => false },
      homeward: { busy: false, key: writer('homeward.', {}) },
      sim: {
        ...{ time: 5, input: { x: 0, z: 0 }, worms: { lookout: null }, terrain: { piers: [] } },
        character: writer('character.', {
          ...{ flying: !!now.flying, perch: null, roost: null, gliding: false, grounded: true, pos: {} },
          saddle: ride ? { riding: true, bank: 0, nose: 0 } : undefined,
        }),
      },
      setBuilding: (on: boolean) => (told.push(`setBuilding ${on}`), (game.building = on)),
    }
  for (const part of ['builder', 'dressing', 'firstSteps', 'kits', 'together', 'toolbox', 'touch', 'voyage'])
    game[part] = writer(`${part}.`, {})
  game.sanctuary = home
    ? {
        entering: false,
        traveler: Object.assign(Object.create(Traveler.prototype), {
          ...{ g: game, friend, button: { hidden: false }, sheet: { open: false }, peek: watch, peekingTill: 0 },
          menu: () => told.push('pip.menu'),
        }),
      }
    : undefined
  const input = new Input(writer('', game) as never)
  game.input = input
  return {
    game,
    press(code: string, more = {}) {
      told.length = 0
      input.press(code, more)
      return told.join(', ')
    },
  }
}

test('with a companion at home every key but I does what it does without one: building, walking, in a seat and in the air', () => {
  for (const [state, now] of Object.entries(ORDINARY))
    for (const code of EVERY)
      for (const more of WITH) {
        const alone = yard(now, false).press(code, more)
        assert.equal(
          yard(now, true).press(code, more),
          code === 'KeyI' ? 'pip.menu' : alone,
          `${code} ${JSON.stringify(more)}, ${state}`,
        )
      }
})
test('J throws the wheel for a companion that is watched, and never takes a builder out of building', () => {
  assert.match(yard({}, true, { watch: true }).press('KeyJ'), /pip\.throw/)
  assert.equal(yard({}, true).press('KeyJ'), '')
  // Watching ends where building begins.
  const y = yard({ building: true }, true, { watch: true })
  assert.equal(y.press('KeyJ'), '')
  assert.equal(y.game.building, true)
})
test('whoever watches it has all the other keys as ever', () => {
  for (const code of EVERY)
    if (!['KeyI', 'KeyJ'].includes(code))
      assert.equal(yard({}, true, { watch: true }).press(code), yard({}, false).press(code), code)
})
test('on its back F gets off, I, M and Escape are as ever, and no other key does anything', () => {
  const does = Object.fromEntries(EVERY.map(code => [code, yard({}, true, { ride: true }).press(code)]))
  for (const [code, did] of Object.entries(does))
    if (!['KeyF', 'KeyI', 'KeyM', 'Escape'].includes(code)) assert.equal(did, '', code)
  assert.equal(does.KeyF, 'pip.leave')
  assert.equal(does.KeyI, 'pip.menu')
  assert.deepEqual([does.KeyM, does.Escape], ['showMap undefined', 'escape undefined'])
})
