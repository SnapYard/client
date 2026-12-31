// The game's own store of kept files: the browser's Cache Storage, used from the page. It holds only files of this build that
// this player has asked for. A file that is in it is used without asking the network, and at the start everything in it that
// the build does not name is deleted, so that it does not grow from one version of the game to the next. Where a browser has
// no such store, or it fails, files are fetched the ordinary way, and the browser's own cache keeps them for the month that
// publishing labels them with (`relay/aws/guard.ts`). Nothing is stored while somebody works on the game: no file has a mark.
// Nothing is put in either where the browser cannot say how much room it has, or refused a file within the last week.
// A build publishes models squeezed (`keeping.ts`): they are unsqueezed as they come, and kept so, which a second visit is
// the quicker for.
import { asset, MARKS } from './asset.ts'
import { isSqueezed, soundMarks, squeezes } from './kept.ts'
import { missing } from './missing.ts'
import type { Some } from './render/loading.ts'

/** Stores of ours with another name are deleted: count up when what is in one changes its form. */
const PREFIX = 'snapyard-kept-',
  NAME = `${PREFIX}1`,
  /** Beside each file in the store, how many bytes it has: one that has fewer was cut short. */
  BYTES = 'X-Bytes',
  /** With less room than this, in bytes, nothing is put in: all the game's files are about 140 million. */
  ROOM = 200e6,
  /** Under this name the page remembers when a file would not go in, in milliseconds: a note for the visits after. */
  NOTE = 'snapyard-kept-full',
  /** For so long nothing more is put in after that, in milliseconds. Then the store is tried again. */
  WEEK = 7 * 24 * 3600 * 1000

/** What a store needs of the page around it. A test gives its own. */
export interface Page {
  /** The mark of each kept file, by its path in public/assets. */
  marks: Record<string, string>
  /** The address of a file, by its path. */
  address(path: string): string
  /** The address of the page, from which those are counted. */
  here(): string
  /** The browser's stores. A page that did not come safely has none. */
  caches(): CacheStorage | undefined
  /** How many bytes of room the browser says this page still has. One that cannot say counts as having none. */
  room(): Promise<number>
  /** What the page remembers from one visit to the next. A page may be refused it: asking for it, or using it, may throw. */
  memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  fetch: typeof fetch
  /** How long the store may take to open, and then to answer, in milliseconds. One that takes longer is done without. */
  patience: [open: number, answer: number]
}

/** What a promise gives, unless it takes longer than so many milliseconds. */
function soon<T>(p: Promise<T>, ms: number) {
  return new Promise<T>((yes, no) => {
    const late = setTimeout(() => no(new Error('The store did not answer')), ms)
    void p.then(yes, no).finally(() => clearTimeout(late))
  })
}

/** All of a file is here. */
const all = (bytes: number): Some => ({ lengthComputable: true, loaded: bytes, total: bytes })

/**
 * The bytes of an answer. While they come, `some` hears how many are here, if the server said how many there are, and at the
 * end that all of them are.
 */
async function body(r: Response, some?: (e: Some) => void) {
  const total = Number(r.headers.get('Content-Length')) || 0
  if (!some) return r.arrayBuffer()
  if (!total || !r.body) {
    const bytes = await r.arrayBuffer()
    some(all(bytes.byteLength))
    return bytes
  }
  const parts: Uint8Array[] = [],
    reader = r.body.getReader()
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    loaded += value.length
    some({ lengthComputable: true, loaded, total })
  }
  const whole = new Uint8Array(loaded)
  let at = 0
  for (const p of parts) {
    whole.set(p, at)
    at += p.length
  }
  some(all(loaded))
  return whole.buffer
}

/**
 * The bytes of a kept file as its reader wants them: unsqueezed, if a build published the file squeezed. A file of a type that
 * is never squeezed, and one that came as it is, are given as they are. What will not unsqueeze throws, as what cannot be read.
 */
export async function unsqueezed(path: string, bytes: ArrayBuffer): Promise<ArrayBuffer> {
  if (!squeezes(path) || !isSqueezed(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)))) return bytes
  if (typeof DecompressionStream !== 'undefined')
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  // Safari before 16.4 has no such stream. Only there is this fetched, and it is part of what the game has anyway.
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js'),
    plain = gunzipSync(new Uint8Array(bytes))
  return plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer
}

/** The store, and the names of what is in it. */
interface Opened {
  store: Cache
  names: Set<string>
}

/** Deletes what is not among the names of `now`, this build's, and stores of an older name. It goes by the names: nothing is read. */
async function clear(stores: CacheStorage, { store, names }: Opened, now: Set<string>) {
  try {
    for (const name of [...names]) {
      if (now.has(name)) continue
      names.delete(name)
      await store.delete(name)
    }
    for (const name of await stores.keys()) if (name !== NAME && name.startsWith(PREFIX)) await stores.delete(name)
  } catch {
    // The next start tries again.
  }
}

/**
 * Whether a file would not go in at a visit of the last week. A browser that refuses files while it says that it has room
 * would otherwise fetch them at every visit with nobody keeping them. An older note is removed, and the store is tried again.
 */
function noted(page: Page) {
  try {
    const memory = page.memory(),
      said = memory.getItem(NOTE)
    if (said === null) return false
    const age = Date.now() - Number(said)
    if (age >= 0 && age < WEEK) return true
    memory.removeItem(NOTE)
  } catch {
    // A page that may remember nothing has no note.
  }
  return false
}
/** Notes that a file would not go in just now, for the visits after. */
function note(page: Page) {
  try {
    page.memory().setItem(NOTE, String(Date.now()))
  } catch {
    // Then this visit alone knows of it.
  }
}
/** How much room the page has, in bytes. A browser that cannot say, or does not answer in so many milliseconds, counts as having none. */
const roomOf = (page: Page, ms: number) =>
  soon(
    Promise.resolve().then(() => page.room()),
    ms,
  ).catch(() => 0)

export function keptStore(page: Page) {
  const { marks, whole } = soundMarks(page.marks),
    [toOpen, toAnswer] = page.patience,
    /** A file's address in full, which is its name in the store. */
    nameOf = (path: string) => new URL(page.address(path), page.here()).href,
    /** Files on their way into the store, by name. */
    going = new Map<string, Promise<void>>()
  let opened: Promise<Opened | null> | undefined,
    /** A file did not go in, now or lately, or there is no room: nothing more is put in. What is in the store is still used. */
    full = false,
    /** The store failed, or did not answer: the rest goes without it. */
    broken = false

  /**
   * The store, opened once, with the names of what is in it, and cleared as soon as it is open. Nothing where there is none
   * to be had. The names are read once, so that a file that is not in it is asked of the network without asking the store.
   */
  function open() {
    opened ??= (async () => {
      try {
        const stores = page.caches()
        if (!stores) return null
        const [o, room] = await Promise.all([
          soon(
            stores.open(NAME).then(async store => ({ store, names: new Set((await store.keys()).map(k => k.url)) })),
            toOpen,
          ),
          roomOf(page, toOpen),
        ])
        // Every file that did not go in would be fetched again at each visit, with nobody keeping it.
        full = noted(page) || !(room >= ROOM)
        // By a list that is spoiled nothing is thrown away: what it fails to name may well be of this build.
        if (whole) void clear(stores, o, new Set(Object.keys(marks).map(nameOf)))
        return o
      } catch {
        // Some private windows refuse it, and so may a page that is shown inside another.
        return null
      }
    })()
    return opened
  }
  const storeFor = async (path: string) => (marks[path] && !broken ? open() : null)

  /** A file out of the store, if it is there whole. */
  async function held({ store, names }: Opened, name: string) {
    if (!names.has(name)) return null
    try {
      const found = await soon(
        store.match(name).then(async r => r && { bytes: await r.arrayBuffer(), said: r.headers.get(BYTES) }),
        toAnswer,
      )
      if (found && found.bytes.byteLength === Number(found.said)) return found.bytes
      // The browser has emptied the store meanwhile, or the file was cut short.
      names.delete(name)
      if (found) await soon(store.delete(name), toAnswer)
    } catch {
      broken = true
    }
    return null
  }
  async function download(path: string, from: string, keeping: boolean, some?: (e: Some) => void) {
    // What goes into the store is not left in the browser's own cache as well.
    const r = await (keeping ? page.fetch(from, { cache: 'no-store' }) : page.fetch(from))
    if (!r.ok) throw new Error(`${path} did not load`)
    // While somebody works on the game, a page comes in place of a file that is not there.
    if (!marks[path] && r.headers.get('Content-Type')?.startsWith('text/html')) throw new Error(missing(path))
    return body(r, some)
  }
  function put({ store, names }: Opened, name: string, copy: Response) {
    const on: Promise<void> = Promise.resolve()
      .then(() => store.put(name, copy))
      .then(
        () => void names.add(name),
        () => {
          // No room, most likely. The rest is fetched the ordinary way, for the browser's own cache to keep: at this visit,
          // and at those of the week to come.
          full = true
          note(page)
        },
      )
      .then(() => {
        if (going.get(name) === on) going.delete(name)
      })
    going.set(name, on)
  }

  /** Deletes a file in the store, once it is in if it is on its way there. Whether it had one. */
  async function forget(path: string) {
    const o = await storeFor(path)
    if (!o) return false
    const name = nameOf(path)
    try {
      await soon(going.get(name) ?? Promise.resolve(), toAnswer)
      o.names.delete(name)
      return await soon(o.store.delete(name), toAnswer)
    } catch {
      broken = true
      return false
    }
  }
  /**
   * A kept file, by its path in public/assets, as `read` makes of its bytes. Out of the store if it is there, and otherwise
   * fetched, and put in once it could be read. `some` hears how much of it has come: all at once out of the store. What is
   * in the store and cannot be read is deleted there, and fetched once. A file that was published squeezed is unsqueezed
   * when it has come: so `read` gets it, and so it is kept.
   */
  async function get<T>(
    path: string,
    read: (bytes: ArrayBuffer) => T | Promise<T>,
    some?: (e: Some) => void,
  ): Promise<T> {
    const o = await storeFor(path)
    if (!o) return read(await unsqueezed(path, await download(path, page.address(path), false, some)))
    const name = nameOf(path),
      bytes = await held(o, name)
    if (bytes) {
      some?.(all(bytes.byteLength))
      try {
        return await read(bytes)
      } catch {
        await forget(path)
      }
    }
    const keeping = !full && !broken,
      fresh = await unsqueezed(path, await download(path, name, keeping, some)),
      // Made before the bytes are read: reading may take them away, as decoding a sound does.
      copy = keeping ? new Response(fresh, { headers: { [BYTES]: String(fresh.byteLength) } }) : null,
      value = await read(fresh)
    if (copy) put(o, name, copy)
    return value
  }
  /**
   * Once the store is open, or is done without. Whoever has heavy work to do at the start waits for this first: after it, a
   * file that the store lacks is asked of the network in the same moment, and not when that work is over.
   */
  async function ready() {
    if (Object.keys(marks).length) await open()
  }
  return { get, forget, ready }
}

const own = keptStore({
  marks: MARKS,
  address: asset,
  here: () => location.href,
  caches: () => (typeof caches === 'undefined' ? undefined : caches),
  room: async () => {
    const { quota = 0, usage = 0 } = await navigator.storage.estimate()
    return quota - usage
  },
  memory: () => localStorage,
  // Asked for by name each time: inside Discord the page has put its own in its place.
  fetch: (...ask) => fetch(...ask),
  patience: [2000, 8000],
})
/** A kept file as `read` makes of its bytes: see `keptStore`. Every loader of public/assets asks here, but for the songs. */
export const fetchKept = own.get
/** Deletes the store's copy of a file that turned out not to be readable after all. Whether it had one. */
export const forgetKept = own.forget
/** Once the store is open or done without: see `keptStore`. The game waits for it before it builds its ground. */
export const keptReady = own.ready
