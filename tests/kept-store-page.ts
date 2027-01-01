// What the tests of the game's own store of kept files (src/kept-store.ts) share: a store, a line and a memory of our own,
// and the page that the game's own store finds itself on. It is loaded before the store, which reads that page when it is.
import { registerHooks } from 'node:module'
import { keptName } from '../src/kept.ts'
import type { Page } from '../src/kept-store.ts'
import { comes } from './patience.ts'

export type Way = 'refuse' | 'hang'
/** What has begun and is not over: a store that opens or does something, and the bytes of an answer that are read. */
const going = new Set<Promise<unknown>>()
function goes<T>(p: Promise<T>) {
  const on = p.then(
    () => void going.delete(on),
    () => void going.delete(on),
  )
  going.add(on)
  return p
}
// Node reads and unsqueezes these in its own time, and the store does both while nobody waits for it.
const { arrayBuffer } = Response.prototype
Response.prototype.arrayBuffer = function () {
  return goes(arrayBuffer.call(this))
}
/** A store as a browser has them, as far as the game uses one. It can be told to refuse, or never to answer. */
export class Shelf {
  readonly held = new Map<string, { body: Uint8Array; headers: [string, string][] }>()
  readonly did: string[] = []
  fail: { match?: Way; put?: Way; delete?: Way; keys?: Way } = {}
  /** How long a file takes to go in, in milliseconds. */
  lag = 0
  private go<T>(what: 'match' | 'put' | 'delete' | 'keys', url: string, then: () => T | Promise<T>): Promise<T> {
    this.did.push(`${what} ${url}`.trim())
    const way = this.fail[what]
    if (way === 'hang') return new Promise(() => {})
    if (way === 'refuse') return Promise.reject(new DOMException('No room', 'QuotaExceededError'))
    return goes(Promise.resolve().then(then))
  }
  match(url: string) {
    return this.go('match', url, () => {
      const e = this.held.get(url)
      return e && new Response(e.body.slice(), { headers: e.headers })
    })
  }
  put(url: string, r: Response) {
    return this.go('put', url, async () => {
      const body = new Uint8Array(await r.arrayBuffer())
      if (this.lag) await new Promise(done => setTimeout(done, this.lag))
      this.held.set(url, { body, headers: [...r.headers] })
    })
  }
  delete(asked: string | { url: string }) {
    const url = typeof asked === 'string' ? asked : asked.url
    return this.go('delete', url, () => this.held.delete(url))
  }
  keys() {
    return this.go('keys', '', () => [...this.held.keys()].map(url => ({ url })))
  }
  /** Puts something in by hand, as an earlier visit left it. `said` is how long it claims to be. */
  lay(url: string, text: string, said = text.length) {
    this.held.set(url, { body: new TextEncoder().encode(text), headers: [['x-bytes', String(said)]] })
  }
  text(url: string) {
    const e = this.held.get(url)
    return e && new TextDecoder().decode(e.body)
  }
}
export class Shelves {
  readonly all = new Map<string, Shelf>()
  opens = 0
  opening?: Way
  /** How long it takes to open, in milliseconds. */
  lag = 0
  open(name: string) {
    this.opens++
    return this.opening === 'hang' ? new Promise<Shelf>(() => {}) : goes(this.opened(name))
  }
  private async opened(name: string) {
    if (this.opening === 'refuse') throw new DOMException('Not here', 'SecurityError')
    if (this.lag) await new Promise(done => setTimeout(done, this.lag))
    if (!this.all.has(name)) this.all.set(name, new Shelf())
    return this.all.get(name)!
  }
  keys() {
    return goes(Promise.resolve([...this.all.keys()]))
  }
  delete(name: string) {
    return goes(Promise.resolve(this.all.delete(name)))
  }
}

/** What a page remembers from one visit to the next, as localStorage does. `fail` names what it refuses to do. */
export class Memory {
  readonly held = new Map<string, string>()
  fail: ('getItem' | 'setItem' | 'removeItem')[] = []
  private may(what: 'getItem' | 'setItem' | 'removeItem') {
    if (this.fail.includes(what)) throw new DOMException('Not for this page', 'SecurityError')
  }
  getItem(key: string) {
    this.may('getItem')
    return this.held.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.may('setItem')
    this.held.set(key, value)
  }
  removeItem(key: string) {
    this.may('removeItem')
    this.held.delete(key)
  }
}

export const HERE = 'https://snapyard.test/play/?party=abc',
  NAME = 'snapyard-kept-1',
  /** Where the page notes that a file would not go in, and how long that counts. */
  NOTE = 'snapyard-kept-full',
  DAY = 24 * 3600 * 1000,
  MARKS: Record<string, string> = {
    'parts/a.glb': '0123456789',
    'b.light': 'aaaaaaaaaa',
    'sounds/c.wav': 'cccccccccc',
  },
  /** As `asset()` gives them: counted from the page. */
  address = (marks: Record<string, string>) => (path: string) =>
    marks[path] ? `./kept/${keptName(path, marks[path])}` : `./assets/${path}`,
  full = (path: string) => new URL(address(MARKS)(path), HERE).href,
  A = full('parts/a.glb'),
  B = full('b.light'),
  text = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes),
  /** Everything that was begun is over, and so is what came of it. What is told to hang is not waited for. */
  settle = async () => {
    do {
      await comes(Promise.all(going), 'the end of what the store does')
      // Whoever waited for it goes on before the computer turns to something new, and may begin the next thing.
      await new Promise(done => setImmediate(done))
    } while (going.size)
  }

/** A line that has these files, by address in full, and remembers what it was asked, as it was asked, and how. */
export function line(files: Record<string, string>, answer = (body: string) => new Response(body)) {
  const asked: [url: string, cache: string][] = []
  const fetch = (async (url: string, init?: RequestInit) => {
    asked.push([url, init?.cache ?? 'ordinary'])
    const at = new URL(url, HERE).href
    return at in files ? answer(files[at]) : new Response('No such page', { status: 404 })
  }) as typeof globalThis.fetch
  return { asked, fetch }
}
export const BOTH = { [A]: 'model a', [B]: 'light b', [new URL('./assets/parts/a.glb', HERE).href]: 'model a at work' }

// The game's own store is made when the module is loaded, from what the build wrote down and the page it is on.
export const shelves = new Shelves(),
  LIGHT: Record<string, string> = {
    'foundry-air': '1111111111',
    'foundry-map': '2222222222',
    'foundry-points': '3333333333',
  }
export const remembered = new Memory()
Object.assign(globalThis, {
  __KEPT__: Object.fromEntries(Object.entries(LIGHT).map(([name, mark]) => [`${name}.light`, mark])),
  caches: shelves,
  location: { href: HERE },
  localStorage: remembered,
})
// Node's own navigator knows nothing of room: this one says, as a browser does.
Object.defineProperty(navigator, 'storage', { value: { estimate: async () => ({ quota: 10e9, usage: 1e9 }) } })
registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!url.endsWith('/src/asset.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'./'") }
  },
})
export const { keptStore } = await import('../src/kept-store.ts'),
  { loadBaked } = await import('../src/render/baked.ts'),
  { MODELS } = await import('../src/core/models.ts')

/** A store on a page with these stores and this line, which gives up on a store after 30 ms. */
export const storeOn = (stores: Shelves | undefined, net: ReturnType<typeof line>, more: Partial<Page> = {}) =>
  keptStore({
    marks: MARKS,
    address: address(MARKS),
    here: () => HERE,
    caches: () => stores as unknown as CacheStorage | undefined,
    room: async () => 1e9,
    memory: () => new Memory(),
    fetch: net.fetch,
    patience: [30, 30],
    ...more,
  })
