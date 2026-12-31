import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { colorIndex, def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { buildPlane, buildRoadster, placer } from '../src/core/starter.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { float } from '../src/core/water.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()

test('flying: takes off over the platform, holds height, stops at the edge and drops', () => {
  const sim = new Sim(RAPIER),
    c = sim.character
  run(sim, 0.3)
  const ground = c.pos.y
  assert.ok(c.takeOff())
  run(sim, 1)
  const hover = c.pos.y
  assert.ok(hover > ground + 0.4 && !c.grounded, `hovering ${hover - ground}`)
  run(sim, 3)
  assert.ok(Math.abs(c.pos.y - hover) < 0.01, 'holds its height')
  sim.input.y = 1
  run(sim, 2)
  sim.input.y = 0
  run(sim, 0.5)
  assert.ok(c.pos.y > ground + 8, 'climbs')
  sim.input.x = 1
  sim.input.run = true
  run(sim, 5)
  sim.input.x = 0
  sim.input.run = false
  assert.ok(c.flying && c.pos.x > 16 && c.pos.x < 17.5, `edge ${c.pos.x}`)
  sim.input.y = -1
  run(sim, 6)
  sim.input.y = 0
  assert.ok(c.flying && c.pos.y >= ground - 0.05, 'never goes through the ground')
  sim.input.y = 1
  run(sim, 1)
  sim.input.y = 0
  c.drop()
  run(sim, 3)
  assert.ok(c.grounded && Math.abs(c.pos.y - ground) < 0.2, 'lands')
  c.teleport(new Vector3(30, sim.terrain.heightAt(30, 0) + 0.1, 0))
  run(sim, 0.5)
  assert.equal(c.takeOff(), false)
})

test('balloons: one lifts a car, folding drops it, it hangs from where they are fixed, nobody aboard sinks', () => {
  const car = (n: number) => {
    const sim = new Sim(RAPIER)
    buildRoadster(sim, 0, 2)
    // On the rear wing, behind the middle: it hangs nose down.
    const b = sim.build,
      wing = [...b.parts.values()].find(p => p.def.id === 'plate-2x4' && p.color === colorIndex('White'))!.links[0]
    const pods = [-1, 1]
      .slice(0, n)
      .map(x =>
        b.place(
          'balloon',
          0,
          { pos: wing.pos.clone().add(new Vector3(x * STUD, PLATE, 0)), quat: new Quaternion() },
          null,
        )!,
      )
    assert.equal(b.connections(def('balloon'), pods[0].links[0], b.worldIndex, l => l.part === wing.part).length, 1)
    const seat = [...b.parts.values()].find(p => p.def.seat)!
    b.release(seat.links[0])
    run(sim, 1.5)
    return {
      sim,
      seat,
      pods,
      c: drive(sim, seat),
      m: () => sim.vehicles.machineOf(seat)!,
      y: () => seat.links[0].group.body.translation().y,
    }
  }
  for (const n of [1, 2]) {
    const { sim, seat, pods, c, m, y } = car(n),
      low = y()
    assert.equal(pods[0].up, false, 'folded with a seat aboard')
    const r = sim.vehicles.press(m(), 2)!
    assert.ok(r.up && r.lift > r.weight * 1.05, `lift ${r.lift} weight ${r.weight}`)
    run(sim, 6)
    assert.ok(y() > low + 10, `rose ${y() - low}`)
    assert.ok(y() < low + 30)
    const nose = new Vector3(0, 0, -1).applyQuaternion(
      new Quaternion().copy(seat.links[0].group.body.rotation() as Quaternion),
    ).y
    assert.ok(
      nose < -0.3 && upright(seat) > 0.3,
      `hangs from its tail, nose at ${nose.toFixed(2)}, up ${upright(seat).toFixed(2)}`,
    )
    c.throttle = 1
    c.steer = 0.5
    run(sim, 3)
    const v = seat.links[0].group.body.linvel()
    assert.ok(Math.hypot(v.x, v.z) < 1.5, 'no thrusters, no pushing')
    c.throttle = c.steer = 0
    const h = y()
    c.brake = true
    run(sim, 3)
    assert.ok(y() < h - 4, 'comes down')
    c.brake = false
    m().occupied = false
    const g = y()
    run(sim, 3)
    assert.ok(y() < g - 2, 'sinks with nobody aboard')
    m().occupied = true
    sim.vehicles.press(m(), 2)
    run(sim, 4)
    assert.ok(m().wheels.filter(w => w.contact).length >= 3 || y() < g - 8, 'falls when folded')
    assert.equal(sim.build.parts.has(pods[0].id), true)
  }
})

test('balloons: a bunch spreads out, and goes up by itself without a seat', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6)
  put('jack', 'Yellow', 0, 0, 0)
  const deck = put('plate-4x4', 'Red', 0, 9, 0)
  for (const x of [-1, 1]) for (const z of [-1, 1]) put('balloon', 'Red', x, 10, z)
  run(sim, 0.5)
  assert.equal([...sim.vehicles.balloons.values()][0].fill, 0, 'folded on the jack')
  sim.build.release(deck.links[0])
  run(sim, 8)
  assert.ok(deck.links[0].group.body.translation().y > 10)
  assert.ok(upright(deck) > 0.98)
  const at = [...sim.build.parts.values()]
    .filter(p => p.def.lift)
    .map(p => p.links[0].pos.clone().add(sim.vehicles.balloons.get(p.id)!.spread))
  for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) assert.ok(at[i].distanceTo(at[j]) > 2.2)
})

test('small balloons: four lift a car, and mix with a large one without overlapping', () => {
  const sim = new Sim(RAPIER)
  buildRoadster(sim, 0, 2)
  const b = sim.build,
    wing = [...b.parts.values()].find(p => p.def.id === 'plate-2x4' && p.color === colorIndex('White'))!.links[0],
    seat = [...b.parts.values()].find(p => p.def.seat)!
  const put = (id: string, x: number, z: number) =>
    b.place(id, 0, { pos: wing.pos.clone().add(new Vector3(x * STUD, PLATE, z * STUD)), quat: new Quaternion() }, null)!
  const small = [
      [-1.5, -0.5],
      [-1.5, 0.5],
      [-0.5, -0.5],
      [-0.5, 0.5],
    ].map(([x, z]) => put('balloon-small', x, z)),
    large = put('balloon', 1, 0)
  b.release(seat.links[0])
  run(sim, 1.5)
  drive(sim, seat)
  const y = () => seat.links[0].group.body.translation().y,
    low = y(),
    r = sim.vehicles.press(sim.vehicles.machineOf(seat)!, 4)!
  assert.ok(r.lift > r.weight, `${r.lift} ${r.weight}`)
  assert.ok(!large.up, 'large ones have their own channel')
  run(sim, 6)
  assert.ok(y() > low + 8, `rose ${y() - low}`)
  const all = [...small, large],
    mid = all.map(p =>
      p.links[0].pos
        .clone()
        .add(sim.vehicles.balloons.get(p.id)!.spread)
        .add(new Vector3(0, p.def.p!.center, 0)),
    )
  for (let i = 0; i < all.length; i++)
    for (let j = 0; j < i; j++)
      assert.ok(mid[i].distanceTo(mid[j]) > (all[i].def.p!.radius + all[j].def.p!.radius) * 0.95, `${i} ${j}`)
})
test('antigravity: cores lift what balloons do, level even under the floor, tip when one is lost, and need no room above', () => {
  for (const [core, bag] of [
    ['antigravity', 'balloon'],
    ['antigravity-small', 'balloon-small'],
  ])
    for (const k of ['lift', 'mass', 'w', 'h'] as const) assert.equal(def(core)[k], def(bag)[k])
  const make = () => {
    const sim = new Sim(RAPIER),
      b = sim.build,
      put = placer(sim, 0, 0),
      h = def('jack').h,
      jack = put('jack', 'Yellow', 0, 0, 0)
    put('plate-4x4', 'Dark Gray', 0, h, 0)
    const cores = [-1, 1].flatMap(x => [-1, 1].map(z => put('antigravity', 'Light Gray', x, h + 1, z))),
      deck = put('plate-4x4', 'Red', 0, h + 4, 0),
      seat = put('weight', 'Black', 0, h + 5, 0)
    put('weight', 'Black', 0, h + 8, 0, 0) // top heavy
    return { sim, b, jack, cores, deck, seat }
  }
  const { sim, b, cores, seat } = make()
  run(sim, 0.5)
  assert.equal(sim.vehicles.balloons.get(cores[0].id)!.fill, 0, 'off on the jack')
  b.release(seat.links[0])
  const y = () => b.worldPose(seat.links[0]).pos.y,
    y0 = y()
  run(sim, 5)
  assert.ok(y() > y0 + 6, `rose ${(y() - y0).toFixed(1)}`)
  assert.ok(upright(seat) > 0.98, `level ${upright(seat).toFixed(3)}`)
  assert.ok(![...sim.vehicles.balloons.values()].some(s => s.ball), 'nothing solid above')
  let pops = 0
  b.listeners.push(e => {
    if (e.type === 'pop') pops++
  })
  b.break(cores[0])
  run(sim, 3)
  assert.ok(upright(seat) < 0.995, `leans ${upright(seat).toFixed(3)}`)
  run(sim, 13)
  assert.equal(pops, 1, 'the lost one runs out')
})

test('what hangs from its lift is braked as it rocks: a small build by its weight, a broad one by how hard it is to stop', () => {
  const small: boolean[] = []
  for (const deck of ['brick-2x2', 'plate-4x4', 'plate-8x16']) {
    const sim = new Sim(RAPIER),
      put = placer(sim, 0, 0),
      h = def('jack').h
    put('jack', 'Yellow', 0, 0, 0)
    put(deck, 'Red', 0, h, 0)
    const link = put('antigravity', 'Light Gray', 0, h + def(deck).h, 0).links[0],
      { body } = link.group
    sim.build.release(link)
    run(sim, 6)
    const [xx, , , yy, , zz] = body.effectiveAngularInertia().elements,
      still = body.angvel(),
      mass = body.mass()
    body.setAngvel({ x: still.x + 0.2, y: still.y + 0.2, z: still.z + 0.2 }, true)
    sim.step()
    // How much of it is gone in one step, as a share each second.
    const now = body.angvel(),
      lost = (['x', 'y', 'z'] as const).map(k => (1 - (now[k] - still[k]) / 0.2) * 120),
      due = [xx, (yy * 2.5) / 3, zz].map((a, k) => Math.max((2.5 * mass) / a, k === 1 ? 0 : 4.5))
    console.log(`  ${deck}: ${lost.map(n => n.toFixed(1))} each second, about ${due.map(n => n.toFixed(1))} due`)
    small.push(due[0] > 4.5)
    // The core itself drags a little too.
    lost.forEach((n, k) => assert.ok(n > due[k] * 0.98 && n < due[k] * 1.1 + 0.5, `${deck}: ${n} of ${due[k]}`))
  }
  assert.deepEqual(small, [true, true, false])
})
test('a loose balloon bursts after a crash even when the starter flyers use cores', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6)
  put('jack', 'Yellow', 0, 0, 0)
  const deck = put('plate-4x4', 'Red', 0, 9, 0),
    pod = put('balloon', 'Red', 0, 10, 0)
  sim.build.release(deck.links[0])
  run(sim, 2)
  sim.build.break(pod)
  let pops = 0
  sim.build.listeners.push(e => {
    if (e.type === 'pop' && e.part === pod) pops++
  })
  const bag = () => sim.vehicles.balloons.get(pod.id)!
  run(sim, 14)
  assert.ok(bag().ball && bag().fill === 1)
  assert.equal(pops, 0)
  run(sim, 2)
  assert.equal(pops, 1)
  assert.equal(bag().fill, 0)
  assert.ok(!bag().ball)
})

test('the air holds back a craft without wheels too, and a lone core', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 0, 0),
    h = def('jack').h
  sim.build.rules.breakage = false
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-4x12', 'Red', 0, h, 0, 2)
  const seat = put('seat', 'Black', 0, h + 1, 0)
  put('thruster', 'White', 0, h + 1, 4)
  sim.build.release(seat.links[0])
  const body = seat.links[0].group.body
  drive(sim, seat).on = 1 << 1
  body.setTranslation({ x: 0, y: 30, z: 0 }, true)
  // Held nose up, with the rocket burning.
  run(sim, 12, () => {
    body.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  })
  const v = body.linvel().y
  console.log(`  thruster only: ${v.toFixed(0)} m/s after 12 s`)
  assert.ok(v > 60 && v < 130, `${v.toFixed(0)} m/s`)

  const other = new Sim(RAPIER),
    lay = placer(other, 6, 6)
  lay('jack', 'Yellow', 0, 0, 0)
  const core = lay('antigravity-small', 'Red', 0.5, h, 0.5)
  other.build.release(core.links[0])
  assert.ok(other.vehicles.machineOf(core)!.area < 1)
  run(other, 3)
  assert.ok(Math.abs(core.links[0].group.body.linvel().y) < 10)
})
test('the ceiling and the soft landing go by where a craft is, not where it was built', () => {
  /** Built far out, turned around, and set to land on high ground elsewhere. */
  const land = (turn: number) => {
    const sim = new Sim(RAPIER)
    sim.terrain.ensure(150, 104, 30)
    const { seat } = buildPlane(sim, 150, 104),
      m = () => sim.vehicles.machineOf(seat)!,
      [x, z] = [182.2, -34.1]
    sim.build.release(seat.links[0])
    run(sim, 1)
    drive(sim, seat)
    sim.vehicles.press(m(), 2)
    run(sim, 1.5)
    const body = seat.links[0].group.body
    body.setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, true)
    const put = (y: number) => {
      const c = body.worldCom(),
        t = body.translation()
      body.setTranslation({ x: t.x + x - c.x, y: t.y + y - c.y, z: t.z + z - c.z }, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    }
    put(80)
    run(sim, 20)
    const ceiling = body.worldCom().y
    put(sim.terrain.heightAt(x, z) + 20)
    sim.terrain.ensure(x, z, 25)
    sim.vehicles.press(m(), 2)
    let speed = 0
    for (let i = 0; i < 2400 && !m().wheels.some(w => w.contact); i++) {
      speed = body.linvel().y
      sim.step()
    }
    return { ceiling, speed }
  }
  for (const turn of [0, Math.PI]) {
    const { ceiling, speed } = land(turn)
    console.log(`  turned ${turn.toFixed(1)}: ceiling ${ceiling.toFixed(1)} m, touches down at ${speed.toFixed(2)} m/s`)
    assert.ok(Math.abs(ceiling - 94) < 1.5, `ceiling ${ceiling.toFixed(1)}`)
    assert.ok(speed < -0.7 && speed > -2, `touchdown at ${speed.toFixed(2)}`)
  }
})
test('a tilted build made far away still floats', () => {
  const sim = new Sim(RAPIER)
  sim.terrain.ensure(170, 60, 30)
  const [x, z] = [486 * STUD, 171 * STUD],
    part = placer(sim, x, z, sim.terrain.heightAt(x + STUD / 2, z + STUD / 2))('brick-1x1', 'Red', 0.5, 0, 0.5)
  sim.build.unground(part.links[0])
  const { group } = part.links[0],
    { body } = group
  body.setRotation({ x: 0, y: 0, z: -Math.sin(0.4), w: Math.cos(0.4) }, true)
  const c = body.worldCom(),
    t = body.translation()
  body.setTranslation({ x: t.x + 250 - c.x, y: t.y - c.y, z: t.z - c.z }, true)
  assert.ok(body.translation().y > 60, 'its own origin is far above the water')
  assert.ok(float(group, 0, 1 / 120, []) > 0)
})
