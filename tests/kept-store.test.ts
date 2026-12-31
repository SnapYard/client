// The game's own store of kept files (src/kept-store.ts), with a store and a line of our own: what is in it is used without
// asking, what is not is fetched and put in, what the build does not name is deleted, and whatever the store does wrong the
// file still comes. What it does for lack of room is in kept-store-room.test.ts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Page } from '../src/kept-store.ts'
import type { Some } from '../src/render/loading.ts'
import {
  A,
  address,
  B,
  BOTH,
  full,
  HERE,
  LIGHT,
  line,
  loadBaked,
  MODELS,
  NAME,
  NOTE,
  remembered,
  settle,
  Shelves,
  shelves,
  storeOn,
  text,
} from './kept-store-page.ts'

test('a file that is not in the store is fetched, given and put in, and the next visit asks nobody for it', async () => {
  const stores = new Shelves(),
    net = line(BOTH)
  assert.equal(await storeOn(stores, net).get('parts/a.glb', text), 'model a')
  assert.deepEqual(net.asked, [[A, 'no-store']], 'asked so that the browser keeps no second copy of its own')
  await settle()
  const shelf = stores.all.get(NAME)!
  assert.deepEqual([...shelf.held.keys()], [A], 'under the name that says what is in it')
  assert.equal(shelf.text(A), 'model a')
  // Another visit: a new page, the same store.
  const told: Some[] = []
  assert.equal(await storeOn(stores, net).get('parts/a.glb', text, e => told.push(e)), 'model a')
  assert.equal(net.asked.length, 1, 'nobody was asked again')
  assert.deepEqual(told, [{ lengthComputable: true, loaded: 7, total: 7 }], 'and it counts as here at once')
  // A store that the browser has emptied meanwhile is filled again.
  shelf.held.clear()
  const third = storeOn(stores, net)
  assert.equal(await third.get('parts/a.glb', text), 'model a')
  await settle()
  assert.deepEqual([net.asked.length, shelf.text(A)], [2, 'model a'])
  // What went in during a visit is there for the rest of it.
  assert.equal(await third.get('parts/a.glb', text), 'model a')
  assert.equal(net.asked.length, 2, 'asked for twice in one visit, fetched once')
  // Unless the browser empties the store in the middle of it: then the file is fetched and put in again.
  shelf.held.clear()
  assert.equal(await third.get('parts/a.glb', text), 'model a')
  await settle()
  assert.deepEqual([net.asked.length, shelf.text(A)], [3, 'model a'])
  assert.equal(await third.get('parts/a.glb', text), 'model a')
  assert.equal(net.asked.length, 3)
})

test('once the store is ready, a file that it lacks is asked of the network in the same moment, and the store is not', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME),
    store = storeOn(stores, net)
  shelf.lay(B, 'light b')
  stores.lag = 20
  await store.ready()
  assert.deepEqual(shelf.did, ['keys'], 'it is ready when it knows what it has, and not before')
  const both = Promise.all([store.get('parts/a.glb', text), store.get('b.light', text)])
  // No time goes by: whatever else the page does next, such as building its ground, the line is already at work.
  for (let n = 0; n < 20; n++) await null
  assert.deepEqual(net.asked, [[A, 'no-store']])
  assert.deepEqual(await both, ['model a', 'light b'])
  await settle()
  assert.deepEqual(
    shelf.did.filter(d => d.startsWith('match')),
    [`match ${B}`],
    'only what it has is looked for in it',
  )
  // Where there is no store at all, it is ready at once.
  await storeOn(undefined, net).ready()
  await storeOn(stores, net, { marks: {}, address: address({}) }).ready()
})

test('at the start everything that the build does not name is deleted, by its name alone, and what it names stays', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME),
    old = new URL('./kept/parts/a.9999999999.glb', HERE).href,
    gone = new URL('./kept/gone.5555555555.light', HERE).href
  shelf.lay(A, 'model a')
  shelf.lay(old, 'model a as it was')
  shelf.lay(gone, 'light of a place that is no more')
  await stores.open('snapyard-kept-0')
  await stores.open('somebody-elses')
  const store = storeOn(stores, net)
  // Something is put in while the clearing goes on.
  assert.deepEqual(await Promise.all([store.get('parts/a.glb', text), store.get('b.light', text)]), [
    'model a',
    'light b',
  ])
  await settle()
  assert.deepEqual([...shelf.held.keys()].sort(), [A, B].sort())
  assert.deepEqual([...stores.all.keys()].sort(), [NAME, 'somebody-elses'], 'and a store of an older name is deleted')
  assert.deepEqual(net.asked, [[B, 'no-store']])
  assert.deepEqual(
    shelf.did.filter(d => !d.startsWith('put') && !d.includes(A) && !d.includes(B)).sort(),
    ['keys', `delete ${old}`, `delete ${gone}`].sort(),
    'nothing that is deleted was read first',
  )
  // Once at the start, and not for every file.
  assert.equal(shelf.did.filter(d => d === 'keys').length, 1)
})

test('while somebody works on the game no file has a mark, and nothing is stored', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    store = storeOn(stores, net, { marks: {}, address: address({}) })
  assert.equal(await store.get('parts/a.glb', text), 'model a at work')
  assert.equal(await store.forget('parts/a.glb'), false)
  await settle()
  assert.deepEqual(net.asked, [['./assets/parts/a.glb', 'ordinary']], 'by its address as it is, the ordinary way')
  assert.equal(stores.opens, 0, 'the store is not even opened')
})

test('while somebody works on the game, a file that is not there is named, with the command that builds it', async () => {
  // What the server for that gives then: the game's own page, as if all were well.
  const page = (async () =>
      new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })) as typeof globalThis.fetch,
    none = { marks: {}, address: address({}) },
    store = storeOn(undefined, { asked: [], fetch: page }, none),
    says = (path: string, get = store.get) =>
      get(path, b => JSON.parse(text(b)) as unknown).then(
        () => '',
        (e: Error) => e.message,
      )
  assert.equal(
    await says('parts/my-piece.glb'),
    'public/assets/parts/my-piece.glb was not found. This builds it: node blender/build.mjs parts:my-piece',
  )
  assert.match(await says('wardrobe/hats.glb'), /build\.mjs wardrobe:hats$/)
  assert.match(await says('temple.glb'), /build\.mjs temple$/)
  assert.match(await says('my-pack-far.glb'), /my-pack-far\.glb was not found.*build\.mjs my-pack$/)
  assert.match(await says('sky-dusk.json'), /build\.mjs sky-dusk$/)
  assert.match(await says('sounds/none.wav'), /sounds\/none\.wav was not found\.$/)
  // In a published game nothing of that is said, whatever comes in place of a file, and a file that is refused is as it was.
  const published = storeOn(undefined, { asked: [], fetch: page })
  assert.match(await says('parts/a.glb', published.get), /Unexpected token/)
  assert.equal(await says('parts/a.glb', storeOn(undefined, line({})).get), 'parts/a.glb did not load')
  assert.equal(await says('parts/a.glb', storeOn(undefined, line({}), none).get), 'parts/a.glb did not load')
})

test('where there is no store, or it will not open, files come the ordinary way', async t => {
  const without = async (stores: Shelves | undefined, more: Partial<Page> = {}) => {
    const net = line(BOTH),
      store = storeOn(stores, net, more)
    assert.deepEqual(await Promise.all([store.get('parts/a.glb', text), store.get('b.light', text)]), [
      'model a',
      'light b',
    ])
    assert.equal(await store.get('parts/a.glb', text), 'model a')
    assert.equal(await store.forget('parts/a.glb'), false)
    await settle()
    assert.deepEqual(
      net.asked.map(([, cache]) => cache),
      ['ordinary', 'ordinary', 'ordinary'],
      'so that the browser itself keeps them',
    )
  }
  await t.test('a page that did not come safely has none', () => without(undefined))
  await t.test('a page that may not even ask for it', () =>
    without(undefined, {
      caches() {
        throw new DOMException('Not here', 'SecurityError')
      },
    }),
  )
  await t.test('a private window refuses to open it', async () => {
    const stores = new Shelves()
    stores.opening = 'refuse'
    await without(stores)
    assert.equal(stores.opens, 1, 'asked once, not for every file')
  })
  await t.test('one that never opens is not waited for', async () => {
    const stores = new Shelves()
    stores.opening = 'hang'
    await without(stores)
    assert.equal(stores.opens, 1)
  })
  await t.test('nor one that opens and never says what is in it', async () => {
    const stores = new Shelves()
    ;(await stores.open(NAME)).fail.keys = 'hang'
    await without(stores)
  })
})

test('a file that will not go in for lack of room is given all the same, and the rest comes the ordinary way', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME),
    store = storeOn(stores, net)
  shelf.lay(B, 'light b')
  shelf.fail.put = 'refuse'
  assert.equal(await store.get('parts/a.glb', text), 'model a')
  await settle()
  assert.equal(await store.get('parts/a.glb', text), 'model a')
  await settle()
  assert.deepEqual(net.asked, [
    [A, 'no-store'],
    [A, 'ordinary'],
  ])
  assert.equal(shelf.did.filter(d => d.startsWith('put')).length, 1, 'nothing more is put in')
  assert.equal(await store.get('b.light', text), 'light b')
  assert.equal(net.asked.length, 2, 'and what is in the store is still used')
})
test('a store that fails or never answers is done without for the rest of the visit', async t => {
  for (const way of ['refuse', 'hang'] as const)
    await t.test(way, async () => {
      const stores = new Shelves(),
        net = line(BOTH),
        shelf = await stores.open(NAME),
        store = storeOn(stores, net)
      shelf.lay(A, 'model a')
      shelf.fail.match = way
      assert.equal(await store.get('parts/a.glb', text), 'model a')
      const asked = shelf.did.length
      assert.equal(await store.get('b.light', text), 'light b')
      assert.equal(await store.get('parts/a.glb', text), 'model a')
      await settle()
      assert.deepEqual(
        net.asked.map(([, cache]) => cache),
        ['ordinary', 'ordinary', 'ordinary'],
      )
      assert.equal(shelf.did.length, asked, 'it is not asked again')
    })
})

test('an entry that was cut short is deleted and the file fetched whole', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME)
  shelf.lay(A, 'mod', 7)
  assert.equal(await storeOn(stores, net).get('parts/a.glb', text), 'model a')
  await settle()
  assert.deepEqual([net.asked, shelf.text(A)], [[[A, 'no-store']], 'model a'])
})

test('what is in the store and cannot be read is deleted and fetched once, and what cannot be read is never put in', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME),
    seen: string[] = [],
    model = (bytes: ArrayBuffer) => {
      seen.push(text(bytes))
      if (!text(bytes).startsWith('model')) throw new Error('Not a model')
      return text(bytes)
    }
  shelf.lay(A, 'rubbish')
  assert.equal(await storeOn(stores, net).get('parts/a.glb', model), 'model a')
  await settle()
  assert.deepEqual([seen, net.asked.length, shelf.text(A)], [['rubbish', 'model a'], 1, 'model a'])
  // The line itself sends rubbish: a page of some server's own in the file's place.
  const bad = line({ [A]: 'Please sign in' })
  shelf.lay(A, 'rubbish')
  await assert.rejects(storeOn(stores, bad).get('parts/a.glb', model), /Not a model/)
  await settle()
  assert.equal(bad.asked.length, 1, 'once, and no more')
  assert.equal(shelf.held.size, 0, 'neither stays in the store')
  // And a file that is not there at all.
  await assert.rejects(storeOn(stores, line({})).get('parts/a.glb', model), /parts\/a\.glb did not load/)
  await settle()
  assert.equal(shelf.held.size, 0)
})

test('reading may take the bytes away, as decoding a sound does: what is put in is whole', async () => {
  const stores = new Shelves(),
    net = line({ [full('sounds/c.wav')]: 'a sound' }),
    take = (bytes: ArrayBuffer) => text(structuredClone(bytes, { transfer: [bytes] }))
  assert.equal(await storeOn(stores, net).get('sounds/c.wav', take), 'a sound')
  await settle()
  assert.equal(stores.all.get(NAME)!.text(full('sounds/c.wav')), 'a sound')
  assert.equal(await storeOn(stores, net).get('sounds/c.wav', take), 'a sound')
  assert.equal(net.asked.length, 1)
})

test('a file can be forgotten, also while it is still on its way in', async () => {
  const stores = new Shelves(),
    net = line(BOTH),
    shelf = await stores.open(NAME),
    store = storeOn(stores, net)
  assert.equal(await store.forget('parts/a.glb'), false, 'there was none')
  shelf.lag = 20
  assert.equal(await store.get('parts/a.glb', text), 'model a')
  assert.equal(shelf.held.size, 0, 'nobody waits for it to go in')
  assert.equal(await store.forget('parts/a.glb'), true)
  await new Promise(done => setTimeout(done, 40))
  assert.equal(shelf.held.size, 0, 'it did not go in after it was forgotten')
  assert.equal(await store.get('parts/a.glb', text), 'model a')
  assert.equal(net.asked.length, 2)
})

test('a loader hears how much of a file has come: as it comes, or at its end when nobody said how much there is', async () => {
  const pieces = ['mod', 'el', ' a'],
    slowly = (said: boolean) => () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            for (const p of pieces) c.enqueue(new TextEncoder().encode(p))
            c.close()
          },
        }),
        said ? { headers: { 'Content-Length': '7' } } : undefined,
      ),
    hear = async (said: boolean, stores?: Shelves) => {
      const told: [number, number][] = [],
        store = storeOn(stores, line(BOTH, slowly(said)))
      assert.equal(await store.get('parts/a.glb', text, e => told.push([e.loaded, e.total])), 'model a')
      return told
    }
  for (const stores of [new Shelves(), undefined]) {
    assert.deepEqual(await hear(true, stores), [
      [3, 7],
      [5, 7],
      [7, 7],
      [7, 7],
    ])
    assert.deepEqual(await hear(false, stores && new Shelves()), [[7, 7]])
  }
})

test('light that has gone bad in the store is deleted there and fetched once more, by the game itself', async () => {
  const light = MODELS.find(m => m.pack === 'foundry')!.light!,
    shelf = await shelves.open(NAME),
    file = (name: string) => readFileSync(new URL(`../public/assets/${name}.light`, import.meta.url)),
    kept = (name: string) => new URL(`./kept/${name}.${LIGHT[name]}.light`, HERE).href,
    lay = (name: string, body: Uint8Array) =>
      shelf.held.set(kept(name), { body, headers: [['x-bytes', String(body.length)]] }),
    asked: string[] = []
  assert.deepEqual(
    [light.air, light.of.length, light.of[0].map[0], light.of[0].points],
    ['foundry-air', 1, 'foundry-map', 'foundry-points'],
  )
  // Its beginning is right and the rest is not: nothing but decoding it can tell.
  const bad = new Uint8Array(file('foundry-map'))
  bad.fill(7, bad.length >> 1)
  lay('foundry-air', file('foundry-air'))
  lay('foundry-map', bad)
  lay('foundry-points', file('foundry-points'))
  const before = globalThis.fetch
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    asked.push(`${url} ${init?.cache}`)
    return new Response(file(/kept\/([\w-]+)\./.exec(url)![1]))
  }) as typeof fetch
  try {
    const files = await loadBaked(light, false)
    assert.equal(files.of.size, 1)
    await settle()
    assert.deepEqual(
      asked.sort(),
      [`${kept('foundry-map')} no-store`, `${kept('foundry-points')} no-store`],
      'the two that are read together',
    )
    assert.deepEqual(
      shelf.held.get(kept('foundry-map'))!.body,
      new Uint8Array(file('foundry-map')),
      'and the good one is kept',
    )
    // Rubbish from the line is not kept, and the light is done without, as when the line is cut.
    shelf.held.clear()
    globalThis.fetch = (async () => new Response('Please sign in')) as unknown as typeof fetch
    await assert.rejects(loadBaked(light, false), /Not a file of light/)
    await settle()
    assert.equal(shelf.held.size, 0)
    // The game's own page remembers in localStorage that a file would not go in.
    assert.equal(remembered.held.size, 0)
    shelf.fail.put = 'refuse'
    globalThis.fetch = (async (url: string) =>
      new Response(file(/kept\/([\w-]+)\./.exec(url)![1]))) as unknown as typeof fetch
    await loadBaked(light, false)
    await settle()
    assert.deepEqual([...remembered.held.keys()], [NOTE])
    assert.ok(Date.now() - Number(remembered.held.get(NOTE)) < 5000)
  } finally {
    globalThis.fetch = before
  }
})
