import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, type Quaternion, Scene, Texture, Vector3 } from 'three'
import { build } from '../src/core/football/builds.ts'
import { empty, LIMIT } from '../src/core/football/field.ts'
import type { Sim } from '../src/core/sim.ts'
import type { Assets } from '../src/render/assets.ts'
import { TeamFigures } from '../src/render/football/athletes.ts'
import { BODY } from '../src/render/body.ts'
import { HEIGHT, YARD } from '../src/render/football/scale.ts'

// Players run with their boots on the turf and their knees bent, however long their legs are.

const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
})
const box = [{ geometry: new BoxGeometry(), material: 'main' }]
class Boxes extends Map<string, typeof box> {
  override get() {
    return box
  }
}
const parts = new Boxes([['torso', box]]),
  assets = { figure: parts, wardrobe: parts, scenery: parts, plastic: new Texture() } as unknown as Assets,
  none = new Vector3(),
  sim = {
    alpha: 1,
    time: 0,
    emotes: { playing: new Map() },
    bodyPose: (_: unknown, p: Vector3, q: Quaternion) => (p.set(0, 0, 0), q.identity()),
    build: { parts: new Map() },
    character: {
      ...{ seat: null, perch: null, roost: null, pos: none, prev: none, vel: none, normal: new Vector3(0, 1, 0) },
      ...{ yaw: 0, bank: 0, nose: 0, landed: 0, grounded: true, gliding: false, swimming: false },
    },
  } as unknown as Sim
const teams = new TeamFigures(assets, new Scene())
for (const p of teams.players) p.dress()

const STEP = 1 / 60,
  EVERYBODY = teams.players.map((_, i) => i)
/** Everybody runs this way at `speed` yards a second, for as many seconds. What their boots, knees and hips did after the first one. */
function run(speed: number, seconds: number, back = false) {
  const s = empty()
  Object.assign(s, { carrier: 0, phase: 'live', passed: !back, left: LIMIT - 2, snap: speed + 100, spot: 50, line: 60 })
  for (const [i, p] of s.players.entries()) {
    const down = i < 11 === !back ? 1 : -1
    Object.assign(p, { x: (i % 11) * 4 - 20, y: down > 0 ? 10 : 90, vx: 0, vy: speed * down })
  }
  const seen = EVERYBODY.map(() => ({
      deep: 9,
      slip: 0,
      held: 0,
      knee: 0,
      low: 9,
      high: 0,
      steps: 0,
      down: [false, false],
    })),
    was = EVERYBODY.map(() => [new Vector3(), new Vector3()]),
    at = new Vector3()
  for (let n = 0; n < seconds / STEP; n++) {
    s.left -= STEP
    for (const p of s.players) p.y += p.vy * STEP
    teams.update(sim, s, STEP, 1, null)
    for (const i of EVERYBODY) {
      const { root, bone } = teams.players[i].fig,
        o = seen[i]
      root.updateMatrixWorld(true)
      for (const [j, side] of ['L', 'R'].entries()) {
        // The ball of the foot, on which a boot stands the longest.
        bone[`boot${side}`].localToWorld(at.set(0, -BODY.ankle, -BODY.toe * 0.8))
        const down = at.y - root.position.y < 0.02
        if (n > 60) o.deep = Math.min(o.deep, at.y - root.position.y)
        if (n > 60) {
          if (down && o.down[j]) {
            o.slip += Math.hypot(at.x - was[i][j].x, at.z - was[i][j].z)
            o.held++
          }
          if (down && !o.down[j]) o.steps++
          o.knee = Math.max(o.knee, 2 * Math.acos(Math.min(1, Math.abs(bone[`shin${side}`].quaternion.w))))
          const hip = (bone.hips.getWorldPosition(new Vector3()).y - root.position.y) / HEIGHT / build(s, i).legs
          o.low = Math.min(o.low, hip)
          o.high = Math.max(o.high, hip)
        }
        o.down[j] = down
        was[i][j].copy(at)
      }
    }
  }
  return seen.map((o, i) => ({
    ...o,
    legs: build(s, i).legs,
    slides: o.slip / o.held / STEP / (speed * YARD),
    rate: o.steps / (seconds - 1),
  }))
}
test('boots stay where they are planted, knees bend, and hips stay up, for long legs and short ones', () => {
  for (const [speed, back, slides] of [
    [5, false, 0.1],
    [9, false, 0.1],
    // Going backward, boots pass low over the turf.
    [4, true, 0.3],
  ] as const)
    for (const o of run(speed, 4, back)) {
      const name = `legs of ${o.legs.toFixed(2)} at ${speed}${back ? ', backward' : ''}`
      assert.ok(o.held > 15 && o.slides < slides, `${name}: boots on the turf go ${o.slides} as fast as the player`)
      assert.ok(o.deep > -0.015, `${name}: a boot is ${-o.deep} m in the ground`)
      assert.ok(o.knee > 1.2, `${name}: knees bend ${o.knee}`)
      assert.ok(o.low > 0.53 && o.high < 0.67, `${name}: hips from ${o.low} to ${o.high}`)
      assert.ok(o.rate > 2.5 && o.rate < 5.5, `${name}: ${o.rate} steps a second with each boot`)
    }
})
test('at the whistle runners run out: they slow down, turn nowhere and stop short of each other', () => {
  const s = empty()
  Object.assign(s, { carrier: 0, phase: 'live', passed: true, left: LIMIT - 2, snap: 300 })
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 4 - 20, y: i < 11 ? 30 : 60 })
  Object.assign(s.players[1], { y: 25, vy: 8 })
  // One runs at the back of somebody who stands.
  Object.assign(s.players[2], { y: 25, vy: 8 })
  Object.assign(s.players[13], { x: s.players[2].x, y: 31.6 })
  // One goes backward.
  Object.assign(s.players[14], { vy: 5 })
  const at = (i: number) => teams.players[i].fig.root
  for (let n = 0; n < 40; n++) {
    s.left -= STEP
    for (const p of s.players) p.y += p.vy * STEP
    teams.update(sim, s, STEP, 1, null)
  }
  const from = at(1).position.clone(),
    faced = at(14).rotation.y
  Object.assign(s, { phase: 'dead', result: 'Tackle', left: 2.45 })
  let last = 9,
    was = from.clone()
  for (let n = 0; n < 60; n++) {
    s.left -= STEP
    teams.update(sim, s, STEP, 1, null)
    const now = at(1).position.clone(),
      far = now.distanceTo(was)
    assert.ok(far <= last + 1e-6, `slower all the time: ${far} after ${last} at ${n}`)
    assert.ok(at(2).position.distanceTo(at(13).position) > 0.6, 'nobody runs into anybody')
    last = far
    was = now
  }
  assert.ok(last < 0.004 && was.distanceTo(from) > 0.8 && was.distanceTo(from) < 2, `${was.distanceTo(from)} m`)
  assert.ok(Math.abs(at(14).rotation.y - faced) < 0.3, 'faces the same way')
})
