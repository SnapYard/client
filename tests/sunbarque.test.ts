// The Sunbarque: the barge whose plans are in the temple's vault. It has to be worth the ride out there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { assemble, boatKit, foundBoat } from '../src/core/boatyard.ts'
import type { Part } from '../src/core/build.ts'
import { clash, spotOf } from '../src/core/build/shapes.ts'
import { checkDestination, DESTINATIONS } from '../src/core/destination.ts'
import { isKit, Plan, tidyKit, type KitBuild } from '../src/core/kit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STUD } from '../src/core/units.ts'
import { channelOf } from '../src/core/vehicle.ts'
import { run } from './help.ts'
import { carry, FLAT, lanes, launch, steer, type Ride } from './skimmers.ts'

await RAPIER.init()
const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!,
  { name, pieces } = temple.finds!.find(f => f.id === 'plans')!.build!,
  FOUND = boatKit(new Sim(RAPIER, new Terrain('desert')), foundBoat('sunstone-temple', 'plans'))!
/** W, turn left, turn right. Nothing fires forwards, so S brakes and then backs up. */
const KEYS = { w: [1], a: [2], s: [], d: [3] }

const calm = (terrain: Terrain) => {
  const sim = new Sim(RAPIER, terrain)
  sim.worms.list.length = 0 // they come up wherever they like
  return sim
}
const flat = () => calm(new Terrain(FLAT, [])),
  dunes = () => calm(new Terrain('desert'))

/** Stands it up on its jack as My builds does, from the plans that were found. */
function stamped(sim: Sim, kit: KitBuild = FOUND) {
  const plan = new Plan(kit, 0),
    at = new Vector3(0, plan.rest((x, z) => sim.terrain.heightAt(x, z), 0, 0).y, 0)
  assert.equal(sim.build.blocked(plan, at), false)
  return sim.build.stamp(plan, at)
}
/** Takes the jack away and gets in. */
function board(sim: Sim, kit?: KitBuild) {
  const parts = stamped(sim, kit),
    r = launch(
      sim,
      parts.find(p => p.def.seat)!,
    )
  sim.build.remove(
    parts.find(p => p.def.jack)!,
    false,
  )
  return r
}
/** The same somewhere else, up and waiting. */
function ready(sim: Sim, x = 60, z = 235, yaw = 0) {
  const r = board(sim)
  carry(r, x, z, yaw)
  run(sim, 2.5)
  r.hit.most = 0
  return r
}
/** Runs it and says how far it leaned and how far around it went, in degrees. */
function watch(r: Ride, seconds: number, each?: (turned: number, t: number) => void) {
  let was = r.now().yaw
  const w = { tilt: 0, turned: 0 }
  run(r.sim, seconds, t => {
    const s = r.now()
    w.turned += ((s.yaw - was + 540) % 360) - 180
    was = s.yaw
    w.tilt = Math.max(w.tilt, s.tilt)
    each?.(w.turned, t)
  })
  return w
}
const whole = (r: Ride, why: string) => {
  assert.deepEqual(r.lost, [], `${why}: nothing broke off`)
  assert.equal(r.sim.character.seat, r.seat, `${why}: the pilot is still aboard`)
}
const say = (what: string, o: Record<string, number>) =>
  console.log(
    `  ${what}: ${Object.entries(o)
      .map(([k, v]) => `${k} ${v.toFixed(2)}`)
      .join(', ')}`,
  )

test('the plans stand up piece by piece, and the destination checker takes them', () => {
  assert.equal(name, 'Sunbarque')
  const sim = flat(),
    parts = assemble(sim, pieces),
    count = (f: (p: Part) => unknown) => parts.filter(f).length
  assert.ok(parts[0].def.jack)
  assert.deepEqual([count(p => p.def.jack), count(p => p.def.seat)], [1, 1])
  assert.equal(new Set([...sim.build.mechanism(parts[0].links[0])].map(l => l.part)).size, pieces.length, 'all one')
  const spots = parts.map(p => spotOf(p.def, p.links[0]))
  spots.forEach((a, i) =>
    spots.slice(i + 1).forEach((b, k) => {
      assert.ok(!clash(sim.build, a, b), `${pieces[i]} is inside ${pieces[i + 1 + k]}`)
    }),
  )
  for (const [id, color, x, y, z] of pieces)
    assert.ok(
      pieces.some(p => p[0] === id && p[1] === color && p[2] === -x && p[3] === y && p[4] === z),
      `nothing opposite ${id} at ${x}, ${y}, ${z}`,
    )
  for (const p of parts) assert.equal(!!p.channel, !!p.def.thrust, `${p.def.id} has a channel`)
  assert.deepEqual(checkDestination(temple), [])
})

test('let down from its jack and sat in, it lifts itself, rides level and answers W at once', () => {
  const sim = flat(),
    parts = stamped(sim),
    seat = parts.find(p => p.def.seat)!,
    r = launch(sim, seat, false)
  sim.build.remove(
    parts.find(p => p.def.jack)!,
    false,
  )
  run(sim, 3)
  assert.ok(Math.max(...r.gaps([...r.machine().pads])) < 0.03, 'it waits on the ground')
  assert.deepEqual(r.lost, [], 'nothing comes off in the drop from the jack')
  sim.character.sit(seat)
  r.machine().occupied = true
  run(sim, 3)
  const m = r.machine(),
    { mass, com } = { mass: r.body().mass(), com: r.body().localCom() },
    s = r.now()
  say('at rest', { mass, 'weight aft of the middle, studs': com.z / STUD, tilt: s.tilt, speed: s.speed })
  assert.ok(mass > 900 && mass < 1500 && Math.abs(com.x) < 0.01)
  assert.ok(m.pads.every(p => p.up === true && channelOf(p) === 7) && m.hovering && m.aloft)
  for (const g of r.gaps([...m.pads])) assert.ok(Math.abs(g - 0.65) < 0.02, `rides at ${g.toFixed(2)}`)
  assert.ok(s.tilt < 0.2 && s.speed < 0.01)
  assert.deepEqual(sim.vehicles.flyKeys(m), KEYS)

  // Down again, and this time W is held from the moment of sitting down.
  sim.vehicles.vacate(m)
  run(sim, 4)
  r.machine().occupied = true
  r.c.throttle = 1
  run(sim, 1)
  say('a second after sitting down with W held', { speed: r.now().speed, tilt: r.now().tilt })
  assert.ok(r.now().speed > 8 && r.now().tilt < 3)
  whole(r, 'setting off')
})

test('W takes it straight ahead to 25 to 35 m/s', () => {
  const r = ready(flat()),
    from = r.now()
  r.c.throttle = 1
  const w = watch(r, 7),
    s = r.now()
  say('flat out', { speed: s.speed, aside: Math.abs(s.x - from.x), tilt: w.tilt })
  assert.ok(s.speed > 25 && s.speed < 35 && Math.abs(s.x - from.x) < 1 && w.tilt < 3)
  whole(r, 'at speed')
})

test('S and Space stop it, and S then backs it up gently', () => {
  for (const key of ['S', 'Space'] as const) {
    const r = ready(flat())
    r.c.throttle = 1
    run(r.sim, 6)
    const from = r.now()
    if (key === 'S') r.c.throttle = -1
    else Object.assign(r.c, { throttle: 0, brake: true })
    let seconds = 0,
      tilt = 0
    while (r.machine().speed > 0.3 && seconds < 10) {
      tilt = Math.max(tilt, watch(r, 0.1).tilt)
      seconds += 0.1
    }
    const meters = from.z - r.now().z
    run(r.sim, 3)
    const after = r.machine().speed
    say(`${key} from ${from.speed.toFixed(0)} m/s`, { seconds, meters, tilt, after })
    assert.ok(seconds < 5 && meters < 50 && tilt < 3)
    if (key === 'S') assert.ok(after < -1.5 && after > -3.2, 'backs up')
    else assert.ok(Math.abs(after) < 0.05, 'stands')
    r.ease()
    run(r.sim, 3)
    assert.ok(r.now().speed < 0.05)
    whole(r, key)
  }
})

test('it comes around a quarter turn in two and a half seconds, standing or at speed, and hardly leans', () => {
  for (const go of [0, 1])
    for (const way of [-1, 1]) {
      const r = ready(flat())
      r.c.throttle = go
      run(r.sim, go * 6)
      let quarter = 0,
        rate = 0
      r.c.steer = way
      const w = watch(r, 5, (turned, t) => {
        if (!quarter && Math.abs(turned) >= 90) quarter = t
        rate = Math.max(rate, Math.abs(r.body().angvel().y) * 57.3)
      })
      const late = Math.abs(r.body().angvel().y) * 57.3
      r.c.steer = 0
      const on = Math.abs(watch(r, 2).turned)
      say(`${go ? 'with W' : 'standing'}, ${way < 0 ? 'left' : 'right'}`, { quarter, rate, on, tilt: w.tilt })
      assert.ok(quarter > 0 && quarter < 2.6 && Math.sign(w.turned) === -way)
      assert.ok(late > 45 && rate < 90, 'a steady rate, and no spinning out')
      assert.ok(w.tilt < 12 && on < 30, `leans ${w.tilt.toFixed(1)}, turns on by ${on.toFixed(0)}`)
      assert.ok(Math.abs(r.body().angvel().y) < 0.05)
      whole(r, 'turning')
    }
})

test('left alone with its pilot aboard, it stays put on a slope', () => {
  // Dunes of about 5, 10 and 15 degrees at the middle. `hover-hold.test.ts` has even slopes.
  for (const [x, z] of [
    [164, 362],
    [-438, 383],
    [304, 341],
  ]) {
    const r = ready(dunes(), x, z, 0.6)
    run(r.sim, 2)
    const from = r.now()
    run(r.sim, 10)
    const s = r.now(),
      crept = Math.hypot(s.x - from.x, s.z - from.z)
    r.c.throttle = 1
    run(r.sim, 1)
    say(`on the dune at ${x}, ${z}`, { tilt: s.tilt, crept, 'a second later': r.now().speed })
    assert.ok(crept < 0.05 && r.now().speed > 9)
    whole(r, 'on a slope')
  }
})

/**
 * On sixty lanes picked at random it brushed one bank with a pad. On the 48 steepest of 576 it lost nothing on the way,
 * and the skirts around its pads never touched the sand. These keep watch.
 */
test('W and nothing else takes it over the dunes, upright and whole', () => {
  const all = lanes({ terrain: new Terrain('desert') }, 20, 300, true),
    some = [...all].sort((a, b) => b.steep - a.steep).slice(0, 5)
  for (const l of some) {
    const r = ready(dunes(), l.x, l.z, l.yaw),
      from = r.now()
    let far = 0,
      tilt = 0,
      seconds = 0,
      low = 9
    r.c.throttle = 1
    while (far < 300 && seconds < 20) {
      r.sim.step()
      const s = r.now()
      far = Math.hypot(s.x - from.x, s.z - from.z)
      tilt = Math.max(tilt, s.tilt)
      low = Math.min(low, ...r.gaps([...r.machine().pads]))
      seconds += 1 / 120
    }
    say(`from ${l.x.toFixed(0)}, ${l.z.toFixed(0)}`, { steep: l.steep, speed: far / seconds, tilt, low })
    assert.ok(far >= 300 && far / seconds > 22 && tilt < 35 && low > 0.1)
    assert.ok(r.hit.most < 500, 'the hull keeps clear of the sand, but for a brush')
    whole(r, 'over the dunes')
  }
})

test('weaving at full speed over the dunes, it keeps upright and goes where it is pointed', () => {
  const [l] = lanes({ terrain: new Terrain('desert') }, 1, 300, true, 5),
    r = ready(dunes(), l.x, l.z, l.yaw)
  let tilt = 0
  for (let k = 0; k < 4; k++) {
    const to = l.yaw + (k % 2 ? -0.7 : 0.7)
    run(r.sim, 2.5, () => {
      steer(r, to, 99)
      tilt = Math.max(tilt, r.now().tilt)
    })
    const off = ((r.now().yaw - (to * 180) / Math.PI + 900) % 360) - 180
    assert.ok(Math.abs(off) < 20, `${off.toFixed(0)} degrees off`)
  }
  say('weaving', { speed: r.now().speed, tilt })
  assert.ok(tilt < 35 && r.now().speed > 15)
  whole(r, 'weaving')
})

test('it packs into My builds with its wiring, and goes the same', () => {
  assert.equal(FOUND.parts.length, pieces.length)
  // What the player saves after a drive.
  const first = flat(),
    parts = stamped(first)
  run(first, 0.1)
  for (const k of [FOUND, first.build.pack(parts.find(p => p.def.seat)!.links[0])!]) {
    const kit = tidyKit(JSON.parse(JSON.stringify(k)) as KitBuild)
    assert.ok(isKit({ ...kit, id: 'x', name, at: 0 }))
    assert.deepEqual([kit.parts.length, kit.edges.length], [pieces.length, FOUND.edges.length])
    assert.equal(kit.parts.filter(p => p.channel).length, pieces.filter(p => p[6]).length)
    const r = board(flat(), kit)
    run(r.sim, 2)
    assert.deepEqual(r.sim.vehicles.flyKeys(r.machine()), KEYS)
    r.c.throttle = 1
    assert.ok(watch(r, 1.5).tilt < 3 && r.now().speed > 14)
    whole(r, 'from the shelf')
  }
})

test('beside its hull the throne is in reach, and getting out puts you on the ground', () => {
  const r = ready(flat())
  r.sim.vehicles.vacate(r.machine())
  r.sim.character.stand()
  run(r.sim, 4)
  const { pos } = r.sim.character,
    throne = r.sim.build.worldPose(r.seat.links[0]).pos,
    high = pos.y - r.sim.terrain.heightAt(pos.x, pos.z)
  say('on the ground', { high, reach: pos.distanceTo(throne) })
  // F finds a seat within 3.2 m.
  assert.ok(high < 0.1 && pos.distanceTo(throne) < 2.8)
  assert.deepEqual(r.lost, [])
})
