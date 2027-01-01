/** Just enough of a web page to run windows from src/ui in Node: elements, focus, keys, clicks and dialogs. Nothing is laid out or drawn. Import it before anything from src/ui. */

import type { TestContext } from 'node:test'
import { comes } from './patience.ts'

type Listener = (e: Happening) => void
interface Happening {
  type: string
  target: unknown
  key: string
  code: string
  [more: string]: unknown
}
const nothing = () => {}

class Style {
  setProperty() {}
}
class Letters {
  data: string
  parentNode: Thing | null = null
  constructor(data: string) {
    this.data = data
  }
  get textContent() {
    return this.data
  }
}
type Bit = Thing | Letters

class Thing {
  readonly tag: string
  parentNode: Thing | null = null
  childNodes: Bit[] = []
  className = ''
  hidden = false
  disabled = false
  readOnly = false
  value = ''
  tabIndex?: number
  open = false
  returnValue = ''
  dataset: Record<string, string> = {}
  offsetTop = 0
  offsetHeight = 10
  clientHeight = 100
  scrollTop = 0
  private css: unknown = new Style()
  private readonly attributes = new Map<string, string>()
  private listeners: { type: string; does: Listener; capture: boolean }[] = []
  constructor(tag: string) {
    this.tag = tag
  }
  get style() {
    return this.css
  }
  set style(_: unknown) {
    this.css = new Style()
  }
  // ---- the tree
  get children() {
    return this.childNodes.filter(k => k instanceof Thing)
  }
  get firstChild() {
    return this.childNodes[0] ?? null
  }
  get lastChild(): Bit | null {
    return this.childNodes.at(-1) ?? null
  }
  get firstElementChild() {
    return this.children[0] ?? null
  }
  get isConnected(): boolean {
    return this === page.body || !!this.parentNode?.isConnected
  }
  contains(other: unknown): boolean {
    return this === other || this.children.some(k => k.contains(other))
  }
  private take(kids: (Bit | string)[]) {
    return kids.map(k => {
      const bit = typeof k === 'string' ? new Letters(k) : k
      bit.parentNode?.drop(bit)
      bit.parentNode = this
      return bit
    })
  }
  drop(k: Bit) {
    this.childNodes = this.childNodes.filter(c => c !== k)
    k.parentNode = null
    // Whoever is taken off the page loses the keyboard.
    if (k instanceof Thing && k.contains(page.activeElement)) page.activeElement = page.body
  }
  private put(at: number, kids: (Bit | string)[]) {
    this.childNodes.splice(at, 0, ...this.take(kids))
  }
  append(...kids: (Bit | string)[]) {
    this.childNodes.push(...this.take(kids))
  }
  prepend(...kids: (Bit | string)[]) {
    this.put(0, kids)
  }
  before(...kids: (Bit | string)[]) {
    this.parentNode!.put(this.parentNode!.childNodes.indexOf(this), kids)
  }
  after(...kids: (Bit | string)[]) {
    this.parentNode!.put(this.parentNode!.childNodes.indexOf(this) + 1, kids)
  }
  insertBefore(kid: Bit, next: Bit | null) {
    kid.parentNode?.drop(kid)
    this.put(next ? this.childNodes.indexOf(next) : this.childNodes.length, [kid])
  }
  replaceChildren(...kids: (Bit | string)[]) {
    for (const k of this.childNodes) this.drop(k)
    this.append(...kids)
  }
  replaceWith(...kids: (Bit | string)[]) {
    if (!this.parentNode) return
    this.before(...kids)
    this.remove()
  }
  remove() {
    this.parentNode?.drop(this)
  }
  get textContent(): string {
    return this.childNodes.map(k => k.textContent).join('')
  }
  set textContent(text: string) {
    this.replaceChildren(...(text ? [String(text)] : []))
  }
  is(selector: string) {
    const [, tag, classes, attributes] = selector.trim().match(/^([a-z0-9]*)((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/)!
    return (
      (!tag || tag === this.tag) &&
      classes.split('.').every(c => !c || this.classList.contains(c)) &&
      [...attributes.matchAll(/\[([\w-]+)(?:="?([^"\]]*)"?)?\]/g)].every(([, name, value]) =>
        name === 'open'
          ? this.open
          : value === undefined
            ? this.attributes.has(name)
            : this.getAttribute(name) === value,
      )
    )
  }
  querySelectorAll(selector: string): Thing[] {
    return this.children.flatMap(k => [
      ...(selector.split(',').some(s => k.is(s)) ? [k] : []),
      ...k.querySelectorAll(selector),
    ])
  }
  querySelector(selector: string) {
    return this.querySelectorAll(selector)[0] ?? null
  }
  closest(selector: string): Thing | null {
    return this.is(selector) ? this : (this.parentNode?.closest(selector) ?? null)
  }
  readonly classList = {
    contains: (c: string) => this.className.split(' ').includes(c),
    add: (...all: string[]) => all.forEach(c => this.classList.toggle(c, true)),
    remove: (...all: string[]) => all.forEach(c => this.classList.toggle(c, false)),
    toggle: (c: string, on = !this.classList.contains(c)) => {
      const rest = this.className.split(' ').filter(x => x && x !== c)
      this.className = [...rest, ...(on ? [c] : [])].join(' ')
      return on
    },
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null
  }
  removeAttribute(name: string) {
    this.attributes.delete(name)
  }
  // ---- what happens to it
  addEventListener(type: string, does: Listener, how?: boolean | { capture?: boolean }) {
    this.listeners.push({ type, does, capture: typeof how === 'object' ? !!how.capture : !!how })
  }
  deafen() {
    this.listeners = []
  }
  hear(e: Happening, capture: boolean, stopped: () => boolean) {
    for (const l of this.listeners) if (l.type === e.type && l.capture === capture && !stopped()) l.does(e)
    const own = (this as unknown as Record<string, unknown>)[`on${e.type}`]
    if (!capture && typeof own === 'function') own.call(this, e)
  }
  private get shown(): boolean {
    return !this.hidden && (this === page.body || !!this.parentNode?.shown)
  }
  focus() {
    if (this.shown) page.activeElement = this
  }
  blur() {
    if (page.activeElement === this) page.activeElement = page.body
  }
  select() {}
  click() {
    if (!this.disabled) happen(this, 'click')
  }
  showModal() {
    this.open = true
  }
  /** As in a browser, the event comes a moment later. */
  close(value?: string) {
    if (!this.open) return
    if (value !== undefined) this.returnValue = value
    this.open = false
    queueMicrotask(() => happen(this, 'close', {}, false))
  }
  getContext() {
    return { drawImage: nothing }
  }
  getAnimations() {
    return []
  }
  animate() {}
  scrollIntoView() {}
  setPointerCapture() {}
  getBoundingClientRect() {
    return { width: 0, height: 0, top: 0, bottom: 0, left: 0, right: 0 }
  }
}
class Button extends Thing {}
class Input extends Thing {}
class Words extends Thing {}
class Anchor extends Thing {}
const KINDS: Record<string, typeof Thing> = { button: Button, input: Input, textarea: Words, a: Anchor }
const make = (tag: string) => new (KINDS[tag] ?? Thing)(tag)

const outside = new Thing('window')
const page = {
  body: new Thing('body'),
  activeElement: null as Thing | null,
  createElement: make,
  createElementNS: (_: string, tag: string) => make(tag),
  createTextNode: (text: string) => new Letters(text),
  getElementById: (id: string) => page.body.children.find(k => (k as unknown as { id?: string }).id === id) ?? null,
  querySelector: (s: string) => page.body.querySelector(s),
  querySelectorAll: (s: string) => page.body.querySelectorAll(s),
  addEventListener: nothing,
}
page.activeElement = page.body

/** Sends an event down to something and up again, and says whether it was stopped or prevented. */
function happen(target: Thing, type: string, more: Partial<Happening> = {}, bubbles = true) {
  let stopped = false,
    prevented = false
  const stop = () => (stopped = true),
    e = {
      key: '',
      code: '',
      ...more,
      type,
      target,
      stopPropagation: stop,
      stopImmediatePropagation: stop,
      preventDefault: () => (prevented = true),
    } as Happening,
    way: Thing[] = []
  for (let t: Thing | null = target; t; t = t.parentNode) way.push(t)
  way.push(outside)
  for (const t of way.toReversed()) if (!stopped) t.hear(e, true, () => stopped)
  for (const t of bubbles ? way : [target]) if (!stopped) t.hear(e, false, () => stopped)
  return { stopped, prevented }
}
class Watcher {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.assign(globalThis, {
  window: globalThis,
  document: page,
  location: { pathname: '/', search: '', href: '/' },
  addEventListener: outside.addEventListener.bind(outside),
  matchMedia: () => ({ matches: false, addEventListener: nothing }),
  getComputedStyle: () => ({ gridTemplateColumns: '1px 1px' }),
  ResizeObserver: Watcher,
  IntersectionObserver: Watcher,
  HTMLElement: Thing,
  HTMLButtonElement: Button,
  HTMLInputElement: Input,
  HTMLTextAreaElement: Words,
  HTMLAnchorElement: Anchor,
  innerWidth: 1200,
  innerHeight: 800,
})

/** Empties the page and forgets who listened to the whole of it, with a place for the game's own screens, and puts something there. */
export function fresh(...kids: HTMLElement[]) {
  const ui = Object.assign(make('div'), { id: 'ui' })
  page.body.replaceChildren(ui)
  page.body.className = ''
  outside.deafen()
  ui.append(...(kids as unknown as Thing[]))
  return ui as unknown as HTMLElement
}
/** Clicks as a mouse does: whatever is there takes the keyboard, or the nearest thing around it that can. */
export function click(on: Element) {
  let t: Thing | null = on as unknown as Thing
  while (t && !(t instanceof Button || t instanceof Input || t.tabIndex !== undefined)) t = t.parentNode
  if (t) t.focus()
  else page.activeElement = page.body
  ;(on as unknown as Thing).click()
}
/** Presses a key wherever the keyboard is. A letter that nobody stops is typed into the box that has it. */
export function press(key: string, more: Partial<KeyboardEvent> = {}) {
  const at = page.activeElement!,
    done = happen(at, 'keydown', { key, code: key, ...more } as Partial<Happening>),
    now = page.activeElement!
  if (done.prevented || more.isComposing) return
  if (key.length === 1 && now instanceof Input) {
    now.value += key
    happen(now, 'input')
  } else if (key === 'Enter' && at instanceof Button && at === now) at.click()
}
/** Types into a box, whoever has the keyboard. */
export function type(into: Element, text: string) {
  const box = into as unknown as Thing
  box.focus()
  box.value = text
  happen(box, 'input')
}
export const focused = () => page.activeElement as unknown as HTMLElement
export const find = (root: Element, selector: string, text = '') =>
  [...root.querySelectorAll<HTMLElement>(selector)].find(e => e.textContent.includes(text))!
/**
 * Everything that was due has happened: what waits for an answer that is there, and an event that comes a moment later. Nothing in
 * here takes time, so that is when the computer next turns to something new, however slow it is.
 */
export const settle = () => new Promise(done => setImmediate(done))
/** A start of the game that is about to fail. It tells programmers first, and then the page has what it has to say. */
export async function failing(t: TestContext, start: () => Promise<unknown>) {
  const told = new Promise<void>(done => void t.mock.method(console, 'error', () => done()))
  await start()
  await comes(told, 'a start that fails')
  await settle()
}
