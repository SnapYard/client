// What a machine on hover pads passes over: dunes, the sea, walls and edges, another machine, a worm.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { placer } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STEP } from '../src/core/units.ts'
import { run } from './help.ts'
import { dunes, flat, list, middle, SMALL, worst } from './hovering.ts'
import { barque, carry, lanes, launch, raft, steer } from './skimmers.ts'

await RAPIER.init()

/** Down a lane as a pilot would go, saying how close it came to the ground. */
function cross(
  sim: Sim,
  rig: ReturnType<typeof raft>,
  l: ReturnType<typeof lanes>[number],
  speed: number,
  long: number,
) {
  const r = launch(sim, rig.seat)
  carry(r, l.x, l.z, l.yaw)
  run(sim, 2.5)
  r.hit.most = 0
  const from = r.now()
  let low = 9,
    tilt = 0,
    went = 0,
    t = 0
  for (; went < long && t < 40; t += STEP) {
    steer(r, l.yaw, speed)
    sim.step()
    const s = r.now()
    low = Math.min(low, ...r.gaps(rig.pads))
    tilt = Math.max(tilt, s.tilt)
    went = Math.hypot(s.x - from.x, s.z - from.z)
  }
  return { low, tilt, went, speed: went / t, hit: r.hit.most, lost: r.lost }
}
test('over the dunes of Amber Reach it keeps clear of the sand and stays upright', () => {
  const { terrain } = dunes(),
    wild = lanes({ terrain }, 60, 300, true).sort((a, b) => b.steep - a.steep),
    home = lanes({ terrain }, 3, 150, false)
  for (const [name, rig, some, long] of [
    ['barque, open sand', barque, [wild[2], wild[5], wild[20], wild[40]], 300],
    ['raft, open sand', raft, [wild[3], wild[30]], 300],
    ['barque, on the island', barque, home, 150],
  ] as const) {
    const all = some.map(l => {
      const sim = dunes()
      return cross(sim, rig(sim), l, 24, long)
    })
    console.log(
      `  ${name}: slopes to ${list(some.map(l => l.steep))}, lowest ${list(all.map(a => a.low))} m, tilt ${list(
        all.map(a => a.tilt),
        0,
      )}, ${list(
        all.map(a => a.speed),
        0,
      )} m/s, blows ${list(
        all.map(a => a.hit),
        0,
      )}`,
    )
    for (const a of all) {
      assert.ok(a.went >= long && a.speed > 14, `went ${a.went.toFixed(0)} m`)
      assert.ok(a.low > 0.1, `came to ${a.low.toFixed(2)} m from the sand`)
      assert.ok(a.tilt < 50 && a.hit < 100, `leaned ${a.tilt.toFixed(0)}, struck ${a.hit.toFixed(0)}`)
      assert.deepEqual(a.lost, [])
    }
  }
})

test('over the sea it keeps its height, floats when it is left, and rises again', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    rig = raft(sim),
    r = launch(sim, rig.seat),
    gaps = () => r.gaps(rig.pads, () => 0.06),
    band = [9, -9],
    measure = () => {
      band[0] = Math.min(band[0], ...gaps())
      band[1] = Math.max(band[1], ...gaps())
    }
  assert.ok(sim.terrain.heightAt(0, -260) < -5)
  carry(r, 0, -260, 0, 1)
  run(sim, 5)
  run(sim, 5, measure)
  r.c.throttle = 1
  run(sim, 4, measure)
  console.log(`  over the sea: ${list(band)} m at up to ${r.now().speed.toFixed(0)} m/s`)
  assert.ok(band[0] > 0.2 && band[1] < 1.6)
  r.leave()
  run(sim, 12)
  assert.ok(middle(gaps()) < 0 && middle(gaps()) > -1.5 && r.now().up > 0.95, `afloat at ${middle(gaps()).toFixed(2)}`)
  r.machine().occupied = true
  run(sim, 5)
  assert.ok(middle(gaps()) > 0.35, `up to ${middle(gaps()).toFixed(2)}`)
  assert.deepEqual(r.lost, [])
})

test('a wall, a cliff, another build and another machine underneath do nothing wild to it', () => {
  // Two pads over a block of bricks and a wall against its side.
  const sim = flat(),
    put = placer(sim, 9, 0)
  for (let i = 0; i < 4; i++) for (const z of [-6, -2, 2, 6]) put('brick-4x4', 'Red', 6, i * 3, z)
  for (const z of [-6, -2, 2, 6]) put('brick-4x4', 'Red', 2, 0, z)
  run(sim, 0.2)
  const r = launch(sim, raft(sim).seat)
  run(sim, 3)
  carry(r, 9, 0, 0, 0.6, 3 + 0.42)
  const wall = worst(sim, r, 6)
  console.log(`  against a wall: ${JSON.stringify(wall)}, tilt ${r.now().tilt.toFixed(1)}`)
  assert.ok(wall.speed < 4 && wall.climb < 4 && wall.spin < 2 && r.lost.length === 0)

  // Half over the edge of a platform 4 m up.
  const high = flat(),
    lay = placer(high, 12, 0)
  for (let i = 0; i < 10; i++)
    for (const x of [-2, 2]) for (const z of [-6, -2, 2, 6]) lay('brick-4x4', 'Red', x, i * 3, z)
  const { seat, pads } = raft(high),
    e = launch(high, seat)
  run(high, 3)
  carry(e, 12 + 0.9, 0, 0, 0.5, 3 + 4.2)
  const edge = worst(high, e, 4)
  console.log(`  over an edge: ${JSON.stringify(edge)}, tilt ${e.now().tilt.toFixed(1)}, pads ${list(e.gaps(pads))}`)
  assert.ok(edge.climb < 1 && edge.spin < 3 && edge.speed < 4 && e.lost.length === 0)

  // A little one over the deck of a big one, which carries both and then drives off.
  const two = flat(),
    set = placer(two, 0, 0),
    h = def('jack').h
  set('jack', 'Yellow', 0, 0, 0)
  set('plate-16x16', 'Tan', 0, h, 0)
  for (const x of [-6, 6]) for (const z of [-6, 6]) set('hover-pad', 'Teal', x, h - 3, z)
  const helm = set('seat', 'Black', -7, h + 1, -7)
  for (const x of [-6.5, 6.5]) set('thruster-small', 'White', x, h + 1, 6)
  const big = launch(two, helm)
  carry(big, 60, 220)
  run(two, 4)
  const small = raft(two, { pad: 'hover-pad-small', ballast: 0 }),
    top = launch(two, small.seat)
  top.machine().occupied = big.machine().occupied = true
  carry(top, 60, 220, 0, 0.6, big.now().y + 0.1)
  const on = worst(two, top, 5),
    deck = () => middle(top.gaps(small.pads, () => two.build.worldPose(helm.links[0]).pos.y))
  console.log(
    `  above another machine: ${JSON.stringify(on)}, tilt ${top.now().tilt.toFixed(1)}, ${deck().toFixed(2)} m over its deck, which has sunk to ${middle(
      big.gaps([...big.machine().pads]),
    ).toFixed(2)} m`,
  )
  assert.ok(on.climb < 2 && on.spin < 2 && on.speed < 1 && top.now().up > 0.99)
  assert.ok(Math.abs(deck() - SMALL.ride) < 0.05)
  big.c.throttle = 1
  const away = worst(two, top, 3)
  console.log(`  as that drives off at ${big.now().speed.toFixed(1)} m/s: ${JSON.stringify(away)}`)
  assert.ok(big.now().speed > 1 && away.climb < 3 && away.spin < 3 && away.speed < big.now().speed + 3)
  assert.deepEqual([...big.lost, ...top.lost], [])
})

test('over the back of a worm it rides along, and comes down softly when the worm dives', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    r = launch(sim, raft(sim).seat),
    w = sim.worms.list[0],
    at = new Vector3()
  w.wait = 0
  let t = 0
  while (w.out < 60 && t < 60) {
    run(sim, 0.5)
    t += 0.5
  }
  assert.ok(w.out >= 0, 'one is up')
  // Over the middle of its back, with room to come down onto it.
  w.at(w.s - 30, at)
  carry(r, at.x, at.z, w.yaw, 0.7, at.y + 6.1)
  const m = worst(sim, r, 8)
  console.log(`  over a worm: ${JSON.stringify(m)}, lost ${r.lost.length}`)
  assert.ok(m.speed < 14 && m.climb < 4 && m.spin < 3)
  assert.deepEqual(r.lost, [])
  assert.ok(r.now().up > 0.98, 'back over the sand, the right way up')
  assert.ok(Number.isFinite(r.now().y) && r.now().y > sim.terrain.heightAt(r.now().x, r.now().z) - 1)
})
