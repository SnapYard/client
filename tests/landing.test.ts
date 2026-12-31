// A worm that lies at a landing: off it onto the rock, about beside it, and a guest who rides one there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { HALF, Terrain } from '../src/core/terrain.ts'
import { GIRTH, PITCH, RIDE, SEGMENTS } from '../src/core/worm-body.ts'
import type { Worm } from '../src/core/worms.ts'
import { beside } from '../src/game/trek.ts'
import { run } from './help.ts'
import { world } from './worlds.ts'

await RAPIER.init()
/** The temple's landing, with a worm that lies there with its head to the north (0) or the south. */
function berth(yaw = 0) {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    { terrain: t, character: c } = sim,
    [l] = t.landings,
    [w] = sim.worms.list,
    long = PITCH * SEGMENTS + 8,
    n = 130,
    points: number[] = []
  for (let i = 0; i <= n; i++) {
    const z = l.mark.z + Math.cos(yaw) * long * (1 - i / n)
    points.push(l.mark.x, t.heightAt(l.mark.x, z) + RIDE, z)
  }
  const lie = () => {
    w.lay([400, ...points])
    Object.assign(w, { yaw, speed: 0, out: 150, alone: 0, homing: false, roped: false, rider: null })
    w.berth = { landing: l, yaw, lined: true, up: true }
  }
  /** Puts the figure down here, beside the worm. */
  const stand = (x: number, z: number) => {
    t.ensure(x, z, 30)
    c.teleport(new Vector3(x, t.heightAt(x, z) + 0.05, z))
    lie()
    sim.step()
  }
  return { sim, t, c, l, w, lie, stand }
}

/** A or D (-1 or 1) held with the camera turned this way, as `Input.wishes` passes it on. */
function press(sim: Sim, side: number, look: number, quick = false) {
  Object.assign(sim.input, { steer: side, x: side * Math.cos(look), z: -side * Math.sin(look), run: quick })
}
test('a rider leaps from a worm at the landing onto the shelf, from wherever they stand on its back', () => {
  let least = Infinity
  for (const yaw of [0, Math.PI]) {
    const { sim, t, c, l, w, lie, stand } = berth(yaw),
      east = -l.out // toward the shelf
    for (const back of [-4, 0, 8, 14, 20])
      for (const angle of [-0.9, -0.5, 0, 0.5, 0.9])
        for (const [n, quick] of [false, true, false].entries())
          for (const push of [1, 0, -1]) {
            // The camera looks anywhere: along the worm, at the temple, back, or any way between.
            const look = yaw + ((back + 4) / 4 + angle * 3 + n * 2.1 + push) * 0.9
            stand(l.x + east * 8, l.z)
            lie()
            // An angle above 0 is on the side of the shelf.
            c.perch = { worm: w, back, angle: angle * Math.cos(yaw) * east, riding: true, since: 0, heading: yaw }
            press(sim, push * east * Math.cos(yaw), look, quick)
            sim.input.jump = true
            sim.step()
            sim.input.jump = false
            assert.ok(!c.perch)
            for (let i = 0; i < 500 && !c.perch && !c.grounded; i++) sim.step()
            press(sim, 0, 0)
            const inside = (c.pos.x - l.x) * east,
              at = `${push} from ${back}, ${angle}: ${inside.toFixed(1)} m in, ${(c.pos.y - l.y).toFixed(1)} m up`
            if (push === 1) {
              least = Math.min(least, inside)
              assert.ok(c.grounded && inside > 1.5 && inside < 12 && Math.abs(c.pos.y - l.y) < 0.2, at)
              assert.ok(!t.isSoft(c.pos.x, c.pos.z, true), 'hard ground')
            } else assert.ok(inside < 0, at)
          }
  }
  console.log(`  at least ${least.toFixed(1)} m in from the edge`)
})

test('a rider who leaps the moment the hint comes, or just before it goes, is on the shelf', () => {
  for (const yaw of [0, Math.PI])
    for (const angle of [-0.3, 0, 0.6]) {
      const { sim, t, c, l, w } = berth(yaw),
        way = -Math.cos(yaw)
      /** Rides past at full speed and leaps `after` steps from the first hint, or not at all. Gives how many steps it showed. */
      const pass = (after: number) => {
        const points: number[] = []
        for (let d = 260; d >= 110; d--) {
          const z = l.z - way * d
          points.push(l.mark.x, t.heightAt(l.mark.x, z) + RIDE, z)
        }
        t.ensure(l.mark.x, l.z - way * 110, 30)
        w.lay([400, ...points])
        Object.assign(w, { yaw, speed: 13, out: 150, berth: null, homing: false, roped: true })
        // Above 0 is on the side of the shelf.
        c.perch = { worm: w, back: 8, angle: angle * Math.cos(yaw) * -l.out, riding: true, since: 0, heading: yaw }
        let shown = 0
        for (let i = 0; i < 120 * 20 && c.perch; i++) {
          const key = beside(t, c.pos, c.yaw)
          if (!key && shown) return shown
          if (key && shown++ === after) {
            sim.input.steer = key === 'A' ? -1 : 1
            sim.input.jump = true
          }
          sim.step()
          sim.input.jump = false
        }
        for (let i = 0; i < 500 && !c.grounded; i++) sim.step()
        sim.input.steer = 0
        return shown
      }
      const shown = pass(Infinity)
      assert.ok(shown > 120, `the hint shows for ${shown} steps`)
      for (const after of [0, shown - 1]) {
        pass(after)
        const at = `${after} of ${shown}, ${angle}: ${(c.pos.y - l.y).toFixed(1)} m up`
        assert.ok(!c.perch && c.grounded && Math.abs(c.pos.y - l.y) < 0.3, at)
      }
    }
})

test('the same leap from a moving worm on the island goes a believable way', () => {
  let most = 0,
    least = Infinity
  for (const n of [1, 2])
    for (const angle of [-0.9, 0, 0.9])
      for (const quick of [false, true]) {
        const sim = new Sim(RAPIER, new Terrain('desert')),
          c = sim.character,
          w = sim.worms.list[n]
        for (let i = 0; i < 90000 && w.out < 60; i++) sim.worms.step(1 / 120, [], c)
        assert.equal(w.speed, 13)
        c.perch = { worm: w, back: 6, angle, riding: true, since: 0, heading: w.yaw }
        sim.input.steer = 0
        sim.step()
        const from = c.pos.clone()
        press(sim, 1, w.yaw, quick)
        sim.input.jump = true
        sim.step()
        sim.input.jump = false
        for (let i = 0; i < 600 && !c.grounded && !c.perch; i++) sim.step()
        assert.ok(c.grounded && !c.perch, 'down on the sand')
        const far = Math.hypot(c.pos.x - from.x, c.pos.z - from.z)
        most = Math.max(most, far)
        least = Math.min(least, far)
      }
  console.log(`  ${least.toFixed(1)} to ${most.toFixed(1)} m`)
  assert.ok(least > 10 && most < 27, `${least} to ${most}`)
})

test('A and D leap to the worm’s own side with the camera turned all the way around, and a tap is enough', () => {
  const { sim, c, l, w, lie, stand } = berth(Math.PI),
    ends: number[] = []
  for (let k = 0; k < 8; k++)
    for (const held of [true, false]) {
      stand(l.x + 8, l.z)
      lie()
      c.perch = { worm: w, back: 6, angle: 0, riding: true, since: 0, heading: w.yaw }
      // Its head is to the south, so the shelf in the east is on its left.
      press(sim, -1, (k * Math.PI) / 4)
      sim.input.jump = true
      sim.step()
      sim.input.jump = false
      if (!held) press(sim, 0, 0)
      for (let i = 0; i < 500 && !c.perch && !c.grounded; i++) sim.step()
      press(sim, 0, 0)
      sim.step()
      ends.push(c.pos.x - l.x)
      assert.ok(c.grounded && Math.abs(c.pos.y - l.y) < 0.2, `camera at ${k * 45}: ${ends.at(-1)!.toFixed(1)} m in`)
      assert.equal(c.bound, null, 'and then they walk as ever')
    }
  assert.ok(Math.max(...ends) - Math.min(...ends) < 0.1, `${Math.min(...ends)} to ${Math.max(...ends)}`)
})

test('a worm that lies still is only in the way, and one that moves throws you as ever', () => {
  const { sim, t, c, l, w, stand } = berth(),
    { x: lane } = l.mark
  // Into its side from the open sand, from the gap by the rock, and at its nose.
  for (const [x, z, dx, dz] of [
    [lane - 11, l.z + 20, 1, 0],
    [lane + GIRTH + 1, l.z + 20, -1, 0],
    [lane, l.z - 11, 0, 1],
  ])
    for (const quick of [false, true]) {
      stand(x, z)
      run(sim, 0.3)
      let fast = 0,
        high = -Infinity,
        near = Infinity
      Object.assign(sim.input, { x: dx, z: dz, run: quick })
      run(sim, 3, () => {
        fast = Math.max(fast, Math.hypot(c.vel.x, c.vel.z))
        high = Math.max(high, c.pos.y - t.heightAt(c.pos.x, c.pos.z))
        near = Math.min(near, dz ? l.z - c.pos.z : Math.abs(c.pos.x - lane))
      })
      Object.assign(sim.input, { x: 0, z: 0, run: false })
      assert.ok(fast < 7.5 && high < 0.6 && !c.perch, `${fast.toFixed(1)} m/s, ${high.toFixed(2)} m up`)
      assert.ok(near > 3.5 && near < 7, `stopped ${near.toFixed(1)} m from its middle`)
      assert.equal(w.speed, 0)
    }
  // Nobody is stuck between it and the rock: they walk out past its head.
  stand(lane + GIRTH + 1, l.z + 20)
  sim.input.z = -1
  run(sim, 9)
  sim.input.z = 0
  assert.ok(c.pos.z < l.z - 10, `got to ${(c.pos.z - l.z).toFixed(1)}`)

  // It sets off with somebody beside it.
  stand(lane - GIRTH - 1, l.z + 20)
  sim.input.x = 1
  run(sim, 1)
  let thrown = 0
  for (let i = 0; i < 60; i++) {
    Object.assign(w, { berth: null, homing: true, wait: 30 })
    sim.step()
    thrown = Math.max(thrown, Math.hypot(c.vel.x, c.vel.z))
  }
  assert.ok(w.speed > 0.5 && Math.abs(thrown - 21) < 0.5, `thrown at ${thrown.toFixed(1)} m/s`)
})

test('a guest rides a worm out to the temple, and everybody sees it come back up there and wait', async () => {
  const w = await world(1, 'desert'),
    [bo] = w.players,
    worms = [w.h, bo].map(p => p.sim.worms.list) as [Worm[], Worm[]],
    c = bo.sim.character,
    { terrain: t } = bo.sim,
    [l] = t.landings,
    p = new Vector3()
  let n = -1
  for (let i = 0; i < 120 && n < 0; i++) {
    w.run(1)
    n = worms[1].findIndex(o => o.out > 30 && o.out < 150)
  }
  const [real, seen] = worms.map(list => list[n])
  seen.at(seen.s - 8, p)
  c.teleport(p.setY(p.y + GIRTH + 0.5))
  w.run(1)
  assert.ok(c.perch?.worm === seen && bo.sim.worms.mount(c), 'aboard')
  /** Hauls as a player does, by what they see. */
  const haul = (x: number, z: number, near: number) => {
    const gap = () => Math.hypot(seen.head.x - x, seen.head.z - z)
    for (let i = 0; i < 60 * 90 && gap() > near && c.perch; i++) {
      const off = Math.atan2(seen.head.x - x, seen.head.z - z) - seen.yaw
      bo.steer = bo.sim.input.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 3))
      w.run(1 / 60)
    }
    assert.ok(c.perch && gap() <= near, `aboard ${!!c.perch}, ${gap().toFixed(0)} m away`)
  }
  const [{ from }] = t.trails
  haul(from.x, from.z, 25)
  haul(l.mark.x, l.mark.z - 120, 25)
  assert.ok(real.head.z > HALF + 50 && real.rider !== null, 'out on the open sand, for the host too')
  haul(l.mark.x, l.mark.z - 12, 14)
  bo.steer = bo.sim.input.steer = 0

  c.hop(0, 0, 0)
  t.ensure(l.x + 5, l.z, 26)
  c.teleport(new Vector3(l.x + 5, l.y + 0.1, l.z))
  const under = [false, false]
  w.run(70, () => [real, seen].forEach((o, i) => (under[i] ||= o.out < 0)))
  assert.deepEqual(under, [true, true], 'both see it go under')
  for (const o of [real, seen]) {
    assert.ok(o.out > 0 && o.speed < 0.01, `up and still: ${o.out.toFixed(1)}, ${o.speed.toFixed(3)}`)
    assert.ok(Math.hypot(o.head.x - l.mark.x, o.head.z - l.mark.z) < 0.6, 'at the mark')
  }
  assert.ok(Math.abs(c.pos.y - l.y) < 0.2 && c.grounded)
  // The guest walks into it, and is not thrown.
  c.teleport(new Vector3(l.mark.x - 9, t.heightAt(l.mark.x - 9, l.z - 1) + 0.1, l.z - 1))
  bo.sim.input.x = 1
  let fast = 0
  w.run(2, () => (fast = Math.max(fast, Math.hypot(c.vel.x, c.vel.z))))
  assert.ok(fast < 5, `${fast.toFixed(1)} m/s`)
})

/** How long a worm is from its head to its tail, as the crow flies. */
const length = (w: Worm) => w.at(w.s - (SEGMENTS - 1) * PITCH, new Vector3()).distanceTo(w.head)

test('news of a worm from a moment ago leaves its body as it lies', () => {
  const { w, lie } = berth()
  lie()
  const { x, y, z } = w.head,
    long = length(w)
  for (const back of [0.005, 0.44, 6]) {
    assert.equal(w.follow(x, y, z + back, w.yaw, 400 - back, 150 - back, 0), null)
    assert.ok(Math.abs(length(w) - long) < 0.1, `${length(w).toFixed(1)} of ${long.toFixed(1)} m`)
    assert.equal(w.s, w.s0, 'and it waits')
  }
  // The news has caught up, and it goes on.
  w.follow(x, y, z - 1, w.yaw, 401, 151, 0)
  assert.ok(w.s === 401 && w.head.z === z - 1 && Math.abs(length(w) - long) < 0.5)
})

test('the worms keep their bodies for a guest when the host’s computer stops for a moment', async () => {
  const w = await world(1, 'desert'),
    [bo] = w.players,
    { list } = bo.sim.worms,
    real = w.h.sim.worms.list,
    a = new Vector3(),
    b = new Vector3()
  w.run(3)
  for (const pause of [0.5, 1, 2]) {
    for (let i = 0; i < pause * 60; i++) {
      bo.sim.advance(1 / 60)
      bo.net.tick(1 / 60)
    }
    // Its whole body, against where the host has it: it may be on a bend.
    let off = 0
    w.run(2, () =>
      list.forEach((o, n) => {
        for (let i = 0; i < SEGMENTS; i++)
          off = Math.max(off, o.at(o.s - i * PITCH, a).distanceTo(real[n].at(o.s - i * PITCH, b)))
      }),
    )
    // The first message gives the body in few points, so a bend of it can be some 3 m off with no pause at all.
    assert.ok(off < 5, `${off.toFixed(1)} m from where the host has it after ${pause} s`)
  }
})

test('a worm at rest is as long for a guest who joins as for the host', async () => {
  const w = await world(0, 'desert'),
    [l] = w.h.sim.terrain.landings,
    [real] = w.h.sim.worms.list,
    lie = (s: number) => {
      const points: number[] = []
      for (let i = 0; i <= 130; i++) {
        const z = l.mark.z + (PITCH * SEGMENTS + 8) * (1 - i / 130)
        points.push(l.mark.x, w.h.sim.terrain.heightAt(l.mark.x, z) + RIDE, z)
      }
      real.lay([s, ...points])
      Object.assign(real, { yaw: 0, speed: 0, out: 150, homing: false, roped: false, rider: null })
      real.berth = { landing: l, yaw: 0, lined: true, up: true }
    }
  // The running news has fewer figures than the first message, so it can be a hair behind.
  lie(400.004)
  const bo = await w.join('Bo')
  w.run(2, () => (real.alone = 0))
  assert.equal(real.s, 400.004, 'it rests')
  const [seen] = bo.sim.worms.list
  assert.ok(seen.out === 150 && seen.yaw === 0, 'up, and the right way round')
  assert.ok(Math.abs(length(seen) - length(real)) < 1, `${length(seen).toFixed(1)} m long`)
})
