// The game's own store of kept files, when what it goes by is spoiled: the list of this build's files, or the store itself.
// Whatever happens, a file that is on the line reaches whoever asked for it, and no sound file is thrown away.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Page } from '../src/kept-store.ts'
import { keptName, soundMarks } from '../src/kept.ts'
import { chance, SEED } from './chance.ts'
import {
  A,
  address,
  B,
  BOTH,
  HERE,
  line,
  MARKS,
  NAME,
  settle,
  type Shelf,
  Shelves,
  storeOn,
  text,
} from './kept-store-page.ts'

/** As the page gives addresses, but safe to ask with a list that is no list. */
const where = (marks: unknown) => (path: string) => {
  const mark = (marks as Record<string, unknown> | null | undefined)?.[path]
  return typeof mark === 'string' ? `./kept/${keptName(path, mark)}` : `./assets/${path}`
}
const many = (n: number) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`parts/p${i}.glb`, i.toString(16).padStart(10, '0')]))

test('a spoiled list of files stops nothing, and nothing in the store is thrown away because of it', async t => {
  const lists: [string, unknown][] = [
    ['a page in place of the list', '<!doctype html><title>Not here</title>'],
    ['half of a list', '{"parts/a.glb":"01234'],
    ['nothing', undefined],
    ['null', null],
    ['a number', 7],
    ['true', true],
    ['an empty list', {}],
    ['a row of names', ['parts/a.glb', 'b.light']],
    ['a list in a list', { files: MARKS }],
    ['marks that are no text', { 'parts/a.glb': 5, 'b.light': null, 'c.light': {} }],
    ['marks that are not marks', { 'parts/a.glb': '../../../x', 'b.light': '' }],
    ['one mark of several spoiled', { ...MARKS, 'b.light': 'AAAA' }],
    ['a file above the folder', { ...MARKS, '../../index.html': '0123456789' }],
    ['a file on another site', { ...MARKS, 'https://elsewhere.test/a.glb': '0123456789' }],
    ['a file at the top of the site', { ...MARKS, '/a.glb': '0123456789' }],
    ['a name from the language', JSON.parse('{"__proto__":"0123456789","constructor":{}}')],
  ]
  for (const [what, marks] of lists)
    await t.test(what, async () => {
      const stores = new Shelves(),
        shelf = await stores.open(NAME),
        old = new URL('./kept/parts/old.5555555555.glb', HERE).href,
        at = (path: string) => new URL(where(marks)(path), HERE).href,
        net = line({ ...BOTH, [at('parts/a.glb')]: 'model a', [at('b.light')]: 'light b' })
      shelf.lay(A, 'model a')
      shelf.lay(B, 'light b')
      shelf.lay(old, 'an old model')
      const store = storeOn(stores, net, { marks: marks as Page['marks'], address: where(marks) })
      await store.ready()
      assert.equal(await store.get('parts/a.glb', text), 'model a')
      assert.equal(await store.get('b.light', text), 'light b')
      await assert.rejects(store.get('gone.glb', text), /gone\.glb did not load/)
      await store.forget('gone.glb')
      await settle()
      for (const name of [A, B, old]) assert.ok(shelf.held.has(name), `${name} is still there`)
      for (const [url] of net.asked) assert.equal(new URL(url, HERE).origin, new URL(HERE).origin)
    })
})

test('a sound list goes on throwing away what it does not name, however long it is', async () => {
  const marks = { ...many(50_000), ...MARKS },
    stores = new Shelves(),
    shelf = await stores.open(NAME),
    old = new URL('./kept/parts/old.5555555555.glb', HERE).href
  shelf.lay(A, 'model a')
  shelf.lay(old, 'an old model')
  const net = line(BOTH),
    store = storeOn(stores, net, { marks, address: address(marks), patience: [2000, 2000] })
  assert.equal(await store.get('parts/a.glb', text), 'model a')
  await settle()
  assert.deepEqual([...shelf.held.keys()], [A])
  assert.deepEqual(net.asked, [], 'and what it names is used')
  assert.deepEqual({ ...soundMarks(marks).marks }, marks)
  assert.ok(soundMarks(marks).whole)
})

/** A store that does as it is told only when `may` says so. Otherwise it refuses, or throws before it has begun. */
function moody<T extends object>(of: T, may: () => boolean, throws: () => boolean): T {
  return new Proxy(of, {
    get(on, key) {
      const v = Reflect.get(on, key, on) as unknown
      if (typeof v !== 'function') return v
      return (...ask: unknown[]) => {
        if (may()) return (v as (...a: unknown[]) => unknown).apply(on, ask)
        const e = new DOMException('Not now', 'InvalidStateError')
        if (throws()) throw e
        return Promise.reject(e)
      }
    },
  })
}
/** Asks for files for some visits, as a page does: a few at once, some again, one forgotten now and then. */
async function visits(stores: Shelves, more: () => Partial<Page>, seed: number) {
  const by = chance(seed)
  for (let visit = 0; visit < 4; visit++) {
    const net = line(BOTH),
      store = storeOn(stores, net, more())
    await store.ready()
    for (let n = 0; n < 6; n++) {
      const asks = Array.from({ length: 1 + by.below(3) }, () => (by.odds(0.5) ? 'parts/a.glb' : 'b.light'))
      assert.deepEqual(
        await Promise.all(asks.map(path => store.get(path, text))),
        asks.map(path => (path === 'b.light' ? 'light b' : 'model a')),
        `seed ${seed}, visit ${visit}`,
      )
      if (by.odds(0.3)) await store.forget(by.odds(0.5) ? 'parts/a.glb' : 'b.light')
    }
    await settle()
  }
}
/** What is in the store is right, or marked as cut short. */
const right = (shelf: Shelf | undefined, seed: number) => {
  for (const [url, said] of [
    [A, 'model a'],
    [B, 'light b'],
  ])
    if (
      shelf?.held.has(url) &&
      Number(shelf.held.get(url)!.headers.find(([h]) => h.toLowerCase() === 'x-bytes')?.[1]) === shelf.text(url)!.length
    )
      assert.equal(shelf.text(url), said, `seed ${seed}`)
}

test('a store that fails at every second call, or whenever it likes, never keeps a file from anybody', async t => {
  let loose: unknown = null
  const note = (e: unknown) => (loose ??= e)
  process.on('unhandledRejection', note)
  t.after(() => process.off('unhandledRejection', note))
  for (let i = 0; i < 60; i++) {
    const seed = SEED * 1000 + i,
      by = chance(seed),
      stores = new Shelves(),
      inner = await stores.open(NAME)
    let calls = i % 2
    // The first of them in turn: all fails at every second call, once from the first and once from the second. The rest by chance.
    const may = i < 4 ? () => calls++ % 2 === 0 : () => by.odds(0.6),
      throws = () => (i < 4 ? i > 1 : by.odds(0.5)),
      shelf = moody(inner, may, throws)
    if (by.odds(0.5)) inner.lay(A, 'model a')
    if (by.odds(0.5)) inner.lay(B, 'light', 7)
    stores.open = async () => {
      stores.opens++
      return shelf
    }
    const outer = moody(stores, may, throws)
    await visits(outer, () => ({}), seed)
    right(inner, seed)
  }
  await settle()
  assert.equal(loose, null, 'and nothing fails behind everybody’s back')
})
