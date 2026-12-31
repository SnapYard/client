import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { boatKit, foundBoat, launch, mooring } from '../src/core/boatyard.ts'
import { questKeys } from '../src/core/destination.ts'
import { Quest, REACH_RING, Resident } from '../src/core/people.ts'
import { Sim } from '../src/core/sim.ts'
import { waterHeight } from '../src/core/water.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()
const boats = ['launch', 'raft', foundBoat('volcano-island', 'plans')]
/** Volcano Island and Captain Finn, as the island's file has them. */
const harbor = (s: Sim) => {
  const v = s.terrain.offshore[0],
    finn = v.spec.people![0]
  return { v, finn, home: s.terrain.piers[0], dock: v.pier!, keys: questKeys(v.spec, finn) }
}

test('every helm pivots both ways at the jetty and settles as soon as the helm is released', () => {
  const s = new Sim(RAPIER),
    pier = harbor(s).dock
  for (const boat of boats)
    for (const side of [1, -1]) {
      const at = new Vector3(pier.x, pier.y, pier.z)
      const seat = launch(s, at, boat, side === 1).parts!.find(p => p.def.seat)!
      const link = seat.links[0]
      if (boat === 'raft') s.build.release(link)
      s.character.sit(seat)
      const c = drive(s, seat)
      run(s, 1.15)
      const origin = s.build.worldPose(link).pos.clone()
      c.steer = side
      let turned = 0
      run(s, 4.2, () => {
        turned -= (link.group.body.angvel().y * side) / 120
        if (turned >= Math.PI) c.steer = 0
        assert(upright(seat) > 0.93)
      })
      run(s, 0.5)
      assert(turned >= Math.PI && turned < 1.24 * Math.PI, boat + ' turns 180 degrees without reverse')
      assert(Math.abs(link.group.body.angvel().y) < 0.14, boat + ' stops turning')
      assert(origin.distanceTo(s.build.worldPose(link).pos) < 2.7, boat + ' stays in its berth')
      s.character.stand()
      s.build.clear()
    }
})

test('hard over at full speed makes a compact U-turn, keeps the bow moving and stays upright', () => {
  const s = new Sim(RAPIER)
  for (const boat of boats) {
    const { plan, base } = mooring(harbor(s).home, boatKit(s, boat)!)
    base.set(10, base.y, -442)
    const seat = s.build.stamp(plan, base).find(p => p.def.seat)!,
      link = seat.links[0]
    s.build.release(link)
    s.character.sit(seat)
    const c = drive(s, seat)
    run(s, 1.15)
    c.throttle = 1
    run(s, 7)
    const origin = s.build.worldPose(link).pos.clone()
    assert(s.vehicles.machineOf(seat)!.speed > 13)
    c.steer = 1
    let turned = 0,
      diameter = Infinity,
      low = 1,
      minSpeed = Infinity
    run(s, 5, () => {
      turned -= link.group.body.angvel().y / 120
      low = Math.min(low, upright(seat))
      minSpeed = Math.min(minSpeed, s.vehicles.machineOf(seat)!.speed)
      if (turned >= Math.PI && !Number.isFinite(diameter)) diameter = s.build.worldPose(link).pos.distanceTo(origin)
    })
    assert(diameter < 36 && low > 0.89 && minSpeed > 3, boat + ' makes a U-turn without stalling or rolling')
    s.character.stand()
    s.build.clear()
  }
})

test('no powered pivot with a dry or missing outboard', () => {
  const s = new Sim(RAPIER),
    dock = harbor(s).dock
  for (const dry of [true, false]) {
    const { plan, base } = mooring(dock, boatKit(s, 'raft')!)
    if (dry) base.y += 22
    const parts = s.build.stamp(plan, base)
    const seat = parts.find(p => p.def.seat)!,
      link = seat.links[0]
    s.build.release(link)
    if (!dry) s.build.remove(parts.find(p => p.def.marine === 'motor')!)
    const c = drive(s, seat)
    c.steer = 1
    let yaw = 0
    run(s, dry ? 0.6 : 2, () => {
      yaw += link.group.body.angvel().y / 120
    })
    assert(Math.abs(yaw) < 0.09)
    s.build.clear()
  }
})

test('a long drop becomes treading, a crawl, a faster stroke and a dry landing', () => {
  const s = new Sim(RAPIER),
    c = s.character
  c.teleport(new Vector3(253, 59, 237))
  const depth = () => waterHeight(c.pos.x, c.pos.z, s.time, s.terrain.roofs) - c.pos.y
  let max = 0
  run(s, 5, () => {
    max = Math.max(max, depth())
  })
  assert(max < 1.12 && c.swimming && !c.grounded, 'no sinking below the surface even after a high fall')
  run(s, 8, () => assert(Math.abs(depth() - 1.01) < 0.045))
  s.input.x = 1
  run(s, 1.25)
  assert(Math.abs(c.vel.x - 3.35) < 0.06)
  for (const key of ['run', 'jump'] as const) {
    s.input[key] = true
    run(s, 2.5, () => assert(c.swimming && Math.abs(depth() - 0.8) < 0.08))
    assert(c.vel.x > 4.55)
    s.input[key] = false
    run(s, 1)
  }
  s.input.x = 0
  run(s, 2)
  assert(Math.abs(depth() - 1.01) < 0.04)
  const p = harbor(s).home
  c.teleport(new Vector3(p.x, p.y + 0.12, p.z))
  assert(!c.swimming)
  run(s, 0.65)
  assert(c.grounded && !c.swimming)
})

test('swimming into a low bank carries the swimmer onto dry land without needing jump', () => {
  const s = new Sim(RAPIER),
    v = harbor(s).v,
    c = s.character
  // The block steps on the east coasts use separate terrain meshes.
  for (const [x, z] of [
    [204, 0],
    // South of the forge, whose water gate is where the coast used to be at the island's middle.
    [v.x + 89.5, v.z + 30],
  ]) {
    s.terrain.ensure(x, z, 28)
    c.teleport(new Vector3(x, 0.67, z))
    s.input.x = 0
    run(s, 1.2)
    assert(c.swimming)
    s.input.x = -1
    let ashore = false
    for (let i = 0; i < 8 * 120; ++i) {
      const previous = c.pos.y
      s.step()
      assert(c.pos.y - previous < 0.36, 'climbs using the character controller')
      if (c.grounded && !c.swimming && c.pos.y > 0) {
        ashore = true
        break
      }
    }
    assert(ashore, 'can walk onto the bank at ' + x)
  }
})

test('Finn patrols the beach, waves to an arrival, waits and resumes his walk', () => {
  const s = new Sim(RAPIER),
    { v, finn, dock } = harbor(s),
    c = s.character,
    k = new Resident(v, finn),
    first = k.body.pos.clone()
  c.teleport(new Vector3(dock.x, 1.4, dock.z))
  let distance = 0
  const steps = (n: number, talk = false) => {
    for (let i = 0; i < n * 60; i++) {
      k.update(c, 1 / 60, talk)
      distance = Math.max(distance, k.body.pos.distanceTo(first))
      const { x, y, z } = k.body.pos
      assert(Math.abs(y - v.height(x, z)) < 0.07, 'feet on the walkable beach')
    }
  }
  steps(13)
  assert(distance > 6 && !k.close(c))
  c.pos.set(first.x - 6, 1.4, first.z)
  steps(4)
  assert(k.body.pos.distanceTo(first) < 0.7)
  c.pos.x = first.x - 2.4
  steps(1, true)
  assert(k.close(c) && k.body.vel.length() < 0.02)
  c.pos.x = first.x - 21
  steps(7)
  assert(!k.close(c) && k.body.pos.distanceTo(first) > 2)
  c.pos.x = k.body.pos.x - 6
  steps(0.5)
  assert(k.waving > 0.3)
})

test('Light the way is personal, resumable, once per light and accepts boat and swimming passes in any order', () => {
  const s = new Sim(RAPIER),
    { v, finn, keys } = harbor(s),
    c = s.character
  const a = new Quest(v, finn),
    b = new Quest(v, finn)
  const [near, far, last] = a.rings
  const here = (light: typeof near, y = 0.4) => c.pos.set(light.x, y, light.z)
  here(far)
  assert(!a.pass(c, true) && !a.collect())
  assert(a.accept() && !a.accept() && a.state === 'helping')
  assert(!a.pass(c, false), 'cannot run across a bridge')
  c.flying = true
  assert(!a.pass(c, true))
  c.flying = false
  here(far, 12)
  assert(!a.pass(c, true))
  here(far)
  assert.equal(a.pass(c, true), far)
  assert(!a.pass(c, true) && a.count === 1 && !a.collect())
  assert.equal(b.state, 'offer')
  assert.equal(b.count, 0)

  const resumed = new Quest(v, finn, key => key === keys.taken || key === keys.ring(far.n))
  assert.equal(resumed.count, 1)
  c.swimming = true
  here(last)
  c.pos.x -= 12
  assert(!resumed.pass(c, false))
  c.pos.x += 24
  assert(!resumed.pass(c, false), 'no teleports across a ring')
  c.pos.x = last.x - 4
  c.pos.z += REACH_RING - 0.25
  assert(!resumed.pass(c, false))
  c.pos.x += 8
  assert.equal(resumed.pass(c, false)?.n, last.n, 'grazed the ring between frames')
  assert.equal(resumed.nearest(c.pos)?.n, near.n)
  here(near)
  assert.equal(resumed.pass(c, false)?.n, near.n)
  assert.equal(resumed.state, 'ready')
  assert(resumed.collect() && !resumed.collect())
  assert.equal(new Quest(v, finn, key => key === keys.reward).state, 'done')
  assert.deepEqual(
    [keys.taken, keys.ring(2), keys.reward],
    ['volcano-island/finn/taken', 'volcano-island/finn/ring2', 'volcano-island/finn/reward'],
  )
})
