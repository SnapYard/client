import test from 'node:test'
import assert from 'node:assert/strict'
import { archive, storeArchive, syncArchive } from '../client/archive.mjs'
import { clearDraft, keepDraft } from '../client/loan.mjs'
import { marks, news, settleSize, startingSize } from '../client/new-parts.mjs'
import { UNIT } from '../sim/parts.mjs'
import { limits, starter, trays } from '../sim/trials.mjs'
import { creature } from './builders.mjs'

const key = 'snapyard.lost-heart.1'
/** A browser's storage, with this save in it. */
function stored(save) {
  const all = new Map(save ? [[key, JSON.stringify(save)]] : [])
  return { getItem: k => all.get(k) ?? null, setItem: (k, v) => all.set(k, v), removeItem: k => all.delete(k) }
}
const at = (stage, progress = stage, more = {}) => ({ stage, progress, ...more })
const sized = (d, size) => ({ ...d, unit: UNIT[size] })
/** The book after the page is closed and opened again. */
function again(db, book) {
  assert.ok(storeArchive(db, book))
  return archive(db)
}

test('Each task says by name what it adds', () => {
  assert.deepEqual([1, 2, 3, 4].map(news), [
    ['New parts: Long leg and Weight', 'New size: Standard · Up to 40 pieces'],
    ['New part: Glider', 'New size: Large · Up to 60 pieces'],
    ['New parts: Wing and Saddle', 'Up to 112 pieces'],
    ['New part: Coil', 'Up to 128 pieces'],
  ])
})
test('The bench marks what is new only at the task the player is at', () => {
  assert.deepEqual(marks(at(1)), { parts: ['stride', 'ballast'], size: 1 })
  assert.deepEqual(marks(at(2)), { parts: ['fin'], size: 2 })
  assert.deepEqual(marks(at(3)), { parts: ['wing', 'seat'], size: -1 })
  assert.deepEqual(marks(at(4)), { parts: ['coil'], size: -1 })
  const none = { parts: [], size: -1 }
  for (const info of [at(0), at(1, 3), at(5), at(1, 1, { garden: {} }), at(1, 1, { echoWalk: {} })])
    assert.deepEqual(marks(info), none)
})
test('A new task starts on its largest size, with every part of the body that came along', () => {
  const db = stored(),
    book = archive(db)
  const scout = creature(),
    hauler = creature({ scale: 1, legs: 4, tail: 1, weight: 1 })
  assert.equal(startingSize(book, at(0), scout), -1)
  for (const [stage, body, size] of [
    [1, scout, 1],
    [1, starter(), 1],
    [2, hauler, 2],
    [2, scout, 2],
  ]) {
    assert.equal(startingSize(book, at(stage), body), size)
    assert.equal(limits(sized(body, size), stage), '')
  }
  assert.equal(startingSize(book, at(2), sized(hauler, 2)), -1, 'nothing to change')
  for (const info of [at(1, 2), at(1, 1, { garden: {} }), at(1, 1, { echoWalk: {} }), at(3), at(4), at(5)])
    assert.equal(startingSize(book, info, scout), -1, JSON.stringify(info))
})
test('Any body that finishes a task may be made larger at the next', () => {
  for (const [stage, tray] of trays.entries()) {
    const next = trays[stage + 1]
    if (!next) continue
    assert.ok(next.budget >= tray.budget)
    for (const [part, n] of Object.entries(tray.limits)) assert.ok(next.limits[part] >= n, part)
  }
})
test('Once the player has taken another size it stays, also after a reload, until a task brings a new one', () => {
  const db = stored({ progress: 1, active: creature(), forms: { 0: creature() } })
  let book = archive(db)
  const scout = creature()
  // The bench opens on Standard, and the page is closed there.
  settleSize(book, at(1), sized(scout, 1))
  keepDraft(book, sized(scout, 1), true)
  book = again(db, book)
  assert.equal(startingSize(book, at(1), scout), 1, 'a look at the bench settles nothing')
  // Tiny by the player's own hand, and back out without waking it.
  settleSize(book, at(1), scout)
  clearDraft(book)
  book = again(db, book)
  assert.equal(startingSize(book, at(1), scout), -1)
  book.progress = 2
  book = again(db, book)
  assert.equal(startingSize(book, at(2), scout), 2)
  settleSize(book, at(2), sized(scout, 2), true)
  assert.equal(startingSize(again(db, book), at(2), scout), -1, 'a body that woke up settles it too')
})
test('A draft left from the task before gets the new size as well', () => {
  const book = archive(stored({ progress: 1, sizedAt: 0, draft: creature({ legs: 4 }), active: creature() }))
  assert.equal(startingSize(book, at(1), book.draft), 1)
})
test('Only going back to a finished task settles nothing for the one ahead', () => {
  const book = archive(stored({ progress: 1, sizedAt: 0 }))
  settleSize(book, at(0, 1), creature(), true)
  assert.equal(book.sizedAt, 0)
})
test('A save from before this loads: the winner of the last task is made larger, a body built since is left alone', () => {
  const scout = creature(),
    other = creature({ legs: 4 }),
    save = { progress: 1, forms: { 0: scout } }
  const sizeOf = more => {
    const book = archive(stored({ ...save, ...more }))
    return startingSize(book, at(1), book.draft ?? book.identity.design)
  }
  assert.equal(sizeOf({ active: scout }), 1)
  assert.equal(sizeOf({}), 1, 'a bare Heart')
  assert.equal(sizeOf({ active: other }), -1)
  assert.equal(sizeOf({ active: scout, draft: other }), -1)
  for (const sizedAt of ['1', -1, 9, null, 0.5]) assert.equal(sizeOf({ active: scout, sizedAt }), 1)
  const db = stored({ ...save, active: scout, draft: null }),
    book = archive(db)
  assert.deepEqual(again(db, book).identity.design, scout)
})
test('An idle second tab learns of the choice, and a visitor keeps no record', () => {
  const db = stored({ progress: 1, sizedAt: 0, active: creature() }),
    a = archive(db)
  assert.ok(storeArchive(db, a))
  const b = archive(db)
  settleSize(a, at(1), creature())
  assert.ok(storeArchive(db, a))
  assert.equal(syncArchive(db, b), 'current')
  assert.equal(b.sizedAt, 1)
  assert.equal(archive(db, true).sizedAt, 0)
})
