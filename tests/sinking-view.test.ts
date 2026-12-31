// The view behind somebody who comes down steps: it sinks after them softly, and at any other time it is where it always was.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { startOf } from '../src/core/homeward.ts'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { Sinking } from '../src/game/view/sinking.ts'
import { follow, OVER, type Followed } from './following.ts'
import { drive } from './help.ts'
import RAPIER from './physics.ts'

const RATES = [30, 60, 120],
  LEVEL = { x: -10, z: 0, yaw: 0 },
  HILLSIDE = { x: -206, z: -74, yaw: 0 },
  STAIRS = { x: 0, z: -8.2, yaw: Math.PI, up: 14 }
/** A flight up toward -z with a landing on top, or a tower with a level top: so many plates high at each place along the way. */
function build(sim: Sim, y: number, high: number[]) {
  for (const [i, plates] of high.entries())
    for (let u = 0; u < plates; u++) {
      const pos = new Vector3(0, y + u * PLATE, -2 * i * STUD)
      assert.ok(sim.build.place('plate-2x4', 0, { pos, quat: new Quaternion() }, null))
    }
}
const FLIGHT = [0, 0, 2, 4, 6, 8, 10, 12, 14, 14, 14, 14, 14, 14]

interface Way {
  x: number
  z: number
  yaw: number
  /** Plates that they begin above the ground, and what is built there. */
  up?: number
  built?: number[]
}
/** Goes that way for so long, and gives in every picture how high the place is that the view looks at, how high the feet are, and whether they stand. */
function goes({ x, z, yaw, up = 0, built }: Way, rate: number, { run = true, jump = false, seconds = 1.6 } = {}) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain, input } = sim
  terrain!.ensure(x, z, 40)
  const y = terrain!.heightAt(x, z)
  if (built) build(sim, y, built)
  c.teleport(new Vector3(x, y + up * PLATE + 0.02, z))
  c.yaw = yaw
  const f = follow(sim),
    seen: { look: number; feet: number; stands: boolean }[] = []
  for (let i = 0; i < rate; i++) f.frame(1 / rate)
  for (let i = 0; i < seconds * rate; i++) {
    Object.assign(input, { x: -Math.sin(yaw), z: -Math.cos(yaw), run, jump: jump && i < 0.1 * rate })
    f.frame(1 / rate)
    seen.push({
      look: f.game.eye.y + f.view.distance * Math.sin(f.game.pitch),
      feet: f.game.figure.root.position.y,
      stands: c.grounded,
    })
  }
  sim.physics.free()
  return seen
}
type Seen = ReturnType<typeof goes>
/** The most that one of them goes down from one picture to the next. */
const most = (seen: Seen, what: 'look' | 'feet') => Math.max(...seen.slice(1).map((s, i) => seen[i][what] - s[what]))
/** How far that is above where it is over somebody who stands. */
const behind = (seen: Seen) => seen.map(s => s.look - s.feet - (seen[0].look - seen[0].feet))

test('down a hillside and down stairs the view does not jump from step to step', () => {
  for (const [name, way] of Object.entries({ hillside: HILLSIDE, stairs: { ...STAIRS, built: FLIGHT } }))
    for (const run of [false, true]) {
      const seen = goes(way, 120, { run })
      assert.ok(most(seen, 'feet') > 0.09, `the feet go down in steps on the ${name}`)
      assert.ok(most(seen, 'look') < 0.04, `the view goes down ${most(seen, 'look')} m at once on the ${name}`)
      assert.ok(Math.max(...behind(seen)) < 0.4, 'and it is not left behind')
    }
})

test('on level ground, in a jump there and up a flight of stairs the view is where it always was', () => {
  for (const rate of RATES) {
    const jump = goes(LEVEL, rate, { jump: true }),
      up = goes({ x: 0, z: 0, yaw: 0, built: FLIGHT }, rate)
    assert.ok(Math.max(...jump.map(s => s.feet)) > jump[0].feet + 0.9 && up.at(-1)!.feet > up[0].feet + 1.9)
    for (const [name, seen] of Object.entries({ level: goes(LEVEL, rate), jump, up }))
      for (const far of behind(seen)) assert.ok(Math.abs(far) < 1e-9, `${name}: ${far} m off at ${rate}`)
  }
})

test('the view falls with somebody who falls, and settles once when they land', () => {
  for (const rate of RATES) {
    const seen = goes({ x: 0, z: 0, yaw: 0, up: 48, built: [48, 48, 48] }, rate, { seconds: 3 }),
      far = behind(seen),
      land = seen.findIndex((s, i) => s.stands && i > 0 && !seen[i - 1].stands),
      top = far.indexOf(Math.max(...far.slice(land)), land)
    assert.ok(seen[0].feet - seen[land].feet > 5, 'a long fall')
    assert.ok(Math.max(...far) < 0.4, `${Math.max(...far)} m behind at ${rate}`)
    for (let i = top + 1; i < seen.length; i++) assert.ok(far[i] <= far[i - 1] + 1e-9 && far[i] > -1e-9, 'it bounces')
    assert.ok(Math.abs(far.at(-1)!) < 1e-9)
  }
})

test('the view comes down as fast at every frame rate, and never stays behind by more than its limit', () => {
  const after = (rate: number, steps: number) => {
    const sinking = new Sinking(),
      stands = { grounded: true, on: null, vel: new Vector3() },
      highs: number[] = []
    for (let i = 0; i < 2 * rate; i++) {
      // A step of 42 cm every fifth of a second, as down tall rocks.
      const n = Math.min(steps, Math.floor((i / rate) * 5 + 1e-9))
      sinking.step(new Vector3(0, -0.42 * n, 0), stands, 1 / rate)
      if ((i + 1) % (rate / 30) === 0) highs.push(sinking.high)
    }
    return highs
  }
  for (const steps of [1, 4]) {
    const all = RATES.map(rate => after(rate, steps))
    for (let i = 0; i < 60; i++) {
      const now = all.map(highs => highs[i])
      assert.ok(Math.max(...now) <= 0.45)
      assert.ok(Math.max(...now) - Math.min(...now) < 0.05, `${now} m, ${(i + 1) / 30} s from the start`)
    }
    assert.equal(all[0].at(-1), 0)
  }
})

/** Without steps: the view as it was before it sank after anybody. */
const plain = (f: Followed) => {
  f.view['sinking'].step = () => {}
}
/** Somebody 14 m from the start, on so many plates, or on lower ground without any. */
function near(plates: number) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    terrain = sim.terrain!,
    { at } = startOf(terrain),
    low = (far: number) => terrain.heightAt(at.x + far, at.z) < at.y - 0.4
  let far = 14
  while (!plates && !low(far)) far++
  const x = Math.round((at.x + far) / STUD) * STUD,
    z = Math.round(at.z / STUD) * STUD
  terrain.ensure(x, z, 40)
  const ground = terrain.heightAt(x, z)
  for (let i = 0; i < plates; i++)
    assert.ok(
      sim.build.place('plate-8x8', 0, { pos: new Vector3(x, ground + i * PLATE, z), quat: new Quaternion() }, null),
    )
  sim.character.teleport(new Vector3(x, ground + plates * PLATE + 0.02, z))
  return { sim, start: at }
}
test('back to the start the view is there at once, from whatever height', () => {
  for (const [plates, up] of [
    [0, -0.6],
    [2, 0.3],
    [4, 0.5],
    [6, 0.8],
    [21, 2.9],
  ]) {
    const [now, before] = [false, true].map(old => {
      const { sim, start } = near(plates),
        f = follow(sim),
        seen: number[] = []
      if (old) plain(f)
      for (let i = 0; i < 30; i++) f.frame(1 / 60)
      assert.ok(
        Math.abs(sim.character.pos.y - start.y - up) < 0.2,
        `${sim.character.pos.y - start.y} m above the start`,
      )
      sim.homeward['begin'](0, sim.homeward.room(0)!)
      for (let i = 0; i < 90; i++) {
        f.frame(1 / 60)
        seen.push(f.game.eye.y)
      }
      assert.ok(sim.character.pos.distanceTo(start) < 1.5)
      sim.physics.free()
      return seen
    })
    assert.deepEqual(now, before, `from ${up} m above it`)
  }
})
/** Every other view that can have the camera, with what it takes for that. */
const shot = () => {},
  on = { on: true, shot },
  lobby = { phase: 'lobby', spec: { start: [0, 0] }, heroes: [], step: shot },
  OTHERS: Record<string, (f: Followed) => object> = {
    mirror: () => ({ dressing: { mirror: {}, mirrorShot: shot } }),
    menu: () => ({ playing: false }),
    workshop: () => ({ workshop: { camera: () => true } }),
    board: () => ({ board: on }),
    catapult: () => ({ sling: on }),
    plan: () => ({ plan: on }),
    'from above': () => ({ above: on }),
    lobby: ({ sim, c }) => {
      Object.assign(sim, { battle: lobby })
      return { fighting: { me: c } }
    },
    garage: ({ sim }) => {
      const { seat } = buildRoadster(sim, -190, -60),
        { pos, quat } = sim.build.worldPose(seat.links[0])
      sim.garage.bay = () => seat
      sim.garage.spot = () => ({ pos, quat }) as never
      sim.build.jacksOf = () => [seat]
      return { driver: { machine: { seat, aboveSeat: 1, groups: new Set() } } }
    },
  }
/** It takes them so many seconds to a step of the hillside. */
const STEPPING = 0.4
test('while another view has the camera, no step is kept for later', () => {
  const [now, before] = [false, true].map(old => {
    const sim = new Sim(RAPIER, new Terrain('island', [])),
      { x, z } = HILLSIDE,
      f = follow(sim),
      { game } = f,
      go = (seconds: number, way: number) => {
        Object.assign(sim.input, { x: 0, z: way, run: false })
        return Array.from({ length: Math.round(60 * seconds) }, () => {
          f.frame(1 / 60)
          return game.eye.toArray()
        })
      },
      seen: Record<string, number[][]> = {}
    if (old) plain(f)
    sim.terrain!.ensure(x, z, 40)
    for (const [name, other] of Object.entries(OTHERS))
      for (const walks of [false, true]) {
        sim.character.teleport(new Vector3(x, sim.terrain!.heightAt(x, z) + 0.02, z))
        go(0.5, 0)
        // Down a step, with the view still well behind.
        go(STEPPING, -1)
        assert.ok(old || f.view['sinking'].high > 0.1)
        const was = { ...game }
        Object.assign(game, other(f))
        go(0.7, walks ? -1 : 0)
        go(0.3, 0)
        assert.equal(f.view['sinking'].high, 0, `${name} has the camera`)
        Object.assign(game, { ...was, clock: game.clock })
        Object.assign(sim, { battle: null })
        seen[`back from the ${name}${walks ? ', further down' : ''}`] = go(1, 0)
      }
    sim.physics.free()
    return seen
  })
  for (const name in now) assert.deepEqual(now[name], before[name], name)
})
test('nobody who is put somewhere keeps anything of a step, and nobody who runs is taken for that', () => {
  const sinking = new Sinking(),
    stands = { grounded: true, on: null, vel: new Vector3() },
    feet = new Vector3(),
    step = (x: number, y: number, dt: number) => sinking.step(feet.set(x, y, 0), stands, dt)
  for (const y of [-0.8, 0, 0.8]) {
    for (let i = 0; i < 2; i++) step(0, 0, 1 / 60)
    step(0.1, -0.28, 1 / 60)
    assert.ok(sinking.high > 0.1)
    step(9, y, 1 / 60)
    assert.equal(sinking.high, 0)
  }
  // The fastest run, down a hillside, with few pictures a second and with hardly any.
  for (const rate of [30, 10]) {
    sinking.rest()
    let most = 0
    for (let i = 0; i < 2 * rate; i++) {
      step((8 * i) / rate, -0.28 * Math.floor((4 * i) / rate), 1 / rate)
      if (i > rate) assert.ok(sinking.high > 0 || rate === 10)
      most = Math.max(most, sinking.high)
    }
    assert.ok(most > 0 && most <= 0.45, `${most} m at ${rate}`)
  }
})

/** Every picture for so many seconds: how high the eye is, how far the view is behind, and whether something carries the figure. */
function rides(f: Followed, seconds: number, go: (seconds: number) => void) {
  return Array.from({ length: 60 * seconds }, (_, i) => {
    go(i / 60)
    f.frame(1 / 60)
    return {
      eye: f.game.eye.y,
      high: f.view['sinking'].high,
      carried: !!(f.c.on || f.c.perch),
      stands: f.c.grounded,
      z: f.c.pos.z,
    }
  })
}
test('whoever steps off a car that drives takes nothing along from it', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { seat } = buildRoadster(sim, 0, 2, { wheel: 'wheel-offroad' }),
    { build, character: c, input } = sim
  build.release(seat.links[0])
  for (let i = 0; i < 240; i++) sim.step()
  const wheel = drive(sim, seat),
    { pos } = build.worldPose(seat.links[0])
  c.teleport(pos.clone().setY(pos.y + 2))
  const f = follow(sim)
  for (let i = 0; i < 60; i++) f.frame(1 / 60)
  assert.ok(c.on)
  const seen = rides(f, 3, t => {
      // Backward, or the weight on its hood holds it.
      wheel.throttle = -1
      Object.assign(input, { x: t > 1.2 ? 1 : 0, z: 0 })
    }),
    off = seen.findIndex(s => !s.carried)
  sim.physics.free()
  assert.ok(off > 72 && Math.abs(seen[off].z - seen[0].z) > 1, `off at ${off}, ${seen[off]?.z - seen[0].z} m on`)
  for (const { high } of seen.slice(0, off)) assert.equal(high, 0)
  assert.ok(seen[off].high < 0.05, 'they begin where the view belongs')
  assert.equal(seen.at(-1)!.high, 0)
})
test('getting off a worm moves the view as if there were no steps at all', () => {
  const [now, before] = [false, true].map(old => {
    const f = follow(OVER.worm())
    if (old) plain(f)
    for (let i = 0; i < 300 && !f.c.perch; i++) f.frame(1 / 60)
    assert.ok(f.c.perch)
    // It is broad: they run and jump off to its side.
    const seen = rides(f, 5, t => Object.assign(f.sim.input, { x: 0, z: 1, run: true, jump: t % 0.5 < 0.08 }))
    f.sim.physics.free()
    return seen
  })
  const sand = now.findIndex(s => !s.carried && s.stands)
  assert.ok(sand > 60, 'they get down to the sand')
  // From there they run on down a dune.
  assert.deepEqual(now.slice(0, sand + 5), before.slice(0, sand + 5))
})
