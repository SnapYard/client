// The figure on the shelf for a working piece is what the physics does with it: a build of that mass is held, and no more.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { PARTS, def, type PartDef } from '../src/core/catalog.ts'
import { rating } from '../src/core/rating.ts'
import { Sim } from '../src/core/sim.ts'
import { placer } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { GRAVITY, PLATE } from '../src/core/units.ts'
import { pushOf } from '../src/core/vehicle/channels.ts'
import { facts, work } from '../src/ui/facts.ts'
import { drive, run } from './help.ts'
import { FLAT, launch } from './skimmers.ts'

await RAPIER.init()

const shown = PARTS.filter(d => !d.game)
const kg = (d: PartDef) => rating(d)!.amount
/** Just under what the figure says, and just over. */
const UNDER = 0.97,
  OVER = 1.03
const JACK = def('jack').h

type Body = Part['links'][number]['group']['body']
/** Makes a build weigh so much, whatever it is made of. */
function weigh(bodies: Body[], mass: number) {
  const now = bodies.reduce((s, b) => s + b.mass(), 0)
  bodies[0].setAdditionalMass(mass - now, true)
  bodies[0].recomputeMassPropertiesFromColliders()
  const got = bodies.reduce((s, b) => s + b.mass(), 0)
  assert.ok(Math.abs(got - mass) < 1e-3 * mass, `weighs ${got}, not ${mass}`)
}
/** Holds a body still where it is, the right way up, while something else settles. */
function hold(sim: Sim, body: Body, seconds: number, at: { x: number; y: number; z: number }, q = new Quaternion()) {
  run(sim, seconds, () => {
    body.setTranslation(at, true)
    body.setRotation(q, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  })
}
/** Where a build's body has to be for one of its pieces to be at a place: a body keeps the origin of where it was built. */
function bodyAt(sim: Sim, part: Part, x: number, y: number, z: number) {
  const link = part.links[0],
    is = sim.build.worldPose(link).pos,
    t = link.group.body.translation()
  return { x: t.x + x - is.x, y: t.y + y - is.y, z: t.z + z - is.z }
}
/** One piece on a deck with nobody aboard, off its jack: on top of the deck, or hung under it if that is how it is worn. */
function alone(id: string) {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6),
    d = def(id),
    x = d.w % 2 ? 0.5 : 0,
    z = d.d % 2 ? 0.5 : 0
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-8x16', 'Tan', 0, JACK, 0, 2)
  let part: Part
  try {
    part = put(id, 'Red', x, JACK + 1, z)
  } catch {
    part = put(id, 'Red', x, JACK - d.h, z + 5)
  }
  sim.build.release(part.links[0])
  return { sim, part, body: part.links[0].group.body }
}

test('every working piece has its one figure, and the shelf shows it beside the mass', () => {
  for (const d of shown) {
    const r = rating(d),
      works = !!(d.lift || d.hover || d.thrust || d.engine || d.marine === 'motor' || d.marine === 'float')
    assert.equal(!!r, works || d.marine === 'hull' || !!d.joint?.motor, d.id)
    if (!r) {
      assert.deepEqual(work(d), [], d.id)
      continue
    }
    assert.ok(r.amount > 0 && Number.isFinite(r.amount), d.id)
    const line = facts(d),
      said = work(d)[0],
      whole = r.amount < 10 ? r.amount.toFixed(1) : String(Math.round(r.amount))
    // The figure is the last thing before the mass, and the mass is still last.
    assert.equal(line.at(-2), said, d.id)
    assert.match(line.at(-1)!, / kg$/, d.id)
    if (r.does === 'power') assert.equal(said, `${Math.round(d.engine!.power / 1000)} kW`, d.id)
    else if (r.does === 'turns') assert.equal(said, `${r.amount.toFixed(1)} turns per minute`, d.id)
    else assert.equal(said, `${r.does} ${whole} kg`, d.id)
  }
  // The same newtons read the same whatever makes them.
  assert.equal(def('antigravity').lift, def('thruster').thrust)
  assert.equal(work(def('antigravity'))[0].replace('lifts', ''), work(def('thruster'))[0].replace('pushes', ''))
  assert.equal(work(def('antigravity-small'))[0], 'lifts 255 kg')
  assert.equal(work(def('engine-v8'))[0], '240 kW')
  assert.deepEqual(work(def('brick-2x4')), [])
  assert.deepEqual(work(def('seat')), [])
})

test('what lifts holds exactly its figure against gravity: a little less rises, a little more sinks', () => {
  const lifts = shown.filter(d => d.lift)
  assert.ok(lifts.length >= 4)
  for (const d of lifts) {
    assert.equal(rating(d)!.does, 'lifts')
    const speed = (share: number) => {
      const { sim, part, body } = alone(d.id),
        at = bodyAt(sim, part, 6, 30, 6)
      weigh([body], kg(d) * share)
      // With nobody aboard it is up, once it has filled.
      let waited = 0
      while (sim.vehicles.balloons.get(part.id)?.fill !== 1 && waited++ < 40) hold(sim, body, 0.5, at)
      assert.equal(sim.vehicles.balloons.get(part.id)?.fill, 1, `${d.id} is up`)
      hold(sim, body, 0.1, at)
      run(sim, 1)
      return body.linvel().y
    }
    const [light, level, heavy] = [UNDER, 1, OVER].map(speed)
    console.log(
      `  ${d.name}: ${Math.round(kg(d))} kg. After a second, ${light.toFixed(2)} m/s under it, ${level.toFixed(3)} at it, ${heavy.toFixed(2)} over it`,
    )
    assert.ok(light > 0.1, `${d.id} rises with less: ${light}`)
    assert.ok(Math.abs(level) < 0.01, `${d.id} hangs still with exactly it: ${level}`)
    assert.ok(heavy < -0.1, `${d.id} sinks with more: ${heavy}`)
  }
})

test('what pushes gives a build of its figure the pull of gravity, and a rocket on its tail holds that much up', () => {
  const pushes = shown.filter(d => d.thrust)
  assert.ok(pushes.length >= 6)
  const out = new Vector3()
  for (const d of pushes) {
    assert.equal(rating(d)!.does, 'pushes')
    // What the physics is handed for it each step.
    assert.ok(Math.abs(pushOf(d, out).length() / GRAVITY - kg(d)) < 1e-9, d.id)
  }
  /** A deck, a seat and the thruster, made to weigh `share` of its figure and held in the air until it fires. */
  const fired = (d: PartDef, share: number, nose: Quaternion, seconds: number) => {
    const sim = new Sim(RAPIER),
      put = placer(sim, 0, 0)
    sim.build.rules.breakage = false
    put('jack', 'Yellow', 0, 0, 0)
    put('plate-8x16', 'Red', 0, JACK, 0, 2)
    const seat = put('seat', 'Black', 0, JACK + 1, -3)
    try {
      put(d.id, 'White', d.w % 2 ? 0.5 : 0, JACK + 1, 8 - d.d / 2)
    } catch {
      // It is worn on the side of one aircraft, not on a deck.
      return null
    }
    sim.build.release(seat.links[0])
    const m = sim.vehicles.machineOf(seat)!,
      body = seat.links[0].group.body
    assert.equal(m.thrusters.length, 1, d.id)
    weigh(
      [...m.groups].map(g => g.body),
      kg(d) * share,
    )
    hold(sim, body, 0.2, { x: 0, y: 30, z: 0 }, nose)
    drive(sim, seat).boost = true
    run(sim, seconds, () => {
      body.setRotation(nose, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    })
    const v = body.linvel()
    return new Vector3(v.x, v.y, v.z)
  }
  const level = new Quaternion(),
    up = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2),
    tried: string[] = []
  for (const d of pushes) {
    // Level, and weighing its figure: gravity pulls it down at 9.81, and the thruster pushes it along at as much.
    const t = 0.25,
      v = fired(d, 1, level, t)
    if (!v) continue
    const gained = v
      .divideScalar(t)
      .add(new Vector3(0, GRAVITY, 0))
      .length()
    console.log(`  ${d.name}: ${Math.round(kg(d))} kg, pushed at ${gained.toFixed(2)} m/s²`)
    assert.ok(Math.abs(gained - GRAVITY) < 0.03 * GRAVITY, `${d.id} is pushed at ${gained}`)
    tried.push(d.id)
  }
  console.log(
    `  not on a deck: ${
      pushes
        .filter(d => !tried.includes(d.id))
        .map(d => d.name)
        .join(', ') || 'none'
    }`,
  )
  for (const id of ['thruster', 'thruster-small', 'propeller']) assert.ok(tried.includes(id), id)
  for (const id of ['thruster', 'thruster-small', 'propeller']) {
    const d = def(id),
      [light, heavy] = [UNDER, OVER].map(share => fired(d, share, up, 1)!.y)
    console.log(`  ${d.name} on its tail: ${light.toFixed(2)} m/s under its figure, ${heavy.toFixed(2)} over it`)
    assert.ok(light > 0.1 && heavy < -0.1, `${id}: ${light}, ${heavy}`)
  }
})

test('hover pads carry their figure at full height, and sag under more', () => {
  for (const id of ['hover-pad-small', 'hover-pad']) {
    const d = def(id),
      { ride } = d.hover!
    assert.equal(rating(d)!.does, 'carries')
    const gap = (share: number) => {
      const sim = new Sim(RAPIER, new Terrain(FLAT, []))
      sim.worms.list.length = 0
      // A pad at each corner and the seat in the middle: the load is shared out evenly, as the figure supposes.
      const put = placer(sim, 0, 0),
        size = d.w / 2
      put('jack', 'Yellow', 0, 0, 0)
      put('plate-8x16', 'Tan', 0, JACK, 0, 2)
      const pads = [-1, 1].flatMap(a => [-1, 1].map(b => put(id, 'Teal', a * (4 - size), JACK - d.h, b * (8 - size)))),
        seat = put('seat', 'Black', 0, JACK + 1, 0),
        r = launch(sim, seat)
      weigh(
        [...r.machine().groups].map(g => g.body),
        pads.length * kg(d) * share,
      )
      assert.ok(Math.abs(sim.vehicles.balance(r.machine()).weight - pads.length * kg(d) * share * GRAVITY) < 1)
      run(sim, 6)
      const gaps = pads.map(p => sim.vehicles.pads.get(p.id)!.gap)
      return gaps.reduce((a, b) => a + b, 0) / gaps.length
    }
    const [full, sagging] = [1, 1.2].map(gap)
    console.log(
      `  ${d.name}: ${Math.round(kg(d))} kg each. Rides at ${full.toFixed(2)} m of ${ride} with that, ${sagging.toFixed(2)} m with a fifth more`,
    )
    assert.ok(Math.abs(full - ride) < 0.03 * ride + 0.01, `${id} rides at ${full}`)
    assert.ok(sagging < ride * 0.8 && sagging > ride * 0.3, `${id} sags to ${sagging}`)
  }
})

test('what floats holds its figure up in the water: a little less comes up, a little more goes down', () => {
  const floats = shown.filter(d => d.marine === 'float' || d.marine === 'hull')
  assert.ok(floats.length >= 2)
  for (const d of floats) {
    assert.equal(rating(d)!.does, 'floats')
    const speed = (share: number) => {
      const { sim, part, body } = alone(d.id),
        // Out at sea and well under, where no wave reaches it, and clear of the bottom.
        deep = -2.5 - d.h * PLATE
      assert.ok(sim.terrain.heightAt(10, -300) < deep - 1, 'deep water')
      const at = bodyAt(sim, part, 10, deep, -300)
      // The deck it stands on floats too, by its own volume.
      const all = [...sim.vehicles.machineOf(part)!.parts].reduce((v, p) => v + p.def.volume, 0)
      assert.ok(all >= d.volume)
      weigh([body], (kg(d) * all * share) / d.volume)
      hold(sim, body, 0.2, at)
      // Kept level: a deck off to one side would pitch it, and a pitching hull is pressed by the water it moves through.
      run(sim, 0.5, () => {
        body.setRotation(new Quaternion(), true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      })
      return body.linvel().y
    }
    const [light, heavy] = [UNDER, OVER].map(speed)
    console.log(`  ${d.name}: ${Math.round(kg(d))} kg. ${light.toFixed(3)} m/s under it, ${heavy.toFixed(3)} over it`)
    assert.ok(light > 0.01 && heavy < -0.01, `${d.id}: ${light}, ${heavy}`)
  }
})

test('engines and motors: the power a machine has, the push of a screw and the turn of a motor are their figures', () => {
  for (const d of shown.filter(d => d.engine && !d.thrust)) {
    const sim = new Sim(RAPIER),
      put = placer(sim, 0, 0)
    put('jack', 'Yellow', 0, 0, 0)
    put('plate-8x16', 'Red', 0, JACK, 0, 2)
    const seat = put('seat', 'Black', 0, JACK + 1, -3)
    put(d.id, 'Black', d.w % 2 ? 0.5 : 0, JACK + 1, 3 + (d.d % 2 ? 0.5 : 0))
    sim.build.release(seat.links[0])
    assert.equal(rating(d)!.does, 'power')
    assert.equal(sim.vehicles.machineOf(seat)!.power, kg(d) * 1000, d.id)
  }
  // A screw is an outboard motor's push, times its own share of it.
  const outboard = def('outboard'),
    screw = def('ironclad-screw')
  assert.equal(rating(outboard)!.does, 'pushes')
  assert.ok(Math.abs(kg(screw) / kg(outboard) - screw.p!.push) < 1e-9)

  // A crane on the ground, turned by its motor.
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, -6),
    motor = def('turntable-motor')
  put('brick-4x4', 'Yellow', 0, 0, 0)
  const t = put(motor.id, 'Dark Gray', 0, 3, 0),
    at = t.links[1].pos
  const arm = sim.build.place(
    'plate-4x12',
    2,
    { pos: at.clone().add(new Vector3(0, 2 * PLATE, 0)), quat: new Quaternion() },
    t.links[1].group,
  )!
  const seat = sim.build.place(
    'seat',
    2,
    { pos: at.clone().add(new Vector3(0, 3 * PLATE, 0)), quat: new Quaternion() },
    t.links[1].group,
  )!
  drive(sim, seat).turn = 1
  run(sim, 2)
  const turns = (Math.abs(arm.links[0].group.body.angvel().y) * 60) / (2 * Math.PI)
  console.log(`  ${motor.name}: ${kg(motor).toFixed(1)} turns per minute by its figure, ${turns.toFixed(1)} measured`)
  assert.equal(rating(motor)!.does, 'turns')
  assert.ok(Math.abs(turns - kg(motor)) < 0.05 * kg(motor), `${turns}`)
})
