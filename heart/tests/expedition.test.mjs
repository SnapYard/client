import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { R, creature, run, helpFork, choosePath } from './builders.mjs'
import { FixedHeart as Expedition } from './fixed-heart.mjs'
import { UNIT, xyz, edit, anatomy, point, copy } from '../sim/parts.mjs'
import { limits, starter, doors, hasSight, leverage, flight, kit } from '../sim/trials.mjs'
import { dt } from '../sim/course.mjs'
import { archive, storeArchive, remember } from '../client/archive.mjs'
import { keep, signature } from '../client/library.mjs'
import { expression } from '../client/expression.mjs'
import { counts, packTitan, riseSeconds } from '../sim/titan.mjs'
import { blend } from '../sim/view.mjs'
import { socket } from '../sim/creature.mjs'
import { rotation } from '../sim/math.mjs'

const place = (progress, d, fn, opts = {}) => {
  const notes = []
  const w = new Expedition(R, e => notes.push(e), { progress, ...opts })
  try {
    w.register(0, { name: 'Bean', seed: 2742, design: d })
    return fn(w, w.members.get(0), notes)
  } finally {
    w.close()
  }
}
function step(w, n, until = () => false, trainer = null) {
  for (let j = 0; j < n / dt; j++) {
    w.step()
    if (trainer !== null) {
      const m = w.members.get(trainer)
      helpFork(w, m)
      choosePath(w)
    }
    if (until()) return true
  }
  return false
}
const act = (mode = 'task', p) => ({ type: 'intent', mode, p })
const stageSet = {
  0: creature({ legs: 2 }),
  1: creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
  3: creature({ scale: 2, legs: 4, wing: 5.8, seat: 2 }),
}
test('Blank Heart only, caps and joint types are enforced by the simulation', () => {
  place(0, null, (w, m) => {
    assert.deepEqual(m.pet.design, starter())
    assert.deepEqual(
      Array.from({ length: 5 }, (_, i) => kit(i).budget),
      [12, 40, 60, 112, 128],
    )
    assert.ok(w.action(0, { type: 'visit', stage: 3 }))
    assert.ok(w.action(0, { type: 'room', room: 'titan' }))
    assert.ok(w.action(0, { type: 'pilot', value: true }))
    assert.ok(w.action(0, { type: 'jaw' }))
    assert.ok(w.action(0, { type: 'fit', design: stageSet[0] }))
    assert.equal(w.action(0, { type: 'jack' }), '')
    const stock = starter(),
      tooMany = creature({ legs: 2, tail: 6 })
    for (let i = 1; i < 11; i++) stock.cells.push(point(0, 0, i))
    const longLeg = creature({ n: 1.55 })
    const large = { ...creature(), unit: UNIT[1] }
    const bad = creature()
    bad.cells[1].r = 4
    for (const d of [
      stock,
      tooMany,
      bad,
      stageSet[1],
      stageSet[3],
      longLeg,
      large,
      creature({ weight: 1 }),
      creature({ wing: 2 }),
    ]) {
      assert.ok(w.action(0, { type: 'fit', design: d }))
      assert.deepEqual(m.pet.design, starter())
    }
    assert.equal(w.action(0, { type: 'fit', design: stageSet[0] }), '')
    assert.equal(w.members.get(0).who.seed, 2742)
    assert.equal(w.members.get(0).who.name, 'Bean')
    assert.equal(w.action(0, act('stay')), '')
    const v = w.members.get(0)
    w.input(0, { x: 1, z: 0.12, up: true })
    step(w, 1.5)
    assert.ok(v.walker.body.translation().x > 2)
    assert.ok(Math.abs(v.pet.rb.translation().x) < 0.16)
    assert.ok(Math.abs(v.pet.rb.translation().z - 7.72) < 0.16)
    assert.equal(w.action(0, act('point', xyz(-1, 0, 6))), '')
    step(w, 4)
    assert.equal(v.brain.mode, 'stay')
    assert.equal(w.action(0, act('follow')), '')
    assert.equal(w.action(0, act('roam')), '')
    assert.ok(w.action(0, act('point', xyz(NaN, 0, 1))))
  })
})
test('Eye, jaw, size and balance matter to autonomous outcomes', () => {
  for (const [k, opts, issue] of [
    [0, { legs: 0 }, /leg/],
    [0, { eye: false }, /eye/],
    [0, { jaw: false }, /jaw/],
    [1, { scale: 1 }, /nose-heavy/],
    [1, { scale: 1, weight: 1, n: 1.3 }, /steps|stairs/],
    [3, { scale: 2, wing: 1.9 }, /short/],
    [4, { scale: 2, wing: 5.8 }, /coil/],
  ]) {
    const r = run(k, creature(opts), { charged: k === 4 })
    assert.equal(r.ok, false)
    assert.match(r.reason, issue)
    if (opts.jaw === false) assert.ok(r.low < -3)
    if (k === 3) assert.ok(r.low < -72 && r.low > -92)
  }
  assert.ok(leverage(anatomy(creature({ scale: 1 }))) < -0.81)
  assert.ok(Math.abs(leverage(anatomy(stageSet[1]))) < 0.81)
  for (const opts of [
    { scale: 1, weight: 1 },
    { scale: 1, tail: 4, legs: 4 },
  ]) {
    assert.ok(run(1, creature(opts)).ok)
  }
})
test('Quarter turns change sockets, grips, views and lift, with no change in part cost', () => {
  const d = creature()
  const turn = (d, at) => edit(d, { kind: 'rotate', at })
  const j = turn(d, [0, 0, -1])
  assert.equal(copy(j).cells[2].r, 1)
  assert.equal(j.cells.length, d.cells.length)
  assert.notEqual(signature(j), signature(d))
  assert.equal(anatomy(j).mass, anatomy(d).mass)
  const tip = socket(xyz(0, 0, 0), rotation(), anatomy(j))
  assert.equal(tip.x, 0.85 * j.unit)
  assert.equal(tip.z, -j.unit)
  assert.ok(run(0, j).ok)
  assert.match(run(0, turn(j, [0, 0, -1])).reason, /blocked/)
  const e = turn(d, [0, 1, 0])
  assert.equal(socket(xyz(0, 0, 0), rotation(), anatomy(e), false).x, 0.57 * e.unit)
  e.cells.push(point(1, 1, 0))
  assert.equal(hasSight(e), false)
  assert.ok(hasSight(turn(e, [0, 1, 0])))
  assert.match(turn(d, [0, 0, 0]), /Heart/)
  const f = stageSet[3],
    wing = turn(f, [2, 0, 0])
  assert.equal(flight(anatomy(wing)), 0)
  assert.ok(flight(anatomy(f)) > 1.1)
  assert.ok(limits(turn(wing, [2, 0, 0]), 3))
})
test('A guest can fetch, only one jaw owns the pickup and a disconnected winner cannot strand it', () => {
  place(0, stageSet[0], w => {
    w.register(1, { design: stageSet[0] })
    assert.ok(w.action(1, { type: 'next' }))
    assert.equal(w.action(1, act()), '')
    assert.match(w.action(0, act()), /Another/)
    assert.ok(step(w, 26, () => w.key.holder === 1, 1))
    w.remove(1)
    assert.equal(w.key.holder, null)
    assert.equal(w.action(0, act()), '')
    assert.ok(step(w, 42, () => w.cleared, 0))
    assert.equal(w.deliveredBy, 0)
    assert.equal(w.progress, 1)
    assert.ok(w.action(0, { type: 'visit', stage: 2 }))
    w.register(1, {})
    w.action(1, { type: 'jack' })
    assert.match(w.action(0, { type: 'next' }), /jack/)
    w.action(1, { type: 'cancel' })
    assert.equal(w.action(0, { type: 'next' }), '')
    assert.equal(w.stage, 1)
    assert.equal(w.action(0, { type: 'visit', stage: 0 }), '')
    assert.equal(w.progress, 1)
  })
})
test('All three outdoor gates can also be entered on foot, with the same world and no lift key', () => {
  for (const gate of doors) {
    place(gate.open - 1, stageSet[0], (w, m) => {
      const handle = w.world
      const p = m.walker.body.translation()
      p.x = gate.open === 1 ? 4 : 2
      m.walker.body.setTranslation(p, true)
      w.cleared = true
      w.progress = gate.open
      w.input(0, { z: -1 })
      assert.ok(step(w, 18, () => w.walkIn))
      assert.equal(w.stage, gate.open)
      assert.equal(w.world, handle)
      assert.ok(Math.abs(m.walker.body.translation().y - gate.y - 0.87) < 0.025)
      assert.ok(m.walker.body.translation().z < gate.z)
    })
  }
})
test('Glide and flight are physical, a passenger needs a saddle and adds mass', () => {
  assert.ok(run(2, creature({ scale: 1, wing: 1.9 })).ok)
  assert.ok(run(3, creature({ scale: 1, wing: 5.8 })).ok)
  place(3, stageSet[3], (w, m) => {
    w.register(1, {})
    const mass = m.pet.a.mass
    assert.equal(w.action(1, { type: 'ride', id: 0 }), '')
    assert.equal(w.action(0, { type: 'ride', id: 0 }), '')
    assert.equal(m.pet.a.mass, mass + 48)
    assert.equal(w.action(0, act()), '')
    assert.ok(step(w, 35, () => w.cleared, 0))
    assert.equal(w.progress, 4)
    assert.ok(w.sample().players.every(p => p.walker.ride))
    assert.equal(w.action(0, { type: 'ride' }), '')
    assert.equal(m.pet.a.mass, mass + 24)
    w.remove(1)
    assert.equal(m.pet.a.mass, mass)
  })
})
test('The host advances the vault once after landing, two fork choices and the autonomous approach.', () => {
  place(4, stageSet[0], (w, m, events) => {
    assert.equal(w.action(0, act()), '')
    assert.ok(step(w, 38, () => w.charged, 0))
    assert.ok(!w.waking)
    assert.equal(w.action(0, { type: 'jack' }), '')
    const d = creature({ scale: 2, coil: true, legs: 4, wing: 6, tail: 3 })
    assert.equal(w.action(0, { type: 'fit', design: d }), '')
    assert.equal(w.members.get(0).who.name, 'Bean')
    assert.equal(w.members.get(0).who.seed, 2742)
    assert.equal(w.action(0, act()), '')
    assert.ok(step(w, 26, () => w.locks?.phase === 'ready'))
    assert.equal(w.chirp, 0)
    assert.ok(step(w, 60, () => w.chirp > 0, 0))
    assert.equal(w.opened[3], 1)
    const a = w.members.get(0).pet
    assert.ok(a.onFloor && a.rb.translation().z < -207.3)
    assert.equal(events.filter(e => e.type === 'rise').length, 1)
    assert.ok(step(w, 5, () => w.stage === 5))
    assert.equal(w.progress, 5)
  })
})
test('The living deck replays only shapes earned on the gates. New arrivals have priority.', () => {
  place(
    5,
    stageSet[3],
    w => {
      const signatures = w
        .describe()
        .people.filter(p => p.echo)
        .map(p => signature(p.design))
      assert.deepEqual(signatures, Object.values(stageSet).map(signature))
      const first = w.sample()
      step(w, 21)
      const s = w.sample()
      assert.ok(w.sanctuary.tosses > 0 && w.sanctuary.tosses < 5)
      assert.ok(s.players.find(p => p.id === 6).pet.p.y > 4)
      assert.ok(
        Math.hypot(s.players[2].pet.p.x - first.players[2].pet.p.x, s.players[2].pet.p.z - first.players[2].pet.p.z) >
          1,
      )
      w.step()
      assert.ok(blend(s, w.sample(), 0.4).players.every(a => Number.isFinite(a.pet.p.y)))
      for (let i = 1; i < 4; i++) {
        w.register(i, { design: creature() })
        assert.equal(w.sample().players.length, 4)
      }
      assert.equal(w.sample().ball, undefined)
      w.remove(2)
      assert.ok(w.sample().ball)
    },
    { forms: stageSet },
  )
})
test('The outside shell stays dark until it stands, and scrubbing is reversible at every phone budget', () => {
  for (const n of counts) {
    const b = packTitan(n).flatMap(p => p.bricks)
    assert.equal(b.length, n)
    assert.ok(!b.some(tile => tile.part === 'heart'))
    const vents = b.filter(tile => tile.part === 'vent').map((b, i) => ({ b, i }))
    assert.equal(vents.length, 10)
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), vents.length)
    const colors = t => {
      expression(mesh, vents, t)
      return Array.from(mesh.instanceColor.array)
    }
    const before = colors(0)
    assert.deepEqual(colors(riseSeconds), before)
    assert.notDeepEqual(colors(riseSeconds + 0.37), before)
    assert.deepEqual(colors(0.23), before)
    mesh.dispose()
  }
})
test('Saved bodies, names and clears survive reload, replay, guest visits and stale writes', () => {
  let value = null
  const storage = { setItem: (_, v) => (value = v), getItem: key => (key === 'snapyard.lost-heart.1' ? value : null) }
  const app = {
    book: archive(storage),
    persist() {
      assert.ok(storeArchive(storage, this.book))
    },
  }
  const who = { id: 0, who: { name: 'Bean' }, design: stageSet[0] }
  const row = keep(app.book, 'My scout', stageSet[0])
  app.persist()
  const stale = archive(storage)
  app.book.bodies[0].name = 'Otter'
  app.persist()
  assert.equal(archive(storage).bodies[0].name, 'Otter')
  remember(app, { people: [who], deliveredBy: 0, progress: 1, stage: 0, cleared: true, epoch: 1 }, who)
  assert.ok(storeArchive(storage, stale))
  assert.ok(storeArchive(storage, stale))
  const b = archive(storage)
  assert.equal(b.bodies[0].id, row.id)
  assert.equal(b.progress, 1)
  assert.equal(b.identity.name, 'Bean')
  assert.equal(b.identity.seed, app.book.identity.seed)
  assert.equal(b.bodies[0].name, 'Otter')
  assert.equal(signature(b.identity.forms[0]), signature(stageSet[0]))
  const guest = { book: archive(null, true), persist() {} }
  remember(guest, { people: [who], deliveredBy: 0, progress: 5, stage: 0, cleared: true }, who)
  assert.equal(guest.book.progress, 0)
})
