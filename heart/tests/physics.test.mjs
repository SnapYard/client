import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trial } from './gait.mjs'
import { driveLab } from './course.mjs'
import { layoutError, preset, blank, edit, designs, anatomy, voice } from '../sim/parts.mjs'
import { restore, keep, save, Jack, signature } from '../client/library.mjs'

test('The jack rejects duplicate Hearts, disconnected parts and impossible mounts', () => {
  for (const id in designs) assert.equal(layoutError(preset(id)), '')
  assert.equal(preset('mouse').cells.length, 10)
  assert.match(edit(blank(), { at: [1, 0, 0], kind: 'heart' }), /Heart/)
  assert.match(edit(blank(), { at: [1, 0, 1], kind: 'brick' }), /connected/)
  assert.match(edit(blank(), { at: [1, 0, 0], kind: 'leg', n: 1 }), /under/)
  assert.match(edit(blank(), { at: [0, 1, 0], kind: 'wing', n: 2 }), /side/)
  assert.match(edit(blank(), { at: [0, 0, 0], kind: 'erase' }), /stays/)
  const d = edit(blank(), { at: [0, -1, 0], kind: 'leg', n: 1.3 })
  assert.equal(layoutError(d), '')
  assert.equal(anatomy(d).legs.length, 1)
  assert.equal(anatomy(blank()).maxWalk, 0)
  const j = new Jack(d)
  assert.equal(j.adjust({ index: 1 }, 2.5), '')
  assert.notEqual(signature(j.design), signature(d))
  j.undo()
  assert.equal(signature(j.design), signature(d))
})
test('Two bodies keep their own shapes and one Heart across a reload', () => {
  const chart = new Map()
  const store = { setItem: (k, v) => chart.set(k, v), getItem: k => chart.get(k) }
  const book = restore(store)
  const who = book.identity
  who.name = 'Noodle'
  who.seed = 523412
  const mouse = preset('mouse'),
    dino = preset('dino')
  keep(book, 'Tiny', mouse)
  keep(book, 'Tall', dino)
  book.identity.design = dino
  assert.equal(save(store, book, 9912), true)
  book.identity.design.cells.pop()
  const re = restore(store)
  assert.equal(re.bodies.length, 2)
  assert.equal(re.identity.lastSeenAt, 9912)
  assert.equal(re.identity.name, 'Noodle')
  assert.equal(re.identity.seed, 523412)
  assert.equal(re.identity.design.cells.length, 21)
  const v1 = voice(who.seed, anatomy(re.bodies[0].design).mass),
    v2 = voice(re.identity.seed, anatomy(re.identity.design).mass)
  assert.ok(v1.key > v2.key)
  assert.deepEqual(v1.notes, v2.notes)
  assert.deepEqual(v1.times, v2.times)
})
test('An asymmetric tripod limps, makes progress and stays upright', () => {
  const t = trial('tripod'),
    d = trial('dino'),
    m = trial('mouse')
  assert.ok(t.speed > 1 && t.speed < d.speed && m.speed > 0.56)
  assert.ok(t.roll > d.roll * 3 && t.roll < 29)
  assert.ok(t.contact > 0.96 && d.contact > 0.96)
  assert.ok(Math.abs(t.x) < 0.08)
  assert.ok(Math.abs(m.kg - anatomy(preset('mouse')).mass) < 0.001)
})
test('The same head with a tail is heavier, faster, and pitches down less', () => {
  const h = trial('heavy'),
    t = trial('tail')
  assert.ok(t.kg > h.kg && t.speed > h.speed * 1.5)
  assert.ok(Math.abs(t.pitch) < Math.abs(h.pitch) * 0.5)
})
test('Small wings glide but full wings can sustain flight under the same input', () => {
  const s = trial('glider', 10, true),
    d = trial('dragon', 10, true)
  assert.ok(s.speed > 3.6 && s.avgVy < -0.14 && s.avgVy > -2.3)
  assert.ok(d.speed > 4.2 && d.avgVy > 1.2)
})
test('No teleport. Walk, bite, carry and return through all three live gears', () => {
  const out = driveLab('tunnel')
  assert.ok(out.pass)
  assert.ok(out.maxY < out.maxP * 0.5)
})
test('All narrow gaps clear with the same controls used on the phone', () => {
  assert.ok(driveLab('air').pass)
})
