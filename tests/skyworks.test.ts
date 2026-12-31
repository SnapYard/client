// Kestrel Rock: the way up from the quay, the great shutter and the hoist that raises it, and the way out for wings.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Euler, Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { blocksOf } from '../src/core/models.ts'
import { stock } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STEP } from '../src/core/units.ts'
import { roomAt } from '../src/core/terrain/rooms.ts'
import { me } from './dock.ts'
import { drive, run } from './help.ts'
import { lay, pull, RAISES, SHUTTER, TILTS } from './rigs.ts'

await RAPIER.init()
const rock = DESTINATIONS.find(d => d.id === 'kestrel-rock')!,
  FLOOR = 5.74

/** The rock alone in the sea off Green Isle, and somebody who walks to places on it, in the destination's own meters. */
function visit() {
  const s = new Sim(RAPIER, new Terrain('island', [rock])),
    [ax, az] = rock.at,
    c = s.character
  stock(s)
  const stand = (x: number, y: number, z: number) => {
    s.terrain.ensure(ax + x, az + z, 60)
    c.teleport(new Vector3(ax + x, y + 0.2, az + z))
    run(s, 0.5, () => Object.assign(s.input, { x: 0, z: 0 }))
  }
  /** Whether they get there. */
  const go = (x: number, z: number, seconds = 14) => {
    for (let i = 0; i < 120 * seconds; i++) {
      const dx = ax + x - c.pos.x,
        dz = az + z - c.pos.z,
        d = Math.hypot(dx, dz)
      if (d < 0.3) return true
      Object.assign(s.input, { x: dx / d, z: dz / d })
      s.step()
    }
    return false
  }
  return { s, c, stand, go }
}
/** Hangs lift on the shutter's rail and pulls its lever: what raises it, or what tips it where `wrong` says so. */
function raise(s: Sim, wrong = false) {
  assert.deepEqual(lay(s, SHUTTER, wrong ? TILTS : RAISES), ['', '', ''])
  assert.equal(pull(s, SHUTTER), '')
}

test('from the quay somebody walks up under the arch, over the terrace and into the hall as far as the shutter', () => {
  const { c, stand, go } = visit()
  stand(-52, 1.12, 0)
  for (const [x, z] of [
    [-43, 0],
    [-31, 0],
    [-17, 0],
    [-8, 3],
    [8, 3],
    [10.5, -12],
    [10.5, -34],
  ])
    assert.ok(go(x, z), `stopped before ${[x, z]}`)
  assert.ok(Math.abs(c.pos.y - FLOOR) < 0.1, `on the hall's floor, at ${c.pos.y.toFixed(2)} m`)
  assert.ok(!go(10.5, -73, 6), 'the shutter is shut')
})

test('the lever raises the shutter when the lift on its rail is enough and sits over its weight, and only then', () => {
  const wrong = visit(),
    shutter = (s: Sim) => s.puzzles.of(SHUTTER)!
  raise(wrong.s, true)
  run(wrong.s, 16)
  assert.ok(!shutter(wrong.s).solved)
  assert.equal(wrong.s.terrain.doors[0].open, 0)
  const { s, c, stand, go } = visit()
  raise(s)
  assert.ok(shutter(s).solved)
  run(s, 16)
  assert.equal(s.terrain.doors[0].open, 1)
  stand(10.5, FLOOR, -50)
  assert.ok(go(10.5, -71), 'under the raised shutter and onto the turntable')
  assert.ok(Math.abs(c.pos.y - FLOOR) < 0.15, `at ${c.pos.y.toFixed(2)} m`)
})

/** Every slope of planks up the rock, from its lower end to its upper one in the destination's own meters, out of the solids. */
function planks() {
  const out: { from: Vector3; to: Vector3 }[] = []
  for (const site of rock.sites!)
    for (const [x, y, z, long, thick, half, turn, tilt] of blocksOf(site.kind)) {
      if (turn === undefined || Math.abs(half - 0.75) > 0.002 || thick > 0.13 || Math.abs(tilt!) < 1) continue
      const way = new Vector3(long, 0, 0).applyEuler(
          new Euler(0, (turn * Math.PI) / 180, (tilt! * Math.PI) / 180, 'YZX'),
        ),
        top = new Vector3(site.x + x, y + thick, site.z + z)
      out.push({ from: top.clone().sub(way), to: top.add(way) })
    }
  return out
}
/** The way over them from a place, on and on to whatever begins next to where the last one ended. */
function wayUp(all: ReturnType<typeof planks>, at: Vector3) {
  const way: Vector3[] = []
  for (let along = new Vector3(); ;) {
    const next = all.toSorted((a, b) => a.from.distanceTo(at) - b.from.distanceTo(at))[0]
    if (!next || next.from.distanceTo(at) > 3.2) return way
    all.splice(all.indexOf(next), 1)
    // Where it turns back beside itself, on over the landing first, clear of the end of the rail between the two.
    if (way.length && Math.hypot(next.from.x - at.x, next.from.z - at.z) > 1.5)
      way.push(at.clone().add(along), next.from.clone().add(along))
    way.push(next.from, next.to)
    along = next.to.clone().sub(next.from).setY(0).setLength(0.9)
    at = next.to
  }
}

test('the riggers\u2019 way holds whoever walks it, from the steps to the lookout under the lamp and to the one over the arch', () => {
  const { s, c, stand } = visit(),
    [ax, az] = rock.at,
    all = planks(),
    path = new Vector3(-31.5, 3.6, -1.5),
    up = [path, ...wayUp(all, new Vector3(-30.2, 3.5, -3.3))],
    over = wayUp(all, new Vector3(-28.3, 15.5, -13.4))
  assert.ok(
    up.at(-1)!.y > 60 && over.at(-1)!.y > 20 && all.length === 0,
    `${up.length}, ${over.length}, ${all.length} left`,
  )
  assert.ok(up[1].distanceTo(path) < 3, 'it begins at the steps')
  for (const way of [up, over, up.toReversed(), over.toReversed()])
    for (const fast of [false, true]) {
      stand(way[0].x, way[0].y + 0.3, way[0].z)
      s.input.run = fast
      for (const p of way.slice(1)) {
        s.terrain.ensure(ax + p.x, az + p.z, 30)
        let steps = 0
        for (let far = 9; far > 0.4 && steps < 600; steps++) {
          const [x, z] = [ax + p.x - c.pos.x, az + p.z - c.pos.z]
          far = Math.hypot(x, z)
          Object.assign(s.input, { x: x / far, z: z / far })
          s.step()
        }
        const place = `${p.toArray().map(v => v.toFixed(1))}, at ${c.pos.y.toFixed(1)}`
        assert.ok(steps < 600 && Math.abs(c.pos.y - p.y) < 0.4, `did not come to ${place}`)
      }
      Object.assign(s.input, { x: 0, z: 0, run: false })
    }
})

/** Whether anything but the character is solid in a box, given by its middle and half its sides, in the destination's own meters. */
function blocked(s: Sim, x: number, y: number, z: number, hx: number, hy: number, hz: number) {
  const [ax, az] = rock.at
  const hit = s.physics.intersectionWithShape(
    { x: ax + x, y, z: az + z },
    { x: 0, y: 0, z: 0, w: 1 },
    new RAPIER.Cuboid(hx, hy, hz),
    undefined,
    undefined,
    s.character.collider,
  )
  return hit !== null
}
const TURN = [10.5, -72.4] as const // the middle of the turntable
const RUNWAY = rock.land.forms.find(f => f.name === 'runway')! as { z: number; rz: number }

test('a way twenty and a half meters wide and eight high goes from the turntable to the end of the runway, on one level', () => {
  const { s, stand } = visit()
  raise(s)
  run(s, 16)
  const [ax, az] = rock.at,
    end = RUNWAY.z + RUNWAY.rz
  for (let z = TURN[1]; z < end; z += 1) {
    if (Math.round(z - TURN[1]) % 16 === 0) stand(TURN[0], 7, z)
    s.terrain.ensure(ax + TURN[0], az + z, 60)
    s.step()
    // From a finger's width over the floor to eight meters.
    assert.ok(!blocked(s, TURN[0], FLOOR + 4.03, z, 10.25, 3.97, 0.5), `something solid at ${z.toFixed(1)}`)
    // And the floor itself, under each wing, each skid and the middle.
    for (const x of [-10, -5, -1.5, 0, 1.5, 5, 10]) {
      const ray = new RAPIER.Ray({ x: ax + TURN[0] + x, y: FLOOR + 1, z: az + z }, { x: 0, y: -1, z: 0 }),
        hit = s.physics.castRay(ray, 3, true, undefined, undefined, s.character.collider)
      assert.ok(hit, `no floor at ${[x, z]}`)
      const y = FLOOR + 1 - hit.timeOfImpact
      assert.ok(Math.abs(y - FLOOR) < 0.03, `the floor is at ${y.toFixed(3)} m at ${[x, z]}`)
    }
  }
})

test('the turntable is flat, and an aircraft of 15.4 by 13.65 meters stands on it with a stride of room all round', () => {
  const { s, stand } = visit(),
    [ax, az] = rock.at
  stand(TURN[0], FLOOR, TURN[1])
  run(s, 0.2)
  assert.ok(
    !blocked(s, TURN[0], FLOOR + 2.53, TURN[1], 7.7 + 1.5, 2.47, 13.65 / 2 + 1.5),
    'something stands where the aircraft does',
  )
  for (let x = -8.4; x <= 8.4; x += 1.2)
    for (let z = -8.4; z <= 8.4; z += 1.2) {
      if (Math.hypot(x, z) > 8.5) continue
      const ray = new RAPIER.Ray({ x: ax + TURN[0] + x, y: FLOOR + 1, z: az + TURN[1] + z }, { x: 0, y: -1, z: 0 }),
        hit = s.physics.castRay(ray, 3, true, undefined, undefined, s.character.collider)
      assert.ok(hit && Math.abs(1 - hit.timeOfImpact) < 0.005, `not flat at ${[x, z]}`)
    }
})

/** The Windhover on the turntable, the shutter up or not, and somebody at her nose. */
function hangar(solved: boolean) {
  const v = visit(),
    { s, stand } = v,
    KEY = 'kestrel-rock/windhover'
  s.berths.want(0, KEY, true)
  if (solved) {
    raise(s)
    run(s, 16)
  }
  stand(TURN[0], FLOOR, TURN[1] + 9)
  run(s, 3)
  return { ...v, KEY }
}

test('the Windhover stands on the turntable behind the shutter, and cannot be had until the shutter is up', () => {
  const { s, KEY } = hangar(false),
    ship = s.berths.of(KEY)!.ship!,
    [ax, az] = rock.at
  assert.equal(ship.length, 33, 'all of her but the jack')
  const mid = ship.reduce((m, p) => m.add(s.build.worldPose(p.links[0]).pos), new Vector3()).divideScalar(ship.length)
  assert.ok(Math.hypot(mid.x - ax - TURN[0], mid.z - az - TURN[1]) < 2.5, 'in the middle of the turntable')
  const seat = ship.find(p => p.def.seat)!,
    fore = new Vector3(0, 0, -1).applyQuaternion(s.build.worldPose(seat.links[0]).quat)
  assert.ok(fore.z > 0.999, 'her nose to the shutter')
  assert.equal(act(s, me(s), { do: 'take', find: KEY }).why, 'Windhover is still locked in')
})

test('2 where she stands is refused under the dome: she stays on her skids with every piece, and is told why', () => {
  const { s, KEY } = hangar(true),
    parts = act(s, me(s), { do: 'take', find: KEY }).parts!,
    seat = parts.find(p => p.def.seat)!,
    lost: string[] = []
  s.build.listeners.push(e => e.type === 'break' && lost.push(e.part.def.id))
  s.character.sit(seat)
  drive(s, seat)
  run(s, 2)
  const m = s.vehicles.machineOf(seat)!,
    high = () => seat.links[0].group.body.worldCom().y,
    low = high(),
    key = (n: number | null) => act(s, me(s), { do: 'press', seat: seat.id, n }).why,
    on = () => m.balloons.filter(p => p.up).length
  assert.ok(roomAt(s.terrain.rooms, s.build.worldPose(seat.links[0]).pos)?.room.key.endsWith('/turntable'))
  const soft = on()
  assert.ok(soft > 0 && soft < m.balloons.length, 'her soft landing is on, and the rest of her lift is not')
  assert.equal(key(2), 'A roof is overhead')
  assert.equal(on(), soft, 'nothing was switched')
  run(s, 4)
  assert.ok(Math.abs(high() - low) < 0.02, `she moved ${(high() - low).toFixed(3)} m`)
  // The key for all of her lift at once first switches off what is on, and then it is refused as well.
  assert.deepEqual([key(null), on(), key(null), on()], ['', 0, 'A roof is overhead', 0])
  run(s, 4)
  assert.ok(Math.abs(high() - low) < 0.05, `she moved ${(high() - low).toFixed(3)} m`)
  assert.deepEqual([lost, m.parts.size], [[], 33])
  // What cannot carry her is hers to switch as she likes.
  assert.deepEqual([key(4), on(), key(4), on(), key(4), on()], ['', soft, '', 0, '', soft])
  // And in the hall beyond the shutter it is the same.
  for (const g of m.groups) {
    const t = g.body.translation()
    g.body.setTranslation({ x: t.x, y: t.y, z: t.z + 30 }, true)
  }
  assert.ok(roomAt(s.terrain.rooms, s.build.worldPose(seat.links[0]).pos)?.room.key.endsWith('/hall'))
  assert.equal(key(2), 'A roof is overhead')
})

test('taken, W alone takes her out under the shutter and down the hall to the runway, whole, and 2 lifts her off there', () => {
  for (const tilt of [0, 1.5, -1.5]) {
    const { s, KEY } = hangar(true),
      [ax, az] = rock.at,
      done = act(s, me(s), { do: 'take', find: KEY })
    assert.equal(done.why, '')
    const parts = done.parts!,
      seat = parts.find(p => p.def.seat)!,
      lost: string[] = []
    let hit = 0
    s.build.listeners.push(e => {
      if (e.type === 'break') lost.push(e.part.def.id)
      if (e.type === 'impact') hit = Math.max(hit, e.impulse)
    })
    s.character.sit(seat)
    const c = drive(s, seat),
      body = seat.links[0].group.body,
      at = () => {
        const t = body.worldCom()
        return { x: t.x - ax, y: t.y, z: t.z - az }
      }
    run(s, 2)
    // Not quite straight on her stand: a degree and a half either way is what the corridor forgives.
    if (tilt) {
      const m = s.vehicles.machineOf(seat)!,
        q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (tilt * Math.PI) / 180),
        o = body.worldCom()
      for (const g of m.groups) {
        const t = new Vector3().copy(g.body.translation() as Vector3).sub(o as Vector3)
        g.body.setTranslation(t.applyQuaternion(q).add(o as Vector3), true)
        g.body.setRotation(new Quaternion().copy(g.body.rotation() as Quaternion).premultiply(q), true)
      }
      run(s, 0.5)
    }
    const from = at(),
      end = RUNWAY.z + RUNWAY.rz
    c.throttle = 1
    let high = from.y,
      wide = 0,
      seconds = 0
    for (; seconds < 12 && at().z < -4; seconds += 1 / 120) {
      const a = at()
      s.terrain.ensure(ax + a.x, az + a.z, 60)
      s.step()
      high = Math.max(high, a.y)
      wide = Math.max(wide, Math.abs(a.x - TURN[0]))
    }
    const mouth = at()
    console.log(
      `  set ${tilt} degrees off: out of the mouth after ${seconds.toFixed(1)} s, ${wide.toFixed(2)} m off the line at most, ` +
        `risen ${(high - from.y).toFixed(2)} m, hardest knock ${hit.toFixed(0)}`,
    )
    assert.deepEqual(lost, [], `set ${tilt} degrees off: nothing broke off`)
    assert.ok(mouth.z >= -4, `she is out of the hall: ${mouth.z.toFixed(1)}`)
    assert.ok(wide < 2.5, 'and kept to the line')
    assert.ok(high - from.y < 0.15, `on her skids all the way: she rose ${(high - from.y).toFixed(2)} m`)
    assert.equal(s.character.seat, seat)
    // Outside, 2 takes her up before the runway ends, asked for as a player asks.
    assert.equal(act(s, me(s), { do: 'press', seat: seat.id, n: 2 }).why, '')
    let up = 0
    for (let i = 0; i < 120 * 6 && at().z < end + 40; i++) {
      const a = at()
      s.terrain.ensure(ax + a.x, az + a.z, 60)
      s.step()
      if (!up && a.y - from.y > 1) up = a.z
    }
    assert.ok(up && up < end, `off the ground at ${up.toFixed(1)}, and the runway ends at ${end.toFixed(1)}`)
    assert.deepEqual(lost, [], 'and still whole')
  }
})

test('the banks beside the awning and the runway can be climbed on foot without jumping', () => {
  const { s, c, stand } = visit(),
    [ax, az] = rock.at
  for (const [x, z, dx, dz] of [
    [-12.23, 28.65, 0, -1], // four plates at a time up toward the awning
    [-13.27, 28.6, 0, -1], // at a seam the two sides of a boot can meet different heights
    [-6.3, 28.6, 0, -1],
    [-8.05, 28.65, 0, -1], // five on the steepest rise
    [-6.15, 32.35, 1, 0], // up the stone steps to the runway
    [-14.13, 28.65, 0.36, -Math.sqrt(1 - 0.36 ** 2)],
  ])
    for (const [pace, fast] of [
      [0.33, false],
      [1, false],
      [1, true],
    ] as const) {
      stand(x, s.terrain.heightAt(ax + x, az + z), z)
      c.pace = pace
      Object.assign(s.input, { x: dx, z: dz, run: fast })
      const told = 'from ' + [x, z] + ' at ' + pace + (fast ? ' running' : '')
      let still = 0
      for (let i = 0; i < 8 / STEP && c.pos.y < FLOOR; i++) {
        const before = c.pos.clone()
        s.step()
        still = before.distanceTo(c.pos) < 0.001 ? still + 1 : 0
        assert.ok(still * STEP < 0.1, 'stuck ' + told + ' at ' + c.pos.toArray())
        assert.ok(
          c.grounded,
          'left the ground ' + told + ' at ' + c.pos.toArray() + ' tick ' + i + ' y ' + (c.pos.y - before.y),
        )
        assert.ok(c.pos.y - before.y < 4 * STEP, 'popped up ' + (c.pos.y - before.y) + ' ' + told)
      }
      assert.ok(c.pos.y >= FLOOR, 'missed the top ' + told)
    }
  s.physics.free()
})
