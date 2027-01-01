import test from 'node:test'
import assert from 'node:assert/strict'
import { creature, run, R } from './builders.mjs'
import { more, card, flyer } from './shapes.mjs'
import { anatomy, edit, forward, point, twist, xyz } from '../sim/parts.mjs'
import { hasSight, feedback, hasBite, limits, stoneRadius, lowerBeak, highBeak, beakWarning } from '../sim/trials.mjs'
import { support } from '../sim/support.mjs'
import { biteReach, jawIssue, keyRadius, sees, sightIssue } from '../sim/fit.mjs'
import { perceive } from '../sim/habits.mjs'
import { notice } from '../sim/brain.mjs'
import { socket } from '../sim/creature.mjs'
import { angles, rotation } from '../sim/math.mjs'
import { FixedHeart as Expedition } from './fixed-heart.mjs'
import { laneProblem } from '../sim/echo.mjs'
import { Eye } from '../sim/view.mjs'

const eye = (d, r) => card(d, 'eye', [0, 1, 0, r])
const rotate = (d, at) => edit(d, { kind: 'rotate', at })
test('All sixteen pairs of Eyes. A blocked lens never hides a usable one, order does not matter', () => {
  const d = creature()
  for (let left = 0; left < 4; left++)
    for (let right = 0; right < 4; right++) {
      const build = card(d, 'eye', [-1, 1, 0, left], [1, 1, 0, right])
      const front = left === 0 || right === 0,
        side = left === 3 || right === 1,
        back = left === 2 || right === 2
      assert.equal(limits(build, 0), '')
      assert.equal(hasSight(build), front || side || back)
      const a = anatomy(build)
      assert.equal(!sightIssue(a), front || side)
      if (front) assert.equal(a.eye.r || 0, 0)
      if (a.eyes.length) assert.deepEqual(a.eye, anatomy({ ...build, cells: build.cells.toReversed() }).eye)
    }
  const body = card(d, 'eye', [0, 1, 0, 2], [1, 1, 0, 0])
  assert.equal(anatomy(body).eye.x, 1)
  assert.ok(run(0, body).ok)
})
test('Real lens bearings steer the sight cone in free roam and the camera, including rear view', t => {
  const world = new Expedition(R, () => {})
  t.after(() => world.close())
  const prize = notice({ prize: true })
  for (let r = 0; r < 4; r++) {
    const design = eye(creature(), r)
    world.register(0, { seed: 418, design })
    const m = world.members.get(0),
      a = m.pet.a,
      p = m.pet.rb.translation(),
      q = rotation()
    const f = forward(a.eye)
    const view = new Eye('yard').sample({ p, q }, a, 0, 0, 0, 1 / 60)
    assert.ok(Math.abs(Math.cos(view.yaw - twist(a.eye)) - 1) < 1e-6)
    assert.equal(sees(m.pet, xyz(p.x + f.x * 8, p.y, p.z + f.z * 8)), true)
    assert.equal(sees(m.pet, xyz(p.x - f.x * 8, p.y, p.z - f.z * 8)), false)
    assert.equal(!!(perceive(world, m).mask & prize), r === 0)
    m.pet.rb.setRotation(rotation(-twist(a.eye)), true)
    assert.equal(!!(perceive(world, m).mask & prize), true)
    assert.equal(!!laneProblem(m), r === 2)
  }
})
test('Side lenses travel turned in opposite directions. A rear-only lens loses the forward path, Rotate restores it', () => {
  let d = creature()
  const times = []
  for (let r = 0; r < 4; r++) {
    let yaw
    const result = run(0, d, {
      observe: (_, m) => {
        const p = m.pet.rb.translation()
        if (yaw == null && p.z < 5.9) yaw = angles(m.pet.rb.rotation()).yaw
      },
    })
    if (r === 2) {
      assert.equal(yaw, undefined)
      assert.match(result.reason, /behind/)
      assert.match(feedback(d, 0), /behind/)
    } else {
      assert.ok(result.ok)
      if (r) assert.ok(yaw * (r === 1 ? 1 : -1) > 0.55)
    }
    times.push(result.t)
    d = rotate(d, [0, 1, 0])
  }
  assert.ok(times[1] > times[0] * 1.1 && times[3] > times[0] * 1.1)
  assert.ok(run(0, d).ok)
})
test('Reversing only the lens also loses sight on the steps, runway and final socket', () => {
  for (const [stage, d] of [
    [1, creature({ scale: 1, weight: 1 })],
    [2, flyer({ L: 1.9 })],
    [3, flyer()],
    [4, flyer({ back: 1, coil: [0, 2, 0] })],
  ]) {
    const r = run(stage, eye(d, 2), { charged: stage === 4 })
    assert.equal(r.ok, false)
    assert.match(r.reason, /behind/)
    assert.deepEqual(r.corrections, [])
  }
})
test('The host refuses a hidden jaw even with an empty neighboring cell. Removing the outer obstruction works', () => {
  for (const side of [-1, 1]) {
    const d = more(creature(), [side, 0, -1], [side, 0, -2], [side, 0, -3])
    const block = more(d, [0, 0, -3])
    assert.equal(limits(block, 0), '')
    assert.equal(hasBite(block), false)
    assert.match(feedback(block, 0), /blocked/)
    const r = run(0, block)
    assert.equal(r.ok, false)
    assert.match(r.reason, /blocked/)
    assert.ok(run(0, d).ok)
  }
})
test('A key must physically reach the mouth. A high jaw on a clear mast misses and the low one crouches', () => {
  const d = more(creature({ eye: false }), [1, 1, 0, 'eye'])
  const high = more(card(d, 'jaw', [0, 2, -1]), [0, 0, -1], [0, 1, -1])
  assert.equal(jawIssue(high, 0.071), '')
  assert.match(feedback(high, 0), /high/)
  assert.match(run(0, high).reason, /reach|high/)
  let last,
    atGrip,
    bend = 0
  const r = run(0, d, {
    observe: (w, m) => {
      const pet = m.pet
      bend = Math.max(bend, pet.crouch)
      if (w.key?.holder === 0) atGrip ??= last
      if (!w.key || atGrip) return
      const a = socket(pet.rb.translation(), pet.rb.rotation(), pet.a),
        b = w.key.body.translation()
      last = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    },
  })
  assert.ok(r.ok && bend > 0.008)
  assert.ok(atGrip < biteReach(anatomy(d), 0.071) + 0.011)
})
test('Pickup clearance uses the cargo radius. A clear key slot is not necessarily wide enough for a core', () => {
  const d = more(creature({ scale: 1, weight: 1 }), [1, 0, -1], [1, 0, -2])
  assert.equal(jawIssue(d, 0.071), '')
  assert.match(jawIssue(d, stoneRadius), /fit/)
  assert.match(run(1, d).reason, /fit/)
})
test('An elevated decorative leg carries no load, adds no stride and preserves the single-foot hop', () => {
  const d = creature({ legs: 1 }),
    solo = run(0, d)
  for (const sign of [-1, 1]) {
    const high = more(d, [sign, 2, 0], [0, 2, 0], [sign, 1, 0, 'leg', 1.25])
    const a = anatomy(high)
    assert.equal(support(a).feet, 1)
    assert.ok(a.maxWalk <= anatomy(d).maxWalk)
    assert.match(feedback(high, 0), /hangs/)
    const active = new Set()
    let hops = 0
    const r = run(0, high, {
      observe: (w, m) => {
        const pet = m.pet
        pet.feet.forEach((f, i) => {
          if (f.contact > 0.1) active.add(i)
        })
        if (pet.takeoff > 0) hops++
      },
    })
    assert.deepEqual([...active], [0])
    assert.ok(hops > 0 && r.ok && r.t > solo.t)
    const supported = more(d, [sign, 0, 0], [sign, -1, 0, 'leg', 1.25])
    assert.equal(anatomy(supported).soles.length, 2)
  }
})
test('Rotating working feet changes real forward progress, not part cost, carrying capacity or mass', () => {
  const d = creature({ scale: 1, legs: 4, weight: 1, tail: 1 })
  const start = run(1, d)
  for (let r = 1; r <= 3; r++) {
    const turned = structuredClone(d)
    for (const l of turned.cells) if (l.kind === 'leg') l.r = r
    const res = run(1, turned)
    assert.ok(res.ok && res.t > 1.1 * start.t)
    assert.equal(anatomy(turned).mass, anatomy(d).mass)
    assert.match(feedback(turned, 1), /feet/)
  }
})
test('A braced side jaw can support a full core with a longer arm. No brace means a real loaded tip', () => {
  for (const side of [-1, 1]) {
    const body = card(creature({ scale: 1, legs: 1 }), 'jaw', [side, 0, 0, side > 0 ? 1 : 3])
    const d = more(body, [side, -1, 0, 'leg', 2.65])
    const a = anatomy(d),
      p = xyz(0, 0, 0),
      q = rotation(),
      tip = socket(p, q, a, true, stoneRadius)
    assert.ok(Math.abs(tip.x) - stoneRadius > 1.37 * a.u)
    assert.equal(jawIssue(d, stoneRadius), '')
    assert.ok(run(1, d).ok)
  }
})
test('A wing spar between the lens and the path is opaque even when there is no brick in the lens row', () => {
  const d = flyer()
  d.cells.push(point(1, 0, 2), point(2, 0, 2), point(3, 0, 2, 'eye'))
  const shifted = card(d, 'eye', [3, 0, 2])
  assert.equal(limits(shifted, 3), '')
  assert.ok(!hasSight(shifted))
  assert.ok(hasSight(rotate(shifted, [3, 0, 2])))
})
test('Two wings cannot supply thrust through each other. Turning one clears the stroke without changing the mass', () => {
  for (const side of [-1, 1]) {
    const bad = more(
      flyer(),
      [side, 0, 2],
      [side * 2, 0, 2],
      [side * 3, 0, 2],
      [side * 4, 0, 2, 'wing', 3, side > 0 ? 3 : 1],
    )
    const fixed = edit(bad, { kind: 'rotate', at: [side * 4, 0, 2], reverse: side < 0 })
    assert.equal(limits(bad, 3), '')
    assert.equal(anatomy(bad).jammed.length, 2)
    assert.equal(anatomy(fixed).jammed.length, 0)
    assert.match(feedback(bad, 3), /cross/)
    assert.match(run(3, bad).reason, /cross/)
    assert.ok(run(3, fixed).ok)
  }
})
test('An air pocket inside a closed box cannot connect the vault. Opening a clear channel fixes it', () => {
  const sealed = more(
    flyer({ coil: [0, 0, 1] }),
    [0, 1, 1],
    [0, -1, 1],
    [1, 0, 2],
    [-1, 0, 2],
    [0, 1, 2],
    [0, -1, 2],
    [0, 0, 3],
    [0, 1, 3],
  )
  const open = edit(sealed, { kind: 'erase', at: [0, 0, 3] })
  assert.equal(limits(sealed, 4), '')
  assert.match(feedback(sealed, 4), /buried/)
  assert.match(run(4, sealed, { charged: true }).reason, /buried/)
  assert.ok(run(4, open, { charged: true }).ok)
})
test('A middle saddle cannot strand a second rider when the outer two fit. Either placement order works', t => {
  for (const backFirst of [false, true]) {
    const seats = [
      [1, 1, 0, 'seat'],
      [0, 1, 1, 'seat'],
      [-1, 1, 0, 'seat'],
    ]
    if (backFirst) seats.reverse().unshift(seats.splice(1, 1)[0])
    const body = more(flyer({ back: 1 }), ...seats)
    const w = new Expedition(R, () => {}, { progress: 3 })
    t.after(() => w.close())
    w.register(0, { seed: 5, design: body })
    w.register(1, { seed: 6, design: creature() })
    w.register(2, { seed: 7, design: creature() })
    const host = w.members.get(0),
      mass = host.pet.a.mass
    const ride = { type: 'ride', id: 0 }
    assert.equal(w.action(0, ride), '')
    assert.equal(w.action(1, ride), '')
    assert.match(w.action(2, ride), /empty stud/)
    assert.equal(host.pet.a.mass, mass + 48)
    assert.deepEqual(host.passengers.map(p => p.seat.x).sort(), [-1, 1])
    assert.match(feedback(body, 3), /empty stud/)
  }
})
test('A tower beside a saddle blocks the shoulder. Moving the tower clears room for a rider', t => {
  for (const near of [true, false]) {
    const w = new Expedition(R, () => {}, { progress: 3 })
    t.after(() => w.close())
    const bed = flyer({ back: 2, seat: [1, 1, 0] })
    const d = near ? more(bed, [0, 2, 0]) : more(bed, [0, 1, 2], [0, 2, 2])
    w.register(0, { seed: 5, design: d })
    const result = w.action(0, { type: 'ride' })
    if (near) {
      assert.match(feedback(d, 3), /shoulder/)
      assert.match(result, /shoulder/)
      assert.equal(w.members.get(0).mounted, null)
    } else assert.equal(result, '')
  }
})

test('A shoulder can hide a prize off to one side without blinding the front or the other side', t => {
  const w = new Expedition(R, () => {})
  t.after(() => w.close())
  for (const side of [-1, 1]) {
    const base = creature()
    const shaded = more(base, [side, 0, -1], [side, 1, -1], [side, 1, -2])
    assert.equal(limits(shaded, 0), '')
    for (const design of [base, shaded]) {
      w.register(0, { seed: 103, design })
      const { pet } = w.members.get(0),
        p = pet.rb.translation(),
        u = design.unit
      const visible = x => sees(pet, xyz(p.x + x * u, p.y + u, p.z - 7 * u))
      assert.ok(visible(0))
      assert.ok(visible(-4 * side))
      assert.equal(visible(4 * side), design === base)
    }
  }
})
test('An unbraced side pickup leans into the load, drops it and ends clear of the fallen core', () => {
  for (const side of [-1, 1]) {
    const w = new Expedition(R, () => {}, { progress: 1 })
    try {
      const design = card(creature({ scale: 1, legs: 1 }), 'jaw', [side, 0, 0, side === 1 ? 1 : 3])
      w.register(0, { name: 'Pip', seed: 103, design })
      const m = w.members.get(0)
      assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
      for (let j = 0; j < 950 && w.key.holder !== 0; j++) w.step()
      assert.equal(w.key.holder, 0)
      let roll = 0
      for (let j = 0; j < 215; j++) {
        w.step()
        roll = Math.max(roll, -side * angles(m.pet.rb.rotation()).roll)
      }
      const p = m.pet.rb.translation(),
        q = w.key.body.translation()
      assert.ok(roll > 0.6)
      assert.equal(w.key.holder, null)
      assert.ok(!w.key.delivered)
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.63)
      assert.ok(q.y < stoneRadius + 0.05)
    } finally {
      w.close()
    }
  }
})

test('First scout. Reach warnings use the actual stance. All 44 legal low, marginal and high mounts agree with live pickups', () => {
  let trials = 0
  for (const legs of [1, 2, 3, 4])
    for (const n of [0.8, 1, 1.25, 1.45])
      for (const y of [0, 1, 2]) {
        const d = creature({ legs, n })
        d.cells.find(c => c.kind === 'jaw').y = y
        d.cells.find(c => c.kind === 'eye').y = y + 1
        for (let j = 1; j <= y; j++) d.cells.push(point(0, j, 0))
        if (limits(d, 0)) continue
        trials++
        const a = anatomy(d)
        assert.equal(sightIssue(a), '')
        assert.equal(jawIssue(d, keyRadius), '')
        const res = run(0, d)
        const hint = beakWarning(a)
        if (!hint) assert.ok(res.ok, JSON.stringify({ legs, n, y, res }))
        else if (hint.includes('too high')) {
          assert.ok(!res.ok, JSON.stringify({ legs, n, y, res }))
          assert.match(res.reason, /high|reach/i)
        }
        assert.equal(highBeak(a), y > 0)
        const original = structuredClone(d)
        const move = lowerBeak(d, a)
        assert.deepEqual(original, d)
        if (!y) {
          assert.equal(move, null)
          continue
        }
        assert.ok(move)
        assert.equal(move.at.y, 0)
        assert.equal(move.drop, y)
        original.cells.find(c => c.kind === 'jaw').y = 0
        assert.deepEqual(move.next, original)
        assert.equal(sightIssue(anatomy(move.next)), '')
        assert.equal(limits(move.next, 0), '')
        assert.equal(highBeak(anatomy(move.next)), false)
      }
  assert.equal(trials, 44)
})
test('Lower jaw preserves every other piece, never tears a branch off, and only offers a move if reachable', () => {
  const d = creature()
  d.cells.find(c => c.kind === 'jaw').y = 1
  assert.match(sightIssue(anatomy(d)), /blocked/)
  assert.match(feedback(d, 0), /blocked by the jaw/i)
  assert.match(run(0, d).reason, /blocked by the jaw/i)
  const fix = lowerBeak(d)
  assert.deepEqual(fix.next, creature())
  assert.ok(run(0, fix.next).ok)
  const branch = more(d, [0, 2, -1])
  assert.equal(limits(branch, 0), '')
  assert.match(beakWarning(anatomy(branch)), /high/i)
  assert.equal(lowerBeak(branch), null)
  assert.equal(lowerBeak(creature({ jaw: false })), null)
  assert.equal(lowerBeak(creature({ legs: 0 })), null)
})
