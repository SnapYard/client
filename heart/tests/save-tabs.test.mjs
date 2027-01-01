import test from 'node:test'
import assert from 'node:assert/strict'
import * as saves from '../client/archive.mjs'
import { swapRun } from '../client/progress.mjs'
import { keep } from '../client/library.mjs'
import { teachExample } from '../sim/examples.mjs'
import { creature } from './builders.mjs'
import { clearDraft, keepDraft, lend, settle } from '../client/loan.mjs'

function tabs() {
  const records = new Map()
  const db = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  }
  const a = saves.archive(db)
  assert.ok(saves.storeArchive(db, a))
  const b = saves.archive(db)
  return { db, a, b, text: () => db.getItem(a.slot) }
}
function teach(book, choice = 'curious') {
  Object.assign(book.identity, teachExample({ ...book.identity, who: book.identity }, 0, choice))
}
function clear(book) {
  book.draft = null
  book.identity.design = creature({ legs: 2 })
  book.identity.forms[0] = book.identity.design
  keep(book, 'Scout', book.identity.design)
  book.progress = 1
}

test('Opening or hiding a second tab leaves the first one able to train Pip and save a draft', () => {
  const { db, a, b, text } = tabs()
  const first = text()
  assert.ok(saves.storeArchive(db, b))
  assert.equal(text(), first, 'an unchanged duplicate must not write')
  a.draft = creature({ legs: 2 })
  teach(a)
  assert.ok(saves.storeArchive(db, a))
  const next = text()
  assert.ok(saves.storeArchive(db, b))
  assert.equal(text(), next, 'the older tab must not undo the new save on hide')
  const read = saves.archive(db)
  assert.deepEqual(read.draft, a.draft)
  assert.deepEqual(read.identity.personality, a.identity.personality)
  assert.deepEqual(read.identity.examples, a.identity.examples)
  assert.deepEqual(read.identity.story, a.identity.story)
})

test('An idle tab picks up a new jack draft and shelf, then finishes the gate with its own lesson', () => {
  const { db, a, b, text } = tabs()
  b.draft = creature({ legs: 1 })
  keep(b, 'Spare', b.draft)
  assert.ok(saves.storeArchive(db, b))
  assert.equal(saves.syncArchive(db, a, true), 'changed', 'never swap a draft under an open editor')
  assert.equal(a.draft, null)
  assert.equal(saves.syncArchive(db, a, false), 'current')
  assert.deepEqual(a.draft, b.draft)
  assert.equal(a.bodies[0].name, 'Spare')
  assert.equal(a.revision, b.revision)
  a.draft = creature({ legs: 2 })
  assert.ok(saves.storeArchive(db, a))
  teach(a)
  clear(a)
  assert.ok(saves.storeArchive(db, a))
  const end = text()
  assert.equal(saves.syncArchive(db, b, false), 'changed')
  assert.ok(saves.storeArchive(db, b))
  assert.equal(text(), end)
  const result = saves.archive(db)
  assert.equal(result.progress, 1)
  assert.equal(result.draft, null)
  assert.deepEqual(result.identity.personality, a.identity.personality)
  assert.deepEqual(result.identity.examples.rows, [{ level: 0, pick: 'curious' }])
  assert.deepEqual(
    result.bodies.map(b => b.name),
    ['Spare', 'Scout'],
  )
})

test('A conflicting save cannot report success or commit a gate separately from its lesson', () => {
  const { db, a, b, text } = tabs()
  teach(b, 'bold')
  assert.ok(saves.storeArchive(db, b))
  const latest = text()
  teach(a)
  clear(a)
  assert.equal(saves.storeArchive(db, a), false)
  assert.equal(text(), latest)
  assert.equal(saves.syncArchive(db, a), 'changed')
  assert.equal(saves.archive(db).identity.examples.rows[0].pick, 'bold')
})

test('Two edited drafts cannot silently replace one another, even with the same revision', () => {
  const { db, a, b, text } = tabs()
  a.draft = creature({ legs: 2 })
  b.draft = creature({ legs: 1 })
  assert.ok(saves.storeArchive(db, b))
  const saved = JSON.parse(text())
  db.setItem(a.slot, JSON.stringify({ ...saved, revision: a.revision }))
  assert.equal(saves.syncArchive(db, a, false), 'changed')
  assert.equal(saves.storeArchive(db, a), false)
  assert.deepEqual(saves.archive(db).draft, b.draft)
})

test('Reset, restore, disabled storage and guests never import another run into a live one', () => {
  const { db, a, b } = tabs()
  assert.equal(saves.syncArchive(null, b), 'unavailable')
  assert.equal(saves.syncArchive(db, saves.archive(null, true)), 'current')
  assert.equal(swapRun(db, a), '')
  assert.equal(saves.syncArchive(db, b), 'changed')
  assert.equal(saves.storeArchive(db, b), false)
  const fresh = saves.archive(db)
  assert.equal(swapRun(db, fresh, true), '')
  assert.equal(saves.syncArchive(db, fresh), 'changed')
  assert.equal(saves.syncArchive(db, b), 'changed')
})

test('An old map cannot start over after another tab teaches a lesson', () => {
  const { db, a, b, text } = tabs()
  teach(a)
  assert.ok(saves.storeArchive(db, a))
  const latest = text()
  assert.match(swapRun(db, b), /another tab/)
  assert.equal(text(), latest)
  assert.equal(saves.archive(db).slot, a.slot)
})

test('A racing write during serialization cannot replace a newer draft', () => {
  const { db, a, b, text } = tabs()
  a.draft = creature({ legs: 2 })
  b.draft = creature({ legs: 1 })
  const initial = text()
  assert.ok(saves.storeArchive(db, b))
  const latest = text()
  let read = 0
  const delayed = {
    ...db,
    getItem: k => (k === a.slot && read++ === 0 ? initial : db.getItem(k)),
  }
  assert.equal(saves.storeArchive(delayed, a), false)
  assert.equal(text(), latest)
})

test('Failed writes stay dirty and can be retried without losing any part of a clear', () => {
  const { db, a, text } = tabs()
  const first = text()
  teach(a)
  clear(a)
  const full = {
    ...db,
    setItem() {
      throw new Error('Quota exceeded')
    },
  }
  assert.equal(saves.storeArchive(full, a), false)
  assert.equal(text(), first)
  assert.equal(saves.syncArchive(db, a), 'current')
  assert.ok(saves.storeArchive(db, a))
  const read = saves.archive(db)
  assert.equal(read.progress, 1)
  assert.deepEqual(read.identity.personality, a.identity.personality)
  assert.deepEqual(read.bodies, a.bodies)
})

test('The owner’s draft is saved beside a friend’s work until the owner builds on', () => {
  const { db, a } = tabs(),
    own = creature({ legs: 2 }),
    theirs = creature({ legs: 1 })
  const saved = () => {
    assert.ok(saves.storeArchive(db, a))
    const { draft, ownDraft } = saves.archive(db)
    return [draft, ownDraft]
  }
  keepDraft(a, own, true)
  lend(a)
  assert.deepEqual(saved(), [own, null])
  settle(a, own, theirs)
  assert.deepEqual(saved(), [theirs, own])
  keepDraft(a, theirs, false)
  assert.deepEqual(saved(), [theirs, own], 'only looking at it changes nothing')
  keepDraft(a, creature({ legs: 4 }), true)
  assert.deepEqual(saved(), [creature({ legs: 4 }), null])
  settle(a, own, own)
  assert.deepEqual(saved(), [own, null])
  settle(a, own, theirs)
  clearDraft(a)
  assert.deepEqual(saved(), [null, null])
})
