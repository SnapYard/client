import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { find, fresh, press, settle } from './page.ts'

// The page as it starts, with a game that cannot: everything round `main.ts` is only pretended, but not what it says.
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export const ISLAND = { id: 'island' }, visit = null, held = null, page = {}, settings = {}, band = null
  export const sound = { prepare: no }, friends = {}, wardrobe = {}
  export const ui = { progress: no, toast: t => said.push(t) }
  export const preload = () => ({ watch: no, assets: {} })
  export const earlyPhysics = async () => ({}), keptReady = async () => {}, loadAssets = no
  export const pressed = globalThis.pressed = []
  export const nextSong = () => pressed.push('song'), toggleScreen = () => pressed.push('screen'), toggleSound = () => pressed.push('sound')
  export class Game {
    constructor() {
      throw Error('No picture can be drawn here')
    }
  }
  export const BUSY = '', openSurface = async () => ({}), stillThere = async s => s, surfaceLost = () => false, surfaceFacts = no
  export class Sim {}
  export class Terrain {}
`)}`
const STUBS = [
  '/page.ts',
  '/game.ts',
  '/party.ts',
  '/kept-store.ts',
  '/assets.ts',
  '/surface.ts',
  '/sim.ts',
  '/terrain.ts',
]
registerHooks({
  resolve: (s, c, next) =>
    c.parentURL?.includes('/src/main.ts') && STUBS.some(end => s.endsWith(end))
      ? { url: stub, shortCircuit: true, format: 'module' }
      : next(s, c),
})

Object.assign(globalThis, { requestAnimationFrame: (f: () => void) => setTimeout(f) })

test('a game that cannot start says why for as long as the page is there, with a way to try again', async t => {
  t.mock.method(console, 'error', () => {})
  const root = fresh()
  await import('../src/main.ts')
  for (let i = 0; i < 100 && !root.textContent; i++) await settle()
  assert.ok(root.textContent.includes('No picture can be drawn here'), `it says: ${root.textContent}`)
  const again = find(root, 'a', 'Try again') as HTMLAnchorElement
  assert.equal(again.href, location.href)
  let clicked = 0
  again.addEventListener('click', () => clicked++)
  press('Enter')
  assert.equal(clicked, 1)
})

test('L fills the screen from an open window that keeps its keys to itself, and the other shortcuts wait', async t => {
  t.mock.method(console, 'error', () => {})
  const { pressed } = globalThis as unknown as { pressed: string[] },
    root = fresh(),
    dialog = document.createElement('dialog'),
    words = document.createElement('textarea'),
    all = () => {
      pressed.length = 0
      for (const [key, code] of [
        ['l', 'KeyL'],
        ['k', 'KeyK'],
        ['n', 'KeyN'],
      ])
        press(key, { code })
      return pressed.join()
    }
  // Another copy of the page, since a fresh page has forgotten who listened.
  await import(`../src/main.ts?${2}`)
  dialog.onkeydown = e => e.stopPropagation()
  dialog.tabIndex = -1
  dialog.append(words)
  root.append(dialog)
  assert.equal(all(), 'screen,sound,song', 'no window is open')
  dialog.showModal()
  dialog.focus()
  assert.equal(all(), 'screen')
  words.focus()
  assert.equal(all(), '', 'nor does anything typed count')
})
