// What hover pads carry and how high: rising, resting, too much on board, a drop, a lost pad, and what they cost.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { def } from '../src/core/catalog.ts'
import type { Sim } from '../src/core/sim.ts'
import { buildBuggy } from '../src/core/starter.ts'
import { GRAVITY } from '../src/core/units.ts'
import { channelOf } from '../src/core/vehicle.ts'
import { run } from './help.ts'
import { flat, LARGE, middle, ride, SMALL } from './hovering.ts'
import { barge, barque, carry, launch, raft } from './skimmers.ts'

test('a large pad carries what four small ones do', () => {
  assert.equal(LARGE.load, SMALL.load * 4)
  const lifts = [def('antigravity').lift!, def('antigravity-small').lift!]
  assert.ok(LARGE.load >= lifts[0] && SMALL.load >= lifts[1], 'no less than a core, which goes anywhere')
  const p = { def: def('hover-pad') } as Parameters<typeof channelOf>[0]
  assert.equal(channelOf(p), 7)
})

test('four pads rise with a pilot, rest level and still, and settle to sleep without', () => {
  for (const [name, rig, high] of [
    ['raft', (s: Sim) => raft(s), LARGE.ride],
    ['small pads', (s: Sim) => raft(s, { pad: 'hover-pad-small', ballast: 0 }), SMALL.ride],
    ['barque', (s: Sim) => barque(s), LARGE.ride],
    ['heavy barge', (s: Sim) => barge(s), LARGE.ride],
  ] as const) {
    const sim = flat(),
      { seat, pads } = rig(sim),
      r = launch(sim, seat)
    run(sim, 5)
    let tilt = 0,
      climb = 0,
      off = 0
    run(sim, 2, () => {
      const s = r.now()
      tilt = Math.max(tilt, s.tilt)
      climb = Math.max(climb, Math.abs(s.climb))
      off = Math.max(off, ...r.gaps(pads).map(g => Math.abs(g - high)))
    })
    r.leave()
    let drop = 0,
      t = 0
    while (!r.body().isSleeping() && t < 12) {
      run(sim, 0.1)
      drop = Math.max(drop, -r.now().climb)
      t += 0.1
    }
    console.log(
      `  ${name}: ${off.toFixed(3)} m from its ride height, tilt ${tilt.toFixed(3)}, climb ${climb.toFixed(5)}; left, comes down at ${drop.toFixed(2)} m/s and sleeps after ${t.toFixed(1)} s`,
    )
    assert.ok(off < 0.03 && tilt < 0.2 && climb < 0.002, 'level and still')
    assert.ok(t < 6 && drop < 0.8 && Math.max(...r.gaps(pads)) < 0.03, 'down on the ground')
    assert.equal(sim.vehicles.pads.get(pads[0].id)!.fill, 0)
    r.machine().occupied = true
    run(sim, 4)
    assert.ok(Math.min(...r.gaps(pads)) > high - 0.03, 'and up again')
    assert.deepEqual(r.lost, [])
  }
})

test('with too much on board it sags, and then stays on the ground', () => {
  const at = [0, 1, 2, 3].map(ballast => {
    const sim = flat(),
      { seat, pads } = raft(sim, { pad: 'hover-pad-small', ballast }),
      r = launch(sim, seat)
    run(sim, 6)
    const { weight } = sim.vehicles.balance(r.machine())
    return { over: weight / (SMALL.load * 4), gap: middle(r.gaps(pads)) }
  })
  console.log(`  ${at.map(a => `${(a.over * 100).toFixed(0)}% of its rating: ${a.gap.toFixed(2)} m`).join(', ')}`)
  assert.ok(at[0].over < 1 && Math.abs(at[0].gap - SMALL.ride) < 0.02)
  assert.ok(at[1].over > 1 && at[1].gap < SMALL.ride - 0.03 && at[1].gap > 0.3, 'sags')
  assert.ok(at[2].over < 1.5 && at[2].gap < 0.15 && at[2].gap > -0.01)
  assert.ok(at[3].over > 1.5 && Math.abs(at[3].gap) < 0.01, 'grounded')
})

test('dropped from 3 m it catches itself without touching, and does not bounce', () => {
  for (const rig of [raft, barque]) {
    const sim = flat(),
      { seat, pads } = rig(sim),
      r = ride({ seat, pads }, sim)
    carry(r.r, 60, 150, 0, 3)
    let low = 9,
      high = 0,
      ups = 0,
      was = 0
    run(sim, 6, () => {
      const g = middle(r.gaps()),
        { climb } = r.now()
      low = Math.min(low, g)
      if (was < 0) high = Math.max(high, low < 0.9 ? g : 0)
      if (was < 0.05 && climb >= 0.05) ups++
      was = climb
    })
    console.log(`  lowest ${low.toFixed(2)} m, then up to ${high.toFixed(2)} m, turned upwards ${ups} times`)
    assert.ok(low > 0.3 && high < LARGE.ride + 0.35 && ups <= 1)
    assert.deepEqual(r.lost, [])
  }
})

test('losing pads has consequences, and none of them can float away', () => {
  const sim = flat(),
    r = ride(raft(sim), sim),
    [first, ...rest] = r.pads
  sim.build.break(first)
  run(sim, 4)
  const lean = r.now().tilt
  console.log(`  without one pad of four it leans ${lean.toFixed(1)} degrees`)
  assert.ok(lean > 1 && lean < 25)
  const { pos } = sim.build.worldPose(first.links[0])
  assert.ok(pos.y - sim.terrain.heightAt(pos.x, pos.z) < 0.3, 'the lost one lies on the ground')
  assert.equal(sim.vehicles.pads.get(first.id)!.fill, 0)
  for (const p of rest) sim.build.break(p)
  run(sim, 5)
  assert.ok(!r.machine().aloft && !r.machine().hovering && Math.abs(r.now().climb) < 0.05)

  // High up there is nothing to push on, and on its side it blows at nothing.
  const other = flat(),
    b = ride(raft(other), other)
  carry(b.r, 60, 150, 0, 20)
  const top = b.now().y
  run(other, 1)
  assert.ok(Math.abs(top - b.now().y - GRAVITY / 2) < 0.3, 'falls as anything does')
  run(other, 4)
  for (const roll of [Math.PI / 2, Math.PI]) {
    const next = flat(),
      b = ride(raft(next), next),
      { body } = b
    carry(b.r, 60, 150, 0, 3)
    // About the middle of its weight, or it would be put down inside the ground.
    const turned = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll),
      off = new Vector3().copy(body().localCom() as Vector3).applyQuaternion(turned)
    body().setTranslation(new Vector3().copy(body().worldCom() as Vector3).sub(off), true)
    body().setRotation(turned, true)
    let climb = -9
    run(next, 1.5, () => {
      climb = Math.max(climb, b.now().climb)
    })
    assert.ok(climb < 3, `rises at ${climb.toFixed(1)}`)
    const up = b.now().up
    assert.ok(up < 0.5, `does not right itself: ${up.toFixed(2)}`)
    console.log(
      `  turned over by ${((roll * 180) / Math.PI).toFixed(0)}: climbs at most ${climb.toFixed(1)} m/s, up ${up.toFixed(2)}`,
    )
  }
})

test('sixteen pads cost little, and a parked machine nothing', t => {
  /** What a step takes: rays down, heights of the land, and where pieces are. They are what a pad spends its time on. */
  const cost = (sim: Sim) => {
    const { physics } = sim.build,
      asked = [
        t.mock.method(physics, 'castRayAndGetNormal').mock,
        t.mock.method(sim.terrain, 'heightAt').mock,
        t.mock.method(sim.build, 'worldPose').mock,
      ],
      from = performance.now()
    for (let k = 0; k < 120; k++) sim.step()
    const ms = (performance.now() - from) / 120,
      [rays, heights, poses] = asked.map(m => m.callCount() / 120)
    for (const m of asked) m.restore()
    return { rays, heights, poses, ms }
  }
  const made = (n: number) => {
    const sim = flat(),
      r = launch(sim, n > 6 ? barge(sim, { large: 6, small: n - 6 }).seat : raft(sim).seat)
    assert.equal(r.machine().pads.length, n)
    run(sim, 4)
    return { sim, r }
  }
  const four = made(4),
    sixteen = made(16)
  const c4 = cost(four.sim),
    c16 = cost(sixteen.sim)
  four.r.leave()
  run(four.sim, 6)
  const parked = cost(four.sim)
  const drive = flat(),
    car = launch(drive, buildBuggy(drive, 0, 0).seat)
  car.c.throttle = 0.2
  run(drive, 2)
  const wheels = cost(drive)
  for (const [what, c] of Object.entries({ '4 pads': c4, '16 pads': c16, parked, 'a buggy driving': wheels }))
    console.log(`  ${what}: ${c.rays} rays, ${c.heights} heights, ${c.poses} poses, ${c.ms.toFixed(3)} ms a step`)
  assert.ok(four.r.body().isSleeping())
  // One ray for each pad, the land under it, on its four sides and at five places ahead, and where it is, twice.
  for (const [n, c] of [
    [4, c4],
    [16, c16],
  ] as const) {
    assert.ok(c.rays > 0 && c.rays <= n, `${c.rays} rays for ${n} pads`)
    assert.ok(c.heights > 0 && c.heights <= 10 * n, `${c.heights} heights for ${n} pads`)
    assert.ok(c.poses <= 2 * n + 1, `${c.poses} poses for ${n} pads`)
  }
  assert.deepEqual([parked.rays, parked.heights], [0, 0], 'a parked one feels for nothing')
  assert.ok(parked.poses <= 1, `${parked.poses} poses`)
})
