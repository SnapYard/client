import { test } from 'node:test'
import assert from 'node:assert/strict'
import { archive, storeArchive, editBody } from '../client/archive.mjs'
import { returning } from '../client/yard-keeper.mjs'
import { activeSlot, swapRun, travelKey } from '../client/progress.mjs'
import { creature } from './builders.mjs'
import { teachExample } from '../sim/examples.mjs'

const original = 'snapyard.lost-heart.1'
function device() {
  const data = new Map()
  const storage = {
    get length() {
      return data.size
    },
    key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k),
  }
  const scout = creature({ legs: 4 }),
    flyer = creature({ scale: 2, legs: 4, wing: 5.8 })
  const legacy = {
    identity: { name: 'Moss', seed: 64 },
    progress: 5,
    active: flyer,
    bodies: [
      { id: 'a', name: 'Mouse', design: scout },
      { id: 'b', name: 'Kite', design: flyer },
    ],
    forms: { 0: scout, 3: flyer },
    extra: { color: 42 },
  }
  data.set(original, JSON.stringify(legacy))
  return { data, storage }
}
test('An update keeps the same Pip. Each world keeps its own den, activity and away switch.', () => {
  const { data, storage } = device()
  const book = archive(storage)
  Object.assign(book.identity, teachExample({ ...book.identity, who: book.identity }, 0, 'curious'))
  assert.ok(storeArchive(storage, book))
  assert.deepEqual(JSON.parse(data.get(original)).extra, { color: 42 })
  const other = returning(storage, false, 'east')
  assert.deepEqual(other.who.personality, book.identity.personality)
  other.log.mark({ x: 10, y: 2, z: 7 })
  other.log.add('pats')
  const choose = other.forms[1].id
  assert.equal(other.select(choose), '')
  assert.equal(other.log.putAway(true), '')
  const home = returning(storage, false, 'first')
  assert.equal(home.who.name, 'Moss')
  assert.equal(home.forms[home.pick].id, choose)
  assert.equal(home.log.pats, 0)
  assert.equal(home.log.bed, null)
  assert.equal(home.log.away, false)
  assert.equal(swapRun(storage, book), '')
  assert.equal(returning(storage, false, 'east'), null)
  assert.ok(other.log.putAway(false), 'a retired tab cannot change the previous run')
  const fresh = archive(storage)
  assert.ok(storeArchive(storage, fresh))
  assert.equal(swapRun(storage, fresh, true), '')
  const restored = returning(storage, false, 'east')
  assert.equal(restored.log.away, true)
  assert.equal(restored.log.pats, 1)
  assert.deepEqual(restored.log.bed, { x: 10, y: 2, z: 7 })
  assert.equal(restored.forms[restored.pick].id, choose)
  assert.deepEqual(restored.who.personality, book.identity.personality)
  assert.deepEqual(
    restored.shelf.map(b => b.name),
    ['Mouse', 'Kite'],
  )
})
test('A switched playtest slot brings its travel diary forward once', () => {
  const { data, storage } = device()
  const slot = original + '.play.1-2-3'
  data.set(original + '.runs', JSON.stringify({ slot }))
  data.set(slot, data.get(original))
  const old = slot + '.travel.64.yard.first'
  data.set(old, JSON.stringify({ v: 1, away: true, pats: 35 }))
  const current = returning(storage)
  assert.equal(current.log.pats, 35)
  assert.equal(current.log.putAway(false), '')
  assert.equal(returning(storage).log.away, false)
  assert.ok(data.has(travelKey(64) + '.yard.first'))
  assert.equal(JSON.parse(data.get(old)).away, true)
})
test('A retired world, another active slot or a visitor cannot take ownership of a saved Heart', () => {
  const { data, storage } = device()
  let present = true
  const pip = returning(storage, false, 'first', () => present)
  const snapshot = [...data]
  present = false
  assert.ok(pip.log.putAway(true))
  assert.ok(pip.select(pip.forms[1].id))
  assert.ok(pip.rename(pip.forms[1].id, 'New name'))
  const visiting = archive(storage, true)
  assert.equal(visiting.progress, 0)
  assert.equal(visiting.bodies.length, 0)
  assert.ok(editBody(storage, visiting, {}, 'New name'))
  assert.ok(storeArchive(storage, visiting))
  assert.deepEqual([...data], snapshot)
})
test('An unreadable or newer record is never overwritten, including by an old tab', () => {
  for (const raw of ['', '{', 'null', '[]', '"broken"', JSON.stringify({ heartVersion: 99, progress: 6 })]) {
    const { data, storage } = device()
    const old = archive(storage)
    data.set(activeSlot(storage), raw)
    const b = archive(storage)
    assert.ok(b.problem)
    for (const book of [old, b]) {
      book.progress = 3
      assert.ok(!storeArchive(storage, book))
      assert.ok(swapRun(storage, book))
    }
    assert.equal(data.get(original), raw)
  }
})
test('A malformed run pointer never silently switches to the initial playthrough', () => {
  const { data, storage } = device()
  data.set(original + '.runs', JSON.stringify({ slot: 'snapyard-3' }))
  const before = [...data],
    book = archive(storage)
  assert.ok(book.problem)
  assert.equal(storeArchive(storage, book), false)
  assert.equal(returning(storage), null)
  assert.deepEqual([...data], before)
})

test('Switching runs before visiting another world keeps its old home, without replacing newer diaries', () => {
  const { data, storage } = device()
  const slot = original + '.play.8-1-4'
  data.set(original + '.runs', JSON.stringify({ slot }))
  data.set(slot, data.get(original))
  const old = slot + '.travel.64.yard.'
  const home = { x: 12, y: 3, z: 4 }
  data.set(old + 'east', JSON.stringify({ v: 1, bed: home, pats: 21 }))
  data.set(old + 'first', JSON.stringify({ v: 1, pats: 9 }))
  const west = travelKey(64) + '.yard.first'
  data.set(west, JSON.stringify({ v: 1, pats: 18 }))
  assert.equal(swapRun(storage, archive(storage)), '')
  assert.equal(swapRun(storage, archive(storage), true), '')
  assert.equal(returning(storage).log.pats, 18)
  const east = returning(storage, false, 'east')
  assert.deepEqual(east.log.bed, home)
  assert.equal(east.log.pats, 21)
  assert.equal(JSON.parse(data.get(old + 'east')).pats, 21)
})

test('A damaged or newer diary cannot be overwritten by arriving, a pat, a home move or an older tab', () => {
  for (const record of ['', '{', 'null', JSON.stringify({ v: 2, away: true, bed: { x: 3, y: 2, z: 1 } })]) {
    const { data, storage } = device()
    const early = returning(storage)
    const key = travelKey(64) + '.yard.first'
    data.set(key, record)
    for (const traveler of [early, returning(storage)]) {
      traveler.log.visit()
      traveler.log.mark({ x: 8, y: 3, z: 4 })
      traveler.log.add('pats')
      assert.ok(traveler.log.putAway(true))
      assert.equal(data.get(key), record)
    }
  }
})
