// The game's own store of kept files (src/kept-store.ts) and the files that a build publishes squeezed (keeping.ts): they are
// unsqueezed when they have come, for whoever reads them and for the store, which keeps them so. What will not unsqueeze
// counts as what cannot be read.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { Some } from '../src/render/loading.ts'
import { A, B, line, NAME, settle, Shelves, storeOn, text } from './kept-store-page.ts'

const { unsqueezed } = await import('../src/kept-store.ts')

const MODEL = 'a model, and much the same again. '.repeat(200),
  /** As a build squeezes a file. */
  squeeze = (plain: string | Uint8Array) => new Uint8Array(gzipSync(plain, { level: 9 })),
  bytes = (s: string) => new TextEncoder().encode(s),
  /** It begins as a squeezed file does, and is none. */
  RUBBISH = new Uint8Array([0x1f, 0x8b, ...bytes('Please sign in to go on')]),
  /** A line whose files are bytes, by address in full. */
  wire = (files: Record<string, Uint8Array>) =>
    line(Object.fromEntries(Object.keys(files).map(k => [k, k])), at => new Response(whole(files[at]))),
  whole = (b: Uint8Array) => new Uint8Array(b).buffer

test('a file that was published squeezed is unsqueezed when it has come: so its reader gets it, and so it is kept', async () => {
  const small = squeeze(MODEL),
    stores = new Shelves(),
    net = wire({ [A]: small }),
    told: Some[] = []
  assert.ok(small.length < MODEL.length / 10)
  assert.equal(await storeOn(stores, net).get('parts/a.glb', text, e => told.push(e)), MODEL)
  assert.deepEqual(
    told.at(-1),
    { lengthComputable: true, loaded: small.length, total: small.length },
    'counted as it travels',
  )
  await settle()
  const shelf = stores.all.get(NAME)!,
    kept = shelf.held.get(A)!
  assert.equal(text(whole(kept.body)), MODEL, 'the store has it unsqueezed')
  assert.deepEqual(kept.headers, [['x-bytes', String(MODEL.length)]])
  // The next visit asks nobody, and has nothing to unsqueeze: it could not if it had to.
  const again: Some[] = [],
    stream = Object.getOwnPropertyDescriptor(globalThis, 'DecompressionStream')!
  Object.defineProperty(globalThis, 'DecompressionStream', {
    configurable: true,
    get() {
      throw new Error('nothing is unsqueezed out of the store')
    },
  })
  try {
    assert.equal(await storeOn(stores, net).get('parts/a.glb', text, e => again.push(e)), MODEL)
  } finally {
    Object.defineProperty(globalThis, 'DecompressionStream', stream)
  }
  assert.equal(net.asked.length, 1)
  assert.deepEqual(again, [{ lengthComputable: true, loaded: MODEL.length, total: MODEL.length }])
  // A page that has no store unsqueezes as well.
  assert.equal(await storeOn(undefined, net).get('parts/a.glb', text), MODEL)
  assert.deepEqual([net.asked.length, net.asked.at(-1)![1]], [2, 'ordinary'])
  // And so does one whose store takes nothing more in.
  const full = new Shelves()
  assert.equal(await storeOn(full, net, { room: async () => 0 }).get('parts/a.glb', text), MODEL)
  await settle()
  assert.deepEqual([net.asked.at(-1)![1], full.all.get(NAME)!.held.size], ['ordinary', 0])
})

test('a file that came as it is passes through, and so does one of a type that is never squeezed', async () => {
  const plain = whole(bytes(MODEL))
  assert.equal(await unsqueezed('parts/a.glb', plain), plain, 'the very bytes')
  // Light is never squeezed: one that happened to begin as a squeezed file does is light all the same.
  const light = whole(RUBBISH)
  assert.equal(await unsqueezed('b.light', light), light)
  assert.equal(await unsqueezed('sounds/song.m4a', light), light)
  const stores = new Shelves(),
    net = wire({ [B]: RUBBISH })
  assert.deepEqual(await storeOn(stores, net).get('b.light', b => new Uint8Array(b)), RUBBISH)
  await settle()
  assert.deepEqual(stores.all.get(NAME)!.held.get(B)!.body, RUBBISH)
  // Too short to be anything.
  for (const n of [0, 1, 2])
    assert.equal((await unsqueezed('parts/a.glb', whole(RUBBISH.subarray(0, n)))).byteLength, n)
})

test('a squeezed file that will not unsqueeze counts as one that cannot be read', async t => {
  const small = squeeze(MODEL)
  for (const [what, bad] of [
    ['rubbish that begins as a squeezed file does', RUBBISH],
    ['a squeezed file that was cut short', small.subarray(0, small.length >> 1)],
  ] as const)
    await t.test(what, async () => {
      // From the line: the reader never sees it, nothing is kept, and whoever asked hears of it, as when a file does not come.
      const stores = new Shelves(),
        shelf = await stores.open(NAME)
      let read = 0
      await assert.rejects(
        storeOn(stores, wire({ [A]: bad })).get('parts/a.glb', b => {
          read++
          return text(b)
        }),
      )
      await settle()
      assert.deepEqual([read, shelf.held.size], [0, 0])
      // Were it in the store, its reader could make nothing of it: it is deleted there, and the file is fetched once.
      shelf.held.set(A, { body: new Uint8Array(bad), headers: [['x-bytes', String(bad.length)]] })
      const net = wire({ [A]: small }),
        model = (b: ArrayBuffer) => {
          assert.equal(text(b), MODEL)
          return text(b)
        }
      assert.equal(await storeOn(stores, net).get('parts/a.glb', model), MODEL)
      await settle()
      assert.deepEqual(net.asked, [[A, 'no-store']])
      assert.equal(text(whole(shelf.held.get(A)!.body)), MODEL)
    })
})

test('a browser without a stream to unsqueeze with gets the same bytes another way', async () => {
  // Bytes of every kind, some of them alike: a third of a million.
  const plain = new Uint8Array(333_333)
  for (let i = 0, x = 7; i < plain.length; i++) plain[i] = i % 5 ? (x = (x * 1103515245 + 12345) >>> 0) >>> 24 : 65
  const small = squeeze(plain),
    cut = small.subarray(0, small.length - 100),
    stream = Object.getOwnPropertyDescriptor(globalThis, 'DecompressionStream')!,
    both = async (b: Uint8Array) => {
      const with_ = await unsqueezed('forge.glb', whole(b)).catch(() => null)
      Object.defineProperty(globalThis, 'DecompressionStream', { value: undefined, configurable: true })
      try {
        assert.equal(typeof DecompressionStream, 'undefined')
        return [with_, await unsqueezed('forge.glb', whole(b)).catch(() => null)]
      } finally {
        Object.defineProperty(globalThis, 'DecompressionStream', stream)
      }
    }
  assert.ok(small.length < plain.length)
  assert.deepEqual(new Uint8Array(gunzipSync(small)), plain)
  const [with_, without] = await both(small)
  assert.ok(with_ instanceof ArrayBuffer && without instanceof ArrayBuffer)
  assert.equal(without.byteLength, plain.length, 'its own bytes, and no more')
  assert.deepEqual(new Uint8Array(with_), plain)
  assert.deepEqual(new Uint8Array(without), plain)
  assert.equal(typeof DecompressionStream, 'function', 'and the stream is back')
  // Where the browser has a stream, that is what unsqueezes: the other way is only fetched where there is none.
  let made = 0
  class Counted extends DecompressionStream {
    constructor(format: CompressionFormat) {
      super(format)
      made++
    }
  }
  Object.defineProperty(globalThis, 'DecompressionStream', { value: Counted, configurable: true })
  try {
    assert.deepEqual(new Uint8Array(await unsqueezed('forge.glb', whole(small))), plain)
  } finally {
    Object.defineProperty(globalThis, 'DecompressionStream', stream)
  }
  assert.equal(made, 1)
  // Neither way makes anything of what is no squeezed file.
  assert.deepEqual(await both(RUBBISH), [null, null])
  assert.deepEqual(await both(cut), [null, null])
})
