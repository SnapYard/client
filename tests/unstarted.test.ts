// What the page says by itself when the game's code does not come. It is written in index.html, because nothing in the code could say it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { find, fresh } from './page.ts'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
  script = [...html.matchAll(/<script>([^]*?)<\/script>/g)].find(m => m[1].includes('unstarted'))![1]
type Told = (e: object) => void

/** The page before any of the game is there, in a browser that is only pretended. */
function opened() {
  const root = fresh(),
    on = { failed: null as Told | null, tick: null as (() => void) | null, changed: null as (() => void) | null },
    seen = { hidden: false, reloads: 0 },
    window = {
      document: {
        get hidden() {
          return seen.hidden
        },
        getElementById: () => root,
        createElement: (tag: string) => document.createElement(tag),
      },
      location: { origin: 'https://snapyard.org', reload: () => seen.reloads++ },
      setInterval: (f: () => void) => (on.tick = f),
      clearInterval: () => (on.tick = null),
      addEventListener: (_: string, f: Told) => (on.failed = f),
      removeEventListener: () => (on.failed = null),
      MutationObserver: class {
        constructor(f: () => void) {
          on.changed = f
        }
        observe() {}
        disconnect() {
          on.changed = null
        }
      },
    }
  runInNewContext('window = globalThis;' + script, window)
  return {
    root,
    seen,
    on,
    window,
    wait(seconds: number) {
      for (let i = 0; i < seconds; i++) on.tick?.()
      on.changed?.()
    },
    fails(target: object, more = {}) {
      on.failed?.({ target, ...more })
      on.changed?.()
    },
    /** The game puts its menu on the page. */
    starts() {
      root.append(document.createElement('section'))
      on.changed?.()
    },
  }
}
const GAME = { tagName: 'SCRIPT', type: 'module' }

test('a game whose code did not come says so at once, with a button that loads the page again', () => {
  const p = opened()
  p.fails(GAME)
  assert.match(p.root.textContent, /could not start.*Check your connection/)
  find(p.root, 'button', 'Reload').click()
  assert.equal(p.seen.reloads, 1)
  p.fails(GAME)
  assert.equal(p.root.children.length, 1, 'once')
})
test('a slow line is given two minutes in sight, and the words go the moment the game is there', () => {
  const p = opened()
  p.wait(119)
  p.seen.hidden = true
  p.wait(600)
  assert.equal(p.root.textContent, '')
  p.seen.hidden = false
  p.wait(1)
  assert.match(p.root.textContent, /taking a long time.*starts by itself/)
  p.starts()
  assert.deepEqual([p.root.textContent, p.root.children.length], ['', 1])
  assert.deepEqual(p.on, { failed: null, tick: null, changed: null }, 'nothing goes on behind the game')
})
test('nothing is said of a game that came, or of what is not its code', () => {
  const p = opened()
  p.fails({ tagName: 'IMG' })
  p.fails({ tagName: 'LINK' })
  p.fails({ tagName: 'SCRIPT', type: '' })
  assert.equal(p.root.textContent, '')
  p.starts()
  p.wait(500)
  p.fails(GAME)
  assert.equal(p.root.textContent, '')
})
test('code that came and broke before there was a menu counts, but an extension’s does not', () => {
  const p = opened(),
    broke = (filename: string) => p.fails(own(p), { filename })
  broke('chrome-extension://abc/x.js')
  assert.equal(p.root.textContent, '')
  broke('https://snapyard.org/assets/game.js')
  assert.match(p.root.textContent, /could not start/)
})
/** The page's window as its own script knows it. */
const own = (p: ReturnType<typeof opened>) => (p.window as unknown as { window: object }).window
test('the page has one color from the first moment until the menu is there', () => {
  const css = readFileSync(new URL('../src/ui/style/basics.css', import.meta.url), 'utf8'),
    first = /html \{ background: (#\w+)/.exec(html)![1]
  assert.equal(/html,\nbody \{[^}]*background: (#\w+)/.exec(css)![1], first)
  assert.ok(
    readFileSync(new URL('../src/ui/style/opening.css', import.meta.url), 'utf8').includes(`--midnight: ${first}`),
  )
})
