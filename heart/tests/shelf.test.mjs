import test from 'node:test'
import assert from 'node:assert/strict'
import { archive, storeArchive, editBody, remember } from '../client/archive.mjs'
import { keep } from '../client/library.mjs'
import { creature } from './builders.mjs'

function shelf() {
  let data = null
  const storage = {
    getItem(key) {
      return key === 'snapyard.lost-heart.1' ? data : null
    },
    setItem(_, value) {
      data = value
    },
  }
  const book = archive(storage)
  book.identity.design = creature()
  keep(book, 'Scout', book.identity.design)
  keep(book, 'Helper', creature({ legs: 4 }))
  assert.equal(storeArchive(storage, book), true)
  return { storage, book }
}
test('Renaming and deleting from a second tab cannot revive a deleted row or overwrite a new name', () => {
  const { storage, book } = shelf()
  const stale = archive(storage)
  const old = archive(storage)
  assert.equal(editBody(storage, book, book.bodies[0], '  New Pip   '), '')
  assert.equal(editBody(storage, book, book.bodies[1], null), '')
  assert.match(editBody(storage, old, old.bodies[0], null), /changed/)
  for (let i = 0; i < 3; i++) storeArchive(storage, stale)
  const expected = archive(storage)
  assert.deepEqual(
    expected.bodies.map(b => b.name),
    ['New Pip'],
  )
  keep(stale, 'Changed robot', creature({ legs: 1 }))
  storeArchive(storage, stale)
  storeArchive(storage, stale)
  assert.deepEqual(
    archive(storage).bodies.map(b => b.name),
    ['New Pip', 'Changed robot'],
  )
  assert.deepEqual(archive(storage).identity.design, book.identity.design)
  assert.deepEqual(archive(storage).identity.personality, book.identity.personality)
})
test('A failed shelf write and empty rename leave both the live and stored lists alone', () => {
  const { storage, book } = shelf()
  const before = structuredClone(book.bodies)
  assert.match(editBody(storage, book, book.bodies[0], '  <>  '), /name/)
  storage.setItem = () => {
    throw Error('Disk full')
  }
  assert.match(editBody(storage, book, book.bodies[0], null), /unchanged/)
  assert.deepEqual(book.bodies, before)
  assert.deepEqual(archive(storage).bodies, before)
})

test('Only the owner keeps a completed task and a new active experiment never replaces its result', () => {
  const { storage, book } = shelf()
  const app = { book, persist: () => assert.ok(storeArchive(storage, book)) }
  const hauler = creature({ scale: 1, legs: 4, tail: 1, weight: 1 })
  const draft = creature({ scale: 1, legs: 2, tail: 1 })
  const me = { id: 0, who: book.identity, design: draft }
  const info = { stage: 1, progress: 1, epoch: 2, people: [me] }
  remember(app, info, me)
  assert.equal(book.bodies.length, 2)
  const win = { id: 0, task: 1, design: hauler }
  remember(app, info, { ...me, id: 1 }, win)
  remember(app, info, me, { ...win, id: 1 })
  assert.equal(book.bodies.length, 2)
  book.joining = true
  remember(app, info, me, win)
  book.joining = false
  assert.equal(book.bodies.length, 2)
  remember(app, info, me, win)
  remember(app, info, me, win)
  remember(app, info, me, { ...win })
  const saved = archive(storage)
  assert.deepEqual(
    saved.bodies.map(b => b.name),
    ['Scout', 'Helper', 'Balanced Hauler'],
  )
  assert.deepEqual(saved.bodies.at(-1).design, hauler)
  assert.deepEqual(saved.identity.design, draft)
  assert.equal(editBody(storage, book, book.bodies.at(-1), null), '')
  remember(app, info, me, { ...win })
  assert.deepEqual(
    archive(storage).bodies.map(b => b.name),
    ['Scout', 'Helper'],
  )
})
test('Spark and Coil earn separate entries, preserving a manual name when a shape wins again', () => {
  const { storage, book } = shelf()
  const app = { book, persist: () => assert.ok(storeArchive(storage, book)) }
  const wing = creature({ scale: 2, legs: 4, wing: 5.8, coil: true })
  const scout = book.bodies[0].design
  const me = { id: 0, who: book.identity, design: wing }
  const info = { stage: 4, progress: 4, epoch: 2, people: [me], charged: true }
  remember(app, info, me, { id: 0, task: 'spark', design: scout })
  remember(app, info, me, { id: 0, task: 'spark', design: creature({ legs: 2, tail: 1 }) })
  remember(app, info, me, { id: 0, task: 'coil', design: wing })
  const saved = archive(storage)
  assert.deepEqual(
    saved.bodies.map(b => b.name),
    ['Scout', 'Helper', 'Vault Spark', 'Vault Coil'],
  )
  assert.deepEqual(saved.bodies.at(-1).design, wing)
})
