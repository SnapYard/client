// The game's own store of kept files (src/kept-store.ts) where there is no room for them: little of it, a browser that cannot
// say how much it has, and one that refused a file, which the page remembers for a week of visits.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { A, B, BOTH, DAY, line, Memory, NAME, NOTE, settle, Shelves, storeOn, text } from './kept-store-page.ts'

test('where the browser has little room left, or cannot say how much, nothing is put in and no file is fetched in vain', async () => {
  const stores = new Shelves(),
    shelf = await stores.open(NAME),
    visit = async (room: () => Promise<number>, path = 'parts/a.glb') => {
      const net = line(BOTH)
      await storeOn(stores, net, { room }).get(path, text)
      await settle()
      return net.asked.map(([, cache]) => cache)
    }
  shelf.lay(B, 'light b')
  assert.deepEqual(await visit(async () => 150e6), ['ordinary'], 'too little for all the game: the browser keeps it')
  assert.deepEqual(await visit(async () => 0, 'b.light'), [], 'and what is in the store is still used')
  // A browser that cannot say counts as one without room: it has none to ask, it refuses, it never answers, it says nothing.
  const dumb: [string, () => Promise<number>][] = [
    ['none to ask', () => Promise.reject(new TypeError('navigator.storage is undefined'))],
    [
      'none to ask, said at once',
      () => {
        throw new TypeError('navigator.storage is undefined')
      },
    ],
    ['never answers', () => new Promise(() => {})],
    ['says nothing', async () => NaN],
  ]
  for (const [what, room] of dumb) {
    assert.deepEqual(await visit(room), ['ordinary'], what)
    assert.deepEqual(await visit(room, 'b.light'), [], `${what}: what is in the store is still used`)
  }
  assert.deepEqual([...shelf.held.keys()], [B], 'nothing was put in')
  assert.equal(shelf.did.filter(d => d.startsWith('put')).length, 0)
  // One that says enough is believed.
  assert.deepEqual(await visit(async () => 200e6), ['no-store'])
  assert.deepEqual([...shelf.held.keys()].sort(), [A, B].sort())
})

test('a file that would not go in is remembered for a week of visits: nothing is put in meanwhile, nor fetched in vain', async () => {
  const stores = new Shelves(),
    shelf = await stores.open(NAME),
    memory = new Memory(),
    visit = async (path = 'parts/a.glb') => {
      const net = line(BOTH)
      await storeOn(stores, net, { memory: () => memory }).get(path, text)
      await settle()
      return net.asked.map(([, cache]) => cache)
    },
    puts = () => shelf.did.filter(d => d.startsWith('put')).length
  shelf.lay(B, 'light b')
  shelf.fail.put = 'refuse'
  const from = Date.now()
  assert.deepEqual(await visit(), ['no-store'])
  assert.deepEqual([...memory.held.keys()], [NOTE], 'the page notes it')
  const when = Number(memory.held.get(NOTE))
  assert.ok(when >= from && when <= Date.now(), 'with the time')
  assert.equal(puts(), 1)
  // The visits after, also when the browser would take files again: the browser's own cache keeps them.
  shelf.fail.put = undefined
  assert.deepEqual(await visit(), ['ordinary'])
  assert.deepEqual(await visit('b.light'), [], 'what is in the store is still used')
  memory.held.set(NOTE, String(Date.now() - 6.9 * DAY))
  assert.deepEqual(await visit(), ['ordinary'])
  assert.equal(puts(), 1, 'nothing is put in')
  assert.equal(memory.held.size, 1, 'and the note stays')
  // After a week the store is tried again, and the note is gone.
  memory.held.set(NOTE, String(Date.now() - 7.1 * DAY))
  assert.deepEqual(await visit(), ['no-store'])
  assert.equal(memory.held.size, 0)
  assert.equal(shelf.text(A), 'model a')
  // A note that says nothing, or is from a time to come, is no note.
  for (const said of ['soon', '', String(Date.now() + DAY)]) {
    shelf.held.delete(A)
    memory.held.set(NOTE, said)
    assert.deepEqual(await visit(), ['no-store'], said)
    assert.equal(memory.held.size, 0)
    assert.equal(shelf.text(A), 'model a')
  }
})

test('a page that may remember nothing behaves as one without a note', async t => {
  const page = async (memory: () => Memory, forgets: boolean) => {
    const stores = new Shelves(),
      shelf = await stores.open(NAME),
      visit = async () => {
        const net = line(BOTH),
          store = storeOn(stores, net, { memory })
        assert.equal(await store.get('parts/a.glb', text), 'model a')
        await settle()
        assert.equal(await store.get('parts/a.glb', text), 'model a')
        await settle()
        return net.asked.map(([, cache]) => cache)
      }
    shelf.fail.put = 'refuse'
    assert.deepEqual(await visit(), ['no-store', 'ordinary'], 'this visit knows that the file would not go in')
    assert.deepEqual(await visit(), forgets ? ['no-store', 'ordinary'] : ['ordinary', 'ordinary'])
    shelf.fail.put = undefined
    assert.deepEqual(await visit(), forgets ? ['no-store'] : ['ordinary', 'ordinary'])
    assert.equal(shelf.text(A), forgets ? 'model a' : undefined)
  }
  await t.test('it may not even ask for its memory', () =>
    page(() => {
      throw new DOMException('Not for this page', 'SecurityError')
    }, true),
  )
  await t.test('nothing can be written', async () => {
    const memory = new Memory()
    memory.fail = ['setItem']
    await page(() => memory, true)
  })
  await t.test('nothing can be read', async () => {
    const memory = new Memory()
    memory.fail = ['getItem']
    await page(() => memory, true)
    assert.equal(memory.held.size, 1, 'though it was written')
  })
  await t.test('one that does remember, for comparison', () => {
    const memory = new Memory()
    return page(() => memory, false)
  })
  await t.test('an old note that cannot be removed does not count either', async () => {
    const stores = new Shelves(),
      net = line(BOTH),
      memory = new Memory()
    memory.held.set(NOTE, String(Date.now() - 8 * DAY))
    memory.fail = ['removeItem']
    assert.equal(await storeOn(stores, net, { memory: () => memory }).get('parts/a.glb', text), 'model a')
    await settle()
    assert.deepEqual(net.asked, [[A, 'no-store']])
    assert.equal(stores.all.get(NAME)!.text(A), 'model a')
  })
})
