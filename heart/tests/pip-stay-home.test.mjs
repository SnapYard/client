// Pip lives at home: naps and walks by the clock, whether or not anybody is there.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meadow, gap } from './meadow.mjs'
import { creature } from './builders.mjs'
import { xyz } from '../sim/parts.mjs'
import { range, routine } from '../sim/homebody.mjs'
import { demoPassport, diary } from '../client/yard-book.mjs'

const hauler = creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
  flyer = creature({ scale: 1, legs: 4, wing: 5.6 })
/** The bed of the den below, and how far from it the yard goes. */
const bed = xyz(0, 0, -3),
  YARD = 14
function den({ box, world }, high = 1.68) {
  const parts = [box(-1.45, -3, 0.22, 3.2, high), box(1.45, -3, 0.22, 3.2, high), box(0, -4.54, 3, 0.19, high)]
  const roof = box(0, -3, 3.1, 3.25, 0.21, high)
  parts.push(roof)
  return { roof, clear: () => parts.forEach(c => c.isValid() && world.removeCollider(c, true)) }
}
function home(t, body = hauler, high) {
  const stage = meadow(body)
  t.after(() => stage.world.free())
  const house = den(stage, high)
  stage.start(1, -1)
  stage.run(0.5)
  const { life } = stage.pet
  const settle = clock => {
    life.shelter.site = bed
    life.homebody.settle(bed, clock)
  }
  const inside = () => gap(stage.position(), bed) < 1.5
  return { ...stage, ...house, life, body: life.homebody, settle, inside }
}

for (const [name, body] of Object.entries({ hauler, flyer }))
  test(`With the owner 40 m away, a ${name} naps and walks in turn and never leaves the yard`, t => {
    const { run, you, pet, life, settle, position, inside } = home(t, body)
    settle()
    assert.ok(run(20, () => life.napping))
    you.x = 40
    const turns = []
    let furthest = 0,
      walked = 0,
      last = null
    run(420, (p, s) => {
      assert.ok(!pet.stowed && !pet.saddle.active, 'in the world all the time')
      furthest = Math.max(furthest, gap(p, bed))
      if (!inside()) walked = Math.max(walked, gap(p, bed))
      const now = life.napping ? 'nap' : 'up'
      if (turns.at(-1)?.[0] !== now) turns.push([now, s])
      if (last) assert.ok(gap(p, last) < 0.2, 'walks, and is never put anywhere')
      last = { ...p }
    })
    assert.ok(turns.length >= 6, 'several whole cycles: ' + JSON.stringify(turns))
    assert.ok(furthest < YARD && walked > 3.5, `${walked} to ${furthest} m from the bed`)
    const naps = turns.flatMap(([kind, at], i) => (kind === 'nap' && turns[i + 1] ? [turns[i + 1][1] - at] : []))
    assert.ok(naps.every(s => s > 15 && s < 75) && new Set(naps.map(Math.round)).size > 1, 'no two alike: ' + naps)
    assert.ok(gap(position(), you) > 20)
  })

test('The times of a day at home are short, varied and the same for whoever asks', () => {
  const spells = []
  let was = routine(37, 0)
  assert.ok(was.nap, 'it begins with a nap')
  for (let t = 0.5, from = 0; t < 3000; t += 0.5) {
    const now = routine(37, t)
    assert.deepEqual(now, routine(37, t))
    if (now.nap !== was.nap) {
      spells.push(t - from)
      from = t
    }
    was = now
  }
  assert.ok(Math.min(...spells) >= 20 && Math.max(...spells) <= 105, spells.join(' '))
  assert.ok(new Set(spells).size > 15)
})

test('Beyond its range the body rests and the clock goes on, and the owner finds Pip where the clock says', t => {
  const { run, you, pet, life, body, settle, position, inside } = home(t)
  settle()
  run(25)
  const seen = new Set()
  for (let visit = 0; visit < 7; visit++) {
    you.x = 100
    run(3)
    assert.ok(pet.stowed && body.active, 'at home, and not simulated')
    const away = body.clock
    run(41 + visit * 7)
    assert.ok(pet.stowed && body.clock > away + 40)
    const { nap } = routine(37, body.clock)
    assert.equal(body.state, nap ? 'napping' : 'yard')
    you.x = range.back - 2
    run(0.3)
    assert.ok(!pet.stowed)
    const now = routine(37, body.clock).nap
    assert.equal(life.napping, now)
    assert.equal(inside(), now)
    assert.ok(gap(position(), bed) < YARD && gap(position(), you) > 25, 'at the home, not at the feet of the owner')
    seen.add(now)
    run(4)
    assert.ok(!pet.stowed && pet.self.onFloor)
  }
  assert.equal(seen.size, 2, 'found asleep and found outside')
})

test('Follow me ends it, from near and from far', t => {
  for (const far of [0, 120]) {
    const stage = home(t),
      { run, you, pet, body, settle, position } = stage
    stage.box(120, 0, 50, 50, 1, -1)
    let told = 0
    pet.onLeave = () => told++
    settle()
    run(12)
    you.x = far
    run(3)
    assert.equal(pet.stowed, !!far)
    pet.whistle()
    assert.ok(!body.active && told === 1)
    assert.ok(
      run(15, p => !pet.stowed && gap(p, you) < 3),
      far + ' m away',
    )
    you.x += 9
    assert.ok(
      run(15, () => gap(position(), you) < 4),
      'and follows again',
    )
  }
})

test('When the home is taken apart Pip says so, waits beside it awake, and goes back in when it is whole', t => {
  const { run, you, life, body, settle, roof, box, world, inside, position } = home(t)
  settle()
  assert.ok(run(20, () => life.napping))
  you.x = 30
  world.removeCollider(roof, true)
  run(3)
  const why = 'Pip needs a roof, three walls and a doorway.'
  assert.equal(body.issue, why)
  assert.equal(life.message, why)
  assert.equal(body.state, 'lost')
  run(150, () => assert.ok(!life.napping && gap(position(), bed) < YARD))
  assert.equal(body.issue, why)
  const low = box(0, -3, 3.1, 3.25, 0.21, 1.1)
  you.x = 90
  run(3)
  you.x = 30
  run(3)
  assert.equal(body.issue, 'Pip needs a larger home.')
  assert.ok(!inside(), 'there is no room in it')
  world.removeCollider(low, true)
  box(0, -3, 3.1, 3.25, 0.21, 1.68)
  run(4)
  assert.equal(body.issue, '')
  assert.ok(run(150, () => life.napping))
})

test('A game and a cuddle with the owner are as ever, and then it is home again', t => {
  const { run, you, life, body, settle, f = life.fetch } = home(t)
  settle(70)
  run(2)
  assert.equal(life.throw(you, Math.PI / 2, 0), '')
  assert.ok(run(30, () => f.returns === 1))
  life.pet()
  assert.ok(run(8, () => life.touch > 0))
  assert.ok(body.active)
  assert.ok(run(150, () => life.napping))
  life.throw(you, Math.PI / 2, 0)
  you.x = 30
  run(1)
  assert.ok(!f.active, 'the owner left in the middle of a game')
})

test('The diary keeps it with the home, and older diaries read as ever', () => {
  const items = new Map(),
    db = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) },
    book = demoPassport(),
    now = Date.now(),
    open = (at = now) => diary(book, db, 'first', at)
  assert.equal(open().stay, 0)
  const log = open()
  log.mark(bed)
  assert.equal(log.settle(now - 5000), '')
  assert.equal(open().stay, now - 5000)
  assert.deepEqual(open().bed, bed)
  assert.equal(diary(book, db, 'other', now).stay, 0, 'another world has its own')
  assert.equal(open(now - 9000).stay, 0, 'a clock that was put back is not trusted')
  log.settle(0)
  assert.equal(open().stay, 0)
  const [key] = items.keys()
  for (const stay of ['soon', -4, null]) {
    items.set(key, JSON.stringify({ v: 1, bed, stay, pats: 3 }))
    assert.deepEqual([open().stay, open().pats], [0, 3])
  }
})
