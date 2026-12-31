// The view when a glide ends and when the reins are taken: it passes over to where it belongs, and never jumps there.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { type Followed, follow, OVER } from './following.ts'

const RATES = [30, 60, 120]
type Place = keyof typeof OVER
const PLACES = Object.keys(OVER) as Place[]

/** Plays until the glider is folded, and gives the eye's place from the feet in the picture before. */
function land(f: Followed, rate: number) {
  for (let i = 0; i < rate * 9; i++) {
    const before = f.away()
    f.frame(1 / rate)
    if (!f.c.gliding) return before
  }
  throw new Error('It never came down')
}
/** Plays for so long and gives how far the eye went from picture to picture beyond what the figure did, and the most that its going changed by, both in meters a second. */
function watch(f: Followed, rate: number, seconds: number, before = f.away()) {
  let fastest = f.away().distanceTo(before) * rate,
    jerk = fastest
  let last = f.away(),
    went = last.clone().sub(before)
  const far = [f.view.distance]
  for (let i = 1; i < seconds * rate; i++) {
    f.frame(1 / rate)
    const now = f.away(),
      goes = now.clone().sub(last)
    fastest = Math.max(fastest, goes.length() * rate)
    jerk = Math.max(jerk, goes.distanceTo(went) * rate)
    last = now
    went = goes
    far.push(f.view.distance)
  }
  return { fastest, jerk, far }
}
/** Whether it only ever goes one way, but for the last bits of a number. */
const oneWay = (far: number[], sign: number) => far.every((d, i) => !i || (d - far[i - 1]) * sign > -1e-9)
/** Takes the reins, or fires the harpoons, as Driver.use does. */
function mount(f: Followed) {
  const { c, sim } = f
  assert.ok(c.perch ? sim.worms.mount(c) : sim.eagles.mount(c))
  f.view.looked = -9
}

for (const place of PLACES)
  test(`coming down by glider on the ${place}, the view does not jump`, () => {
    for (const rate of RATES) {
      const f = follow(OVER[place]())
      assert.ok(f.c.gliding && Math.abs(f.view.distance - 6.8) < 0.01)
      const before = land(f, rate),
        on = f.c.perch ? 'worm' : f.c.roost ? 'eagle' : f.c.on ? 'plane' : 'ground'
      assert.equal(on, place)
      const { fastest, jerk, far } = watch(f, rate, 2.1, before)
      // Three meters nearer in one picture was 94 meters a second at 30 pictures a second and 378 at 120.
      assert.ok(fastest < 9, `${rate}: the eye goes at ${fastest.toFixed(1)} m/s`)
      assert.ok(jerk < 180 / rate, `${rate}: it changes by ${jerk.toFixed(2)} m/s in one picture`)
      assert.ok(oneWay(far, -1), `${rate}: it never goes past and comes back`)
      assert.ok(far[Math.round(rate * 0.8)] < 3.7 + 0.1, `${rate}: nearly there after 0.8 s`)
      assert.equal(f.view.distance, 3.7)
    }
  })

test('coming down on a worm that winds along turns nobody round', () => {
  // The body bends, so a place on it only faces the way that very place does, and not the way the middle of its segment does.
  const turns: string[] = []
  for (let back = 9; back < 27; back += 0.9) {
    const f = follow(OVER.worm(back))
    let yaw = f.game.yaw
    while (f.c.gliding) {
      yaw = f.game.yaw
      f.frame(1 / 60)
    }
    assert.ok(f.c.perch, `lands ${back} m behind its head`)
    const turn = Math.abs(f.game.yaw - yaw)
    if (turn > 0.006) turns.push(`${back.toFixed(1)} m: ${turn.toFixed(4)}`)
  }
  assert.deepEqual(turns, [])
})

for (const [place, far, most] of [
  ['worm', 5.6, 6],
  ['eagle', 15, 26],
] as const)
  test(`taking the reins of the ${place}, the view does not jump`, () => {
    for (const rate of RATES) {
      const f = follow(OVER[place]())
      land(f, rate)
      watch(f, rate, 2.1)
      const before = f.away()
      mount(f)
      f.frame(1 / rate)
      const seen = watch(f, rate, 2.5, before)
      assert.ok(f.c.perch?.riding || f.c.roost?.riding)
      assert.ok(seen.fastest < most, `${rate}: the eye goes at ${seen.fastest.toFixed(1)} m/s`)
      assert.ok(seen.jerk < (most * 25) / rate, `${rate}: it changes by ${seen.jerk.toFixed(2)} m/s in one picture`)
      assert.ok(oneWay(seen.far, 1), `${rate}: it never goes past and comes back`)
      assert.ok(seen.far[Math.round(rate * 1.2)] > far * 0.95, `${rate}: nearly there after 1.2 s`)
      assert.ok(Math.abs(f.view.distance - far) < 0.01, `${rate}: ${f.view.distance}`)
    }
  })

test('the view passes over as fast however many pictures a second there are', () => {
  const after = RATES.map(rate => {
    const f = follow(OVER.ground())
    land(f, rate)
    for (let i = 1; i < rate * 0.3; i++) f.frame(1 / rate)
    return f.view.distance
  })
  assert.ok(Math.max(...after) - Math.min(...after) < 1e-4, String(after))
})

test('the wheel acts at once while the view passes over', () => {
  const f = follow(OVER.ground()),
    g = follow(OVER.ground())
  for (const o of [f, g]) {
    land(o, 60)
    for (let i = 0; i < 12; i++) o.frame(1 / 60)
  }
  g.game.zoom = 0.88
  f.frame(1 / 60)
  g.frame(1 / 60)
  assert.ok(Math.abs(f.view.distance - g.view.distance - 3.7 * 0.12) < 1e-9)
})

/** Where the eye belongs with nothing in its way: over the shoulder on foot, straight behind in a seat, at once when nearer and by and by when farther. */
function belongs(f: Followed, was: number, want: number, dt: number) {
  const { game, c } = f,
    q = new Quaternion().setFromEuler(f.camera.rotation.clone().set(game.pitch, game.yaw, 0, 'YXZ')),
    far = want < was ? want : was + (want - was) * (1 - Math.exp(-7 * dt)),
    eye = game.figure.root.position
      .clone()
      .add(new Vector3(0, 1.5, 0))
      .add(new Vector3(c.seat ? 0 : game.toolbox.held ? 0.8 : 0.55, 0, 0).applyQuaternion(q))
      .add(new Vector3(0, 0, far).applyQuaternion(q))
  return { far, eye }
}

test('walking, turning, jumping and the wheel move the view just as they always did', () => {
  for (const rate of RATES) {
    const sim = new Sim(RAPIER, new Terrain())
    sim.character.teleport(new Vector3(0, sim.terrain.heightAt(0, 20) + 0.1, 20))
    const f = follow(sim),
      { game } = f
    for (let i = 0; i < rate * 8; i++) {
      const t = i / rate
      sim.input.x = Math.sin(t)
      sim.input.z = Math.cos(t * 0.7)
      sim.input.run = t > 4
      sim.input.jump = t % 2 < 0.1
      game.yaw += Math.sin(t * 3) * 0.05
      game.pitch = -0.3 + Math.sin(t * 2) * 0.1
      if (i % rate === 7) game.zoom = [1, 0.6, 1.4, 0.35, 2][Math.floor(t) % 5]
      game.toolbox.held = t > 5 && t < 7 ? {} : null
      const was = f.view.distance
      f.frame(1 / rate)
      const { far, eye } = belongs(f, was, (game.toolbox.held ? 4.6 : 3.7) * game.zoom, 1 / rate)
      assert.ok(Math.abs(far - f.view.distance) < 1e-9, `${rate}, ${t.toFixed(2)} s: ${f.view.distance}, not ${far}`)
      assert.ok(eye.distanceTo(game.eye) < 1e-9, `${rate}, ${t.toFixed(2)} s`)
    }
  }
})

test('getting into a car and out of it moves the view just as it always did, even straight after a landing', () => {
  const sim = OVER.ground(),
    car = buildRoadster(sim, 12, 20),
    f = follow(sim)
  land(f, 60)
  const m = () => sim.vehicles.machineOf(car.seat)!
  for (let i = 0; i < 240; i++) {
    if (i === 12) {
      sim.character.sit(car.seat)
      f.game.driver.machine = m()
    }
    if (i === 120) {
      sim.character.stand()
      f.game.driver.machine = null
      // Facing the car: it would be in the way behind.
      const at = sim.build.worldPose(car.seat.links[0]).pos
      f.game.yaw = Math.atan2(f.c.pos.x - at.x, f.c.pos.z - at.z)
    }
    const was = f.view.distance
    f.frame(1 / 60)
    if (i < 12) continue
    const want = i < 120 ? Math.max(6.6, 4.4 + m().behindSeat) + 0.8 * Math.max(0, m().aboveSeat - 2.2) : 3.7,
      { far, eye } = belongs(f, was, want, 1 / 60)
    assert.ok(Math.abs(far - f.view.distance) < 1e-9, `picture ${i}: ${f.view.distance}, not ${far}`)
    assert.ok(eye.distanceTo(f.game.eye) < 1e-9, `picture ${i}`)
  }
})
