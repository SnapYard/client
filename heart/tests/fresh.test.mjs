import test from 'node:test'
import assert from 'node:assert/strict'
import { archive, storeArchive, editBody } from '../client/archive.mjs'
import { swapRun, hasBackup, activeSlot } from '../client/progress.mjs'
import { creature } from './builders.mjs'
import { teachExample } from '../sim/examples.mjs'
const saved = () => {
  const db = new Map()
  const storage = {
    getItem: k => db.get(k) ?? null,
    setItem: (k, v) => db.set(k, v),
    removeItem: k => db.delete(k),
  }
  const book = archive(storage)
  book.identity.design = creature()
  book.identity.name = 'Ziggy'
  Object.assign(book.identity, teachExample({ ...book.identity, who: book.identity }, 0, 'curious'))
  book.progress = 4
  book.charged = true
  book.identity.inStep = true
  book.bodies.push({ id: 'a', name: 'Scout', design: creature() })
  assert.ok(storeArchive(storage, book))
  return { storage, book, db }
}
test('Start over resets the whole course without touching another game or letting old tabs restore the run', () => {
  const { storage, book, db } = saved()
  db.set('other.game', 'untouched')
  const old = archive(storage)
  assert.equal(swapRun(storage, book), '')
  assert.ok(hasBackup(storage))
  const fresh = archive(storage)
  assert.notEqual(fresh.slot, book.slot)
  assert.equal(fresh.identity.name, 'Pip')
  assert.equal(fresh.progress, 0)
  assert.equal(fresh.identity.design.cells.length, 1)
  assert.ok(!fresh.charged && !fresh.identity.inStep)
  assert.equal(fresh.identity.personality.count, 0)
  assert.deepEqual(fresh.identity.examples.rows, [])
  assert.deepEqual(fresh.bodies, [])
  assert.ok(storeArchive(storage, fresh))
  assert.ok(!storeArchive(storage, old))
  assert.ok(editBody(storage, old, old.bodies[0], null))
  assert.ok(swapRun(storage, old))
  assert.equal(archive(storage).progress, 0)
  // Even a version of the app without the new tab guard cannot change
  // the backup. Its legacy close handler only knows the old key.
  storage.setItem(old.slot, '{}')
  assert.equal(swapRun(storage, fresh, true), '')
  const restored = archive(storage)
  assert.equal(restored.progress, 4)
  assert.ok(restored.charged && restored.identity.inStep)
  assert.deepEqual(restored.identity.personality, book.identity.personality)
  assert.deepEqual(restored.identity.examples, book.identity.examples)
  assert.deepEqual(restored.bodies, book.bodies)
  assert.equal(restored.identity.name, 'Ziggy')
  assert.equal(db.get('other.game'), 'untouched')
  assert.equal(storeArchive(storage, fresh), false)
  assert.equal(swapRun(storage, restored, true), '')
  assert.equal(archive(storage).progress, 0)
})
test('Cannot lose data on a full disk, a failed backup switch, or by attempting to reset a shared game', () => {
  const { storage, book, db } = saved()
  const before = [...db]
  assert.ok(swapRun(storage, { ...book, joining: true }))
  assert.ok(swapRun(storage, book, true))
  const put = storage.setItem
  let writes = 0
  storage.setItem = (k, v) => {
    if (++writes === 2) throw Error('No space')
    put(k, v)
  }
  assert.ok(swapRun(storage, book))
  assert.equal(activeSlot(storage), book.slot)
  assert.equal(archive(storage).progress, 4)
  assert.deepEqual([...db], before)
})
