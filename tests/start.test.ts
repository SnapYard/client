// A game that cannot start: what the page says, and the way on from there.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { BUSY } from '../src/render/surface.ts'
import { find, fresh, press, settle } from './page.ts'

const js = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`,
  no = js(`export const loadAssets = 0, Game = 0, band = null, keptReady = async () => {}, device = {}
    export const Sim = 0, Terrain = class {}, takeHosting = () => null, takeStart = () => null`)
// Everything that a start needs is there, but for a model that never comes.
const STUBS: Record<string, string> = {
  './game/page.ts': js(`
    const no = () => {}
    export const said = [], ISLAND = { id: 'island' }, visit = null, held = null, page = {}, settings = {}, wardrobe = {}
    export const friends = {}, sound = { prepare: no }, nextSong = no, toggleScreen = no, toggleSound = no
    export const earlyPhysics = () => Promise.resolve({})
    export const preload = () => {
      const assets = Promise.reject(Error(globalThis.trouble ?? 'A model did not come'))
      assets.catch(no)
      return { watch: no, assets }
    }
    export const ui = { progress: no, ready: no, toast: t => said.push(t) }
  `),
  ...Object.fromEntries(
    [
      './core/sim.ts',
      './core/terrain.ts',
      './render/assets.ts',
      './game/game.ts',
      './game/party.ts',
      './kept-store.ts',
      './ui/device.ts',
      './game/store.ts',
    ].map(s => [s, no]),
  ),
}
registerHooks({
  resolve: (s, c, next) =>
    c.parentURL?.includes('/src/main.ts') && STUBS[s]
      ? { url: STUBS[s], shortCircuit: true, format: 'module' }
      : next(s, c),
})
/** Opens the page, which fails, with this on it. */
async function opens(nth: number, ...on: HTMLElement[]) {
  const ui = fresh(...on)
  await import(`../src/main.ts?${nth}`)
  for (let i = 0; i < 10; i++) await settle()
  return ui
}

test('a game that cannot start says why for as long as it takes, with a way to try again', async t => {
  t.mock.method(console, 'error', () => {})
  const ui = await opens(1)
  assert.match(ui.textContent, /could not start/)
  assert.match(ui.textContent, /A model did not come/)
  let again = 0
  find(ui, 'a', 'Try again').onclick = () => again++
  press('Enter')
  assert.equal(again, 1)
})
test('a browser that cannot draw the game is told so in plain words', async t => {
  t.mock.method(console, 'error', () => {})
  Object.assign(globalThis, { trouble: 'THREE.WebGLRenderer: Error creating WebGL context.' })
  const ui = await opens(3)
  assert.match(ui.textContent, /This browser can’t draw the game/)
  assert.doesNotMatch(ui.textContent, /THREE/)
  Object.assign(globalThis, { trouble: undefined })
})
test('a device that has no room for the picture is told what to do, whichever browser words it', async t => {
  t.mock.method(console, 'error', () => {})
  let nth = 4
  for (const trouble of [
    BUSY,
    "null is not an object (evaluating 'e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision')",
    "Cannot read properties of null (reading 'precision')",
  ]) {
    Object.assign(globalThis, { trouble })
    const ui = await opens(nth++)
    assert.match(
      ui.textContent,
      /could not start.*no room to draw the game right now. Close your other tabs and apps, then try again/,
    )
    assert.doesNotMatch(ui.textContent, /null|precision/i)
    assert.ok(find(ui, 'a', 'Try again'))
  }
  Object.assign(globalThis, { trouble: undefined })
})
test('files that did not arrive are said in plain words, whatever the browser calls it', async t => {
  t.mock.method(console, 'error', () => {})
  let nth = 10
  for (const trouble of [
    'Failed to fetch',
    'Load failed',
    'NetworkError when attempting to fetch resource.',
    'parts/x.glb did not load',
    'Failed to fetch dynamically imported module: https://example.test/a.js',
    'Importing a module script failed.',
  ]) {
    Object.assign(globalThis, { trouble })
    const ui = await opens(nth++)
    assert.match(ui.textContent, /files did not arrive. Check your connection/, trouble)
    assert.ok(!ui.textContent.includes(trouble))
  }
  Object.assign(globalThis, { trouble: undefined })
})
test('a page that already says why there is no game goes on saying it', async t => {
  t.mock.method(console, 'error', () => {})
  const box = Object.assign(document.createElement('div'), {
      className: 'joining tray',
      textContent: 'This island has closed',
    }),
    ui = await opens(2, box)
  assert.equal(ui.textContent, 'This island has closed')
})
