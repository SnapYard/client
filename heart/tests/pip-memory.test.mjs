import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meadow } from './meadow.mjs'
import { demoPassport, diary } from '../client/yard-book.mjs'
import { packPet, unpackPet, between } from '../sim/visitor.mjs'
import { passengerMass } from '../sim/trials.mjs'
import { signature, xyz } from '../sim/parts.mjs'

const [pup, scout, dragon] = demoPassport().forms.map(r => r.design)
function memory() {
  const items = new Map()
  return { items, getItem: k => items.get(k), setItem: (k, v) => items.set(k, v) }
}
test('Pip remembers returns, pats and a den across local midnight, in this world only', t => {
  const book = demoPassport(),
    db = memory(),
    save = JSON.stringify(book)
  const when = new Date(2031, 3, 6, 23, 59).getTime(),
    tomorrow = when + 120000
  const first = diary(book, db, 'meadow', when)
  assert.ok(!first.again)
  first.mark(xyz(1, 2, 3))
  first.add('catches')
  first.add('pats', 3)
  const second = diary(book, db, 'meadow', when + 5000)
  second.add('pats')
  first.add('pats')
  assert.ok(!second.again)
  const other = diary(book, db, 'other', tomorrow)
  assert.ok(!other.again && !other.bed && !other.catches && !other.pats)
  const reunion = diary(book, db, 'meadow', tomorrow)
  assert.deepEqual([reunion.again, reunion.bed, reunion.pats, reunion.catches], [true, xyz(1, 2, 3), 5, 1])
  first.visit(when + 1)
  assert.ok(!diary(book, db, 'meadow', tomorrow + 1).again)
  assert.equal(JSON.stringify(book), save)
  const { pet, run, world, sounds } = meadow(pup)
  t.after(() => world.free())
  pet.homecoming = reunion.again
  run(1)
  assert.ok(sounds.some(([, , kind]) => kind === 'welcome'))
  assert.equal(pet.life.activity, 'reunion')
  run(6)
  assert.notEqual(pet.life.activity, 'reunion')
  assert.equal(sounds.filter(([, , kind]) => kind === 'welcome').length, 1)
})
test('Storage failure loses no blueprints and never stops play', () => {
  const bad = () => {
    throw Error('unavailable')
  }
  const b = demoPassport(),
    save = JSON.stringify(b)
  const d = diary(b, { getItem: bad, setItem: bad }, 'home')
  d.add('pats')
  d.visit()
  d.mark(xyz(0, 0, 2))
  assert.equal(d.pats, 1)
  assert.equal(JSON.stringify(b), save)
})
for (const body of [pup, scout, dragon])
  test('One readable guest pose without a copy of the brain · ' + body.unit, t => {
    const { pet, start, run, world, you } = meadow(body)
    t.after(() => world.free())
    assert.deepEqual(packPet(pet, 1, true), [0])
    start(0, -2, Math.PI)
    run(0.6)
    pet.life.pet()
    assert.ok(run(3.8, () => pet.life.touch > 0.31))
    const packet = packPet(pet, 1, true),
      a = unpackPet(packet)
    assert.equal(signature(a.info.design), signature(body))
    assert.equal(a.pet.mood, 'affection')
    assert.deepEqual(Object.keys(a.info.who), ['seed'])
    assert.equal(pet.life.throw(you, 0, 0.1), '')
    run(0.2)
    const compact = packPet(pet, 1, false),
      b = unpackPet(compact)
    assert.ok(!b.info && b.pet.wheel && compact.length < packet.length)
    assert.equal(unpackPet([0]), undefined)
    for (const bad of [
      packet.slice(0, -1),
      [...compact, 99],
      packet.with(1, 64),
      packet.with(2, 25),
      compact.with(7, Infinity),
      compact.with(9, NaN),
      compact.with(13, 2000),
    ])
      assert.equal(unpackPet(bad), undefined)
    const c = unpackPet(compact)
    a.pet.gait = 0.95
    c.pet.gait = 0.05
    const frame = between(a, c, 0.5)
    assert.ok(frame.pet.gait < 0.01 || frame.pet.gait > 0.99)
    assert.ok(Math.abs(frame.pet.p.z - (a.pet.p.z + c.pet.p.z) * 0.5) < 0.001)
    c.rev = 2
    assert.equal(between(a, c, 0.96), a)
    pet.stow()
    assert.deepEqual(packPet(pet, 1, true), [0])
  })
test('Riding weighs down the seat, can land, and cannot dismount in midair', t => {
  const { pet, start, you, world, run } = meadow(dragon)
  t.after(() => world.free())
  start(0, -2, Math.PI)
  run(0.7)
  const before = pet.self.rb.mass(),
    s = pet.saddle
  assert.equal(s.board(you), '')
  assert.ok(Math.abs(pet.self.rb.mass() - before - passengerMass) < 0.002)
  function go(seconds, keys) {
    let pose
    for (let i = 0; i < seconds * 120; i++) {
      pose = pet.step(you, 0, false, [], keys)
      world.step()
    }
    return pose
  }
  assert.ok(go(1.55, { up: true }).p.y > 3)
  assert.ok(s.leave().issue && s.active && s.landing)
  assert.ok(unpackPet(packPet(pet, 1, true)).rider)
  go(4, { down: true })
  assert.ok(s.leave().at)
  assert.ok(!s.active && !s.mass && Math.abs(pet.self.rb.mass() - before) < 0.002)
})
test('A rider out at sea can recover to the last dry spot together', t => {
  const { pet, start, you, world, run } = meadow(dragon)
  t.after(() => world.free())
  start(0, -2, Math.PI)
  run(0.7)
  assert.equal(pet.saddle.board(you), '')
  pet.self.rb.setTranslation(xyz(0, -14, 0), true)
  let pose
  for (let i = 0; i < 33; i++) {
    pose = pet.step(you, 0, false, [], {})
    world.step()
  }
  assert.ok(pose.rescue)
  assert.deepEqual(pet.saddle.leave(true).at, you)
  assert.ok(pet.stowed)
  run(1)
  assert.ok(!pet.stowed && !pet.saddle.active)
})
