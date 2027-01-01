import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { fresh, settle } from './page.ts'

// What only browsers other than desktop Chrome do: what each of them lacks is taken away here, or put in its place.
Object.assign(globalThis, { __BUILD__: 'test' })
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const ISLAND = { id: 'island' }, visit = null, held = null, settings = {}, page = {}, band = null, WORLD = 'island'
  export const sound = { prepare: no }, friends = {}, wardrobe = { look: {}, saved: [] }, keysWindow = {}
  export const map = { isOpen: false }, ui = { wheel: { isOpen: false }, progress: no }
  export const earlyPhysics = () => {
    const physics = Promise.reject(new ReferenceError("Can't find variable: WebAssembly"))
    physics.catch(no)
    return physics
  }
  export const preload = () => ({ watch: no, assets: {} }), keptReady = async () => {}, loadAssets = no
  export const CODE = '', RELAY = '', ACCOUNTS = '', here = {}, music = null, tags = {}, games = {}, together = {}
  export const hud = null, fray = null, lap = null
  export const nextSong = no, toggleScreen = no, toggleSound = no
  export class Game {}
  export class Sim {}
  export class Terrain {}
`)}`
const STUBS = ['/game.ts', '/party.ts', '/kept-store.ts', '/assets.ts', '/sim.ts', '/terrain.ts']
registerHooks({
  resolve: (s, c, next) =>
    s.endsWith('.css') ||
    (s.endsWith('/page.ts') && !c.parentURL?.includes('/tests/')) ||
    (c.parentURL?.endsWith('/src/main.ts') && STUBS.some(end => s.endsWith(end)))
      ? { url: s.endsWith('.css') ? 'data:text/javascript,' : stub, shortCircuit: true, format: 'module' }
      : next(s, c),
})

test('a message finds its place in a Safari that cannot say what is visible: before 17.4', async t => {
  const { taken } = await import('../src/ui/clear.ts'),
    box = { left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 },
    thing = (visibility: string, opacity: string, parentElement: object | null = null) => ({
      getBoundingClientRect: () => box,
      visibility,
      opacity,
      parentElement,
    }),
    faded = thing('visible', '0'),
    all = [thing('visible', '1'), thing('hidden', '1'), faded, thing('visible', '1', faded)]
  t.mock.method(document as unknown as { querySelectorAll(): unknown }, 'querySelectorAll', () => all)
  t.mock.method(globalThis, 'getComputedStyle', ((e: object) => e) as never)
  assert.deepEqual(taken(), [box], 'only what can be seen counts')
})

test('a tablet with a mouse has no way to capture it, and its clicks and keys still work', async () => {
  const { Game } = await import('../src/game/game.ts'),
    view = document.getElementById
  const lock = () => Game.prototype.lock.call({ choosing: false, sim: { terrain: { piers: [] } } } as never)
  Object.assign(document, { getElementById: () => ({}) })
  try {
    assert.doesNotThrow(lock)
  } finally {
    Object.assign(document, { getElementById: view })
  }
})

test('the address of the hidden world’s clock lasts until its worker has begun', async t => {
  const gone: string[] = []
  const workers: { onmessage(): void }[] = []
  t.mock.method(URL, 'createObjectURL', () => 'blob:clock')
  t.mock.method(URL, 'revokeObjectURL', (url: string) => gone.push(url))
  Object.assign(globalThis, {
    Worker: class {
      onmessage = () => {}
      constructor() {
        workers.push(this)
      }
      terminate() {}
    },
  })
  const { Ticker } = await import('../src/net/ticker.ts'),
    ticker = new Ticker(() => {})
  assert.deepEqual(gone, [])
  workers[0].onmessage()
  workers[0].onmessage()
  assert.deepEqual(gone, ['blob:clock'], 'and is given back once')
  ticker.stop()
  new Ticker(() => {}).stop()
  assert.deepEqual(gone, ['blob:clock', 'blob:clock'], 'also when it never began')
})

test('where WebAssembly is switched off, as an iPhone in Lockdown Mode does, it is said in plain words', async t => {
  t.mock.method(console, 'error', () => {})
  const root = fresh(),
    wasm = WebAssembly
  Object.assign(globalThis, { requestAnimationFrame: (f: () => void) => setTimeout(f), WebAssembly: undefined })
  try {
    await import('../src/main.ts')
    for (let i = 0; i < 100 && !root.textContent; i++) await settle()
  } finally {
    Object.assign(globalThis, { WebAssembly: wasm })
  }
  assert.match(root.textContent, /Lockdown Mode/)
  assert.doesNotMatch(root.textContent, /find variable/)
})

/** The page's own script, run in a browser that is only pretended, and what it puts on the page. */
function opened(browser: object) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    script = [...html.matchAll(/<script>([^]*?)<\/script>/g)].find(m => m[1].includes('too old'))![1],
    root = fresh()
  runInNewContext(script, {
    document: { getElementById: () => root, createElement: () => document.createElement('div') },
    ...browser,
  })
  return root.textContent
}
test('a browser too old to read the game’s code is told so, and no other is', () => {
  class OldRegExp {
    constructor(text: string) {
      if (text.includes('(?<!')) throw new SyntaxError('Invalid regular expression: invalid group specifier name')
    }
  }
  assert.equal(opened({ structuredClone }), '')
  assert.match(opened({ structuredClone, RegExp: OldRegExp }), /too old/)
  assert.match(opened({}), /too old/)
})
