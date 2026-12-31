// Full screen from one page of the game to the next. The page is a stand-in that says what happens to it when a test tells it to.
import assert from 'node:assert/strict'
import { test } from 'node:test'

type Heard = (e: object) => void
class Key {
  code: string
  repeat = false
  metaKey = false
  ctrlKey = false
  altKey = false
  constructor(code: string, more: Partial<Key> = {}) {
    this.code = code
    Object.assign(this, more)
  }
}
let listeners: [string, Heard][] = [],
  later: (() => void)[] = []
const kept = new Map<string, string>(),
  hear = (type: string, f: Heard) => void listeners.push([type, f]),
  page = { fullscreenElement: null as object | null, fullscreenEnabled: true, addEventListener: hear },
  browser: { userActivation?: { isActive: boolean } } = {},
  store = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  }
Object.assign(globalThis, { document: page, addEventListener: hear, KeyboardEvent: Key, sessionStorage: store })
Object.defineProperty(globalThis, 'navigator', { value: browser, configurable: true })
const { keepFullScreen } = await import('../src/game/full-screen.ts')

const happen = (type: string, e: object = {}) => {
  for (const [t, f] of listeners) if (t === type) f(e)
}
const fill = (on: boolean) => {
  page.fullscreenElement = on ? {} : null
  happen('fullscreenchange')
}
let asked = 0
const toggle = async () => {
  asked++
  fill(!page.fullscreenElement)
}
const refuse = async () => void asked++
/** The page goes, and the next one loads, in a window as always. */
function next(does = toggle, framed = false) {
  happen('beforeunload')
  happen('pagehide')
  load(does, framed)
}
function load(does = toggle, framed = false) {
  listeners = []
  later = []
  asked = 0
  page.fullscreenElement = null
  browser.userActivation = { isActive: true }
  keepFullScreen(does, framed)
}
/** A press, and then what was put off until the game had heard it. */
function press(e: object, type = 'keydown') {
  happen(type, e)
  for (const f of later.splice(0)) f()
  return asked
}
const each = (what: string, does: () => void) =>
  test(what, t => {
    t.mock.method(globalThis, 'setTimeout', (f: () => void) => later.push(f))
    kept.clear()
    page.fullscreenEnabled = true
    load()
    does()
  })

each('full screen comes back with the first key, once the game has heard it', () => {
  fill(true)
  next()
  assert.equal(kept.size, 0, 'nothing is kept once the next page is there')
  // No preventDefault and no stopPropagation here: calling either would throw.
  happen('keydown', new Key('KeyW'))
  assert.equal(asked, 0, 'the game is first')
  assert.equal(press(new Key('KeyW')), 1)
  assert.ok(page.fullscreenElement)
  assert.equal(press(new Key('KeyA')), 1, 'and only once')
  fill(false)
  assert.equal(press(new Key('KeyA')), 1, 'whoever leaves it then is left in peace')
})
each('a click does as well as a key', () => {
  fill(true)
  next()
  assert.equal(press({}, 'click'), 1)
})
each('nothing is kept of a page in a window, nor of one whose player left full screen', () => {
  next()
  assert.equal(press(new Key('KeyW')), 0)
  fill(true)
  fill(false)
  next()
  assert.equal(press(new Key('KeyW')), 0)
})
each('a page that did not go after all does not leave its word behind', () => {
  fill(true)
  happen('beforeunload')
  assert.equal(kept.size, 1)
  fill(false)
  next()
  assert.equal(press(new Key('KeyW')), 0)
})
each('a browser that only says that the page is hidden will do', () => {
  fill(true)
  happen('pagehide')
  load()
  assert.equal(press(new Key('KeyW')), 1)
})
each('Escape, L and the browser’s own keys do not bring it back, and the next key does', () => {
  fill(true)
  next()
  for (const code of ['Escape', 'KeyL', 'F5', 'F11']) assert.equal(press(new Key(code)), 0, code)
  assert.equal(press(new Key('KeyR', { metaKey: true })), 0)
  assert.equal(press(new Key('KeyR', { ctrlKey: true })), 0)
  assert.equal(press(new Key('KeyW', { repeat: true })), 0, 'a key held since the last page')
  assert.equal(press(new Key('KeyW')), 1)
})
each('a press that the browser does not count leaves it to the next', () => {
  fill(true)
  next()
  browser.userActivation = { isActive: false }
  assert.equal(press(new Key('ShiftLeft')), 0)
  browser.userActivation = { isActive: true }
  assert.equal(press(new Key('KeyW')), 1)
})
each('a browser that says nothing of what counts is asked, once', () => {
  fill(true)
  next(refuse)
  delete browser.userActivation
  assert.equal(press(new Key('KeyW')), 1)
  assert.equal(press(new Key('KeyW')), 1, 'and not again after it refused')
})
each('it is not switched off again when the player’s own button was quicker', () => {
  fill(true)
  next()
  happen('click', {})
  fill(true)
  for (const f of later.splice(0)) f()
  assert.equal(asked, 0)
  assert.ok(page.fullscreenElement)
})
each('a page that loads anew again before any key passes it on', () => {
  fill(true)
  next()
  next()
  assert.equal(press(new Key('KeyW')), 1)
})
each('inside Discord’s frame nothing is asked or kept', () => {
  fill(true)
  next(toggle, true)
  assert.equal(press(new Key('KeyW')), 0)
  assert.equal(listeners.length, 0)
})
each('where there is no full screen, or no storage, nothing happens', () => {
  fill(true)
  page.fullscreenEnabled = false
  next()
  assert.equal(press(new Key('KeyW')), 0)
  const none = () => {
    throw Error('no storage')
  }
  Object.assign(globalThis, { sessionStorage: { getItem: none, setItem: none, removeItem: none } })
  page.fullscreenEnabled = true
  fill(true)
  next()
  assert.equal(press(new Key('KeyW')), 0)
  Object.assign(globalThis, { sessionStorage: store })
})
