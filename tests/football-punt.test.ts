import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BoxGeometry, type Object3D, type Quaternion, Scene, Texture, Vector3 } from 'three'
import { Football } from '../src/core/football.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { qb } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import type { Sim } from '../src/core/sim.ts'
import type { Assets } from '../src/render/assets.ts'
import { BODY } from '../src/render/body.ts'
import { palmAt, type Side } from '../src/render/figure/hands.ts'
import { TeamFigures } from '../src/render/football/athletes.ts'
import { LONG, THICK } from '../src/render/football/hands.ts'
import { HEIGHT } from '../src/render/football/scale.ts'

// A punter has the ball in the hands from the snap until it falls to the boot, as it is drawn.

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

/** About how far a point is from the leather, in meters, and below 0 inside it. */
function off(p: Vector3, ball: Object3D) {
  const v = p.clone().sub(ball.position).applyQuaternion(ball.quaternion.clone().invert()).divideScalar(HEIGHT),
    k = Math.hypot(v.x / THICK, v.y / THICK, v.z / LONG)
  return (HEIGHT * k * (k - 1)) / Math.hypot(v.x / THICK ** 2, v.y / THICK ** 2, v.z / LONG ** 2)
}
interface Seen {
  /** Seconds after the boot meets the ball. */
  t: number
  ball: Vector3
  palms: [number, number]
  /** How high the lower hand is, and how far the nearer one is ahead of the feet. */
  hands: [number, number]
  boot: number
  bootHigh: number
}
/** Plays a punt by this team, and tells of every picture until a little after the kick. */
function punt(offense: number, fps: number) {
  const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, offense, 40)
  s.wind = 0
  assert.equal(g.ask(offense, { do: 'team', unit: 'punt', snap: s.snap }), '')
  align(s)
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap: s.snap }), '')
  for (const phase of ['power', 'accuracy'] as const) {
    teams.update(sim, s, 1 / fps, 0, null)
    const elapsed = phase === 'power' ? 0.7 : 0.49
    g.step(elapsed)
    assert.equal(g.ask(offense, { do: 'kick', snap: s.snap, phase, elapsed }), '')
  }
  const seen: Seen[] = []
  while (s.kick!.elapsed < 0.3) {
    g.step(1 / fps)
    teams.update(sim, s, 1 / fps, 0, null)
    const { root, bone } = teams.players[qb(s)].fig,
      { ball } = teams,
      palm = (side: Side) => palmAt(side).applyMatrix4((side < 0 ? bone.handL : bone.handR).matrixWorld)
    root.updateMatrixWorld(true)
    const [left, right] = [palm(-1), palm(1)]
    const boot = bone.bootR.localToWorld(new Vector3(0, -0.05, -BODY.toe * 0.6))
    seen.push({
      t: s.kick!.elapsed,
      ball: ball.position.clone(),
      palms: [off(left, ball), off(right, ball)],
      hands: [Math.min(left.y, right.y), root.position.z - Math.max(left.z, right.z)],
      boot: off(boot, ball),
      bootHigh: boot.y,
    })
  }
  return seen
}
for (const [offense, fps] of [
  [0, 60],
  [1, 60],
  [1, 30],
]) {
  const name = `team ${offense} at ${fps} pictures a second`
  test(`a punter catches the snap, holds the ball out and drops it on the boot: ${name}`, () => {
    const seen = punt(offense, fps)
    let both = 0
    for (const [n, { t, ball, palms }] of seen.entries()) {
      const [left, right] = palms
      if (t > -0.84 && t < -0.3) {
        assert.ok(Math.abs(right) < 0.04, `${t}: the right palm is ${right} m from the ball`)
        assert.ok(ball.y > 0.85 && ball.y < 1.25, `${t}: the ball is ${ball.y} m up, between the waist and the chest`)
      }
      if (t > -0.84 && t < -0.6) {
        both++
        assert.ok(Math.abs(left) < 0.04, `${t}: the left palm is ${left} m from the ball`)
      }
      // From there it only falls.
      if (t > -0.25 && t < 0) assert.ok(ball.y < seen[n - 1].ball.y, `${t}: the ball falls`)
      if (n && t > -0.8 && t < 0) {
        const fast = ball.distanceTo(seen[n - 1].ball) * fps
        assert.ok(fast < 3.2, `${t}: the ball goes at ${fast} m a second in the hands or on its way down`)
      }
    }
    assert.ok(both > 5)
    assert.ok(Math.max(...seen.map(o => o.bootHigh)) > 1, 'the leg goes on up after it')
  })
  test(`the hands are up and still open while the snap is on its way: ${name}`, () => {
    const { palms, hands } = punt(offense, fps).findLast(o => o.t < -0.95)!
    assert.ok(
      palms.every(v => v > 1),
      'the ball is not there yet',
    )
    assert.ok(hands[0] > 0.7 && hands[1] > 0.3, `the hands are ${hands[0]} m up and ${hands[1]} m ahead`)
  })
}
test('the ball leaves the foot where the foot is', () => {
  for (const offense of [0, 1]) {
    // The boot is so fast that only a slow camera sees the two meet.
    const seen = punt(offense, 480),
      { boot, ball } = seen.findLast(o => o.t <= 0)!
    assert.ok(Math.abs(boot) < 0.05, `the boot is ${boot} m from the ball that it kicks`)
    assert.ok(ball.y > 0.45 && ball.y < 0.8, `it is struck ${ball.y} m up`)
    for (const [n, o] of seen.entries())
      if (n && o.t > -0.8) assert.ok(o.ball.distanceTo(seen[n - 1].ball) < 0.08, `${o.t}: the ball never jumps`)
  }
})
