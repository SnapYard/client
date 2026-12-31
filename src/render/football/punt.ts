import { Euler, MathUtils, Quaternion, Vector3, type Group, type Object3D } from 'three'
import { qb, type Field } from '../../core/football/field.ts'
import { stride } from '../../core/football/kicking.ts'
import { rest } from '../../core/football/moments.ts'
import { BALL, layPalm, leather } from './hands.ts'
import type { Bones } from './rig.ts'
import { grid, HEIGHT, YARD } from './scale.ts'
import type { Stance } from './technique.ts'

// The rules only say where a punt is struck, and when. In between, the punter has the ball: both hands take the snap in front of the
// chest, the right one holds it out over the kicking leg, and it falls from there to the boot. All of it is told by the clock of the
// kick, in seconds before the boot meets the ball, so that a replay shows the same thing.

/** When the snap is in the hands, when the left one leaves the ball, and when the right one lets it fall. */
export const CAUGHT = 0.52 - stride('punt'),
  GUIDED = -0.47,
  DROPPED = -0.29,
  /** When the leg starts to go back. */
  PLANTS = -0.31
/** Where the middle of the ball is then and where the boot meets it, in the punter's own meters: to the right, up and behind. */
const CATCH = new Vector3(0.02, 0.86, -0.4),
  CARRY = new Vector3(0.09, 0.84, -0.36),
  OUT = new Vector3(0.13, 0.86, -0.53),
  STRUCK = new Vector3(0.115, 0.52, -0.56)
const ease = (from: number, to: number, t: number) => MathUtils.smoothstep(t, from, to),
  lerp = MathUtils.lerp,
  UP = new Vector3(0, 1, 0)

/** Seconds since the boot met the ball, below 0 before that, or nothing if nobody is punting. */
function clock(s: Field) {
  const k = s.kick
  if (s.unit !== 'punt' || !k || !['approach', 'air', 'down'].includes(k.stage)) return
  return k.elapsed + (s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0)
}
export const punting = (s: Field, i: number) => i === qb(s) && (clock(s) ?? 1) < 0.8

/** Turns the stance of a kick off the ground, which `a` has, into that of a punt: from the wait for the snap to the first step after
 * the kick, for which `walks` has the stance. */
export function puntStance(a: Stance, walks: Stance, t: number) {
  const up = ease(-stride('punt'), -1.1, t),
    down = ease(CAUGHT - 0.04, CAUGHT + 0.12, t),
    out = ease(-0.6, DROPPED, t),
    strikes = ease(-0.171, 0.087, t),
    // A punt is struck higher than a ball on the ground: the heel comes up behind, and the leg goes on up after the ball.
    high = ease(0, 0.1, t) * (1 - ease(0.1, 0.5, t))
  a.legR += 0.5 * high
  a.kneeR = 0.3 * ease(PLANTS, -0.17, t) * (1 - strikes)
  const waits: Partial<Stance> = {
    lean: lerp(0.12, 0.2, up) - 0.08 * down + 0.1 * out,
    hip: 0.07 * up * (1 - 0.6 * out),
    tilt: 0,
    twist: -0.1 * out,
    scan: 0,
    // Eyes on the snap, and then on the ball all the way to the boot.
    nod: lerp(0.16, 0.04, up) - 0.36 * down,
    left: lerp(0.33, 1.05, up),
    right: lerp(0.19, 1.05, up),
    spreadL: -0.09,
    spreadR: 0.09,
    crossL: 0,
    crossR: 0,
    elbowL: 0,
    elbowR: 0,
  }
  const swings = ease(DROPPED, -0.12, t),
    kicks = ease(PLANTS - 0.04, PLANTS + 0.08, t),
    done = ease(0.5, 0.78, t)
  for (const [key, v] of Object.entries(waits) as [keyof Stance, number][]) a[key] = lerp(v, a[key], swings)
  a.legL = lerp(0.2, a.legL, kicks)
  a.legR = lerp(-0.24, a.legR, kicks)
  if (done) for (const key of Object.keys(a) as (keyof Stance)[]) a[key] = lerp(a[key], walks[key], done)
}

/** Where the ball is from the catch to the boot. */
function carried(t: number, to: Vector3) {
  to.copy(CATCH)
    .lerp(CARRY, ease(CAUGHT, CAUGHT + 0.22, t))
    .lerp(OUT, ease(-0.62, DROPPED - 0.03, t))
  if (t <= DROPPED) return to
  const fall = Math.min(1, 1 - t / DROPPED),
    { y } = to
  to.lerp(STRUCK, fall)
  to.y = lerp(y, STRUCK.y, fall * fall)
  return to
}
const angles = new Euler()
/** Its nose is ahead and dips a little, as it is to fall. */
function turned(t: number, to: Quaternion) {
  const held = ease(CAUGHT, CAUGHT + 0.25, t)
  return to.setFromEuler(angles.set(-0.14 * held, -0.17 * held, 14 * Math.min(0, t - CAUGHT)))
}
const center = new Vector3(),
  at = new Vector3(),
  point = new Vector3(),
  way = new Vector3(),
  turn = new Quaternion(),
  q = new Quaternion()
/** Lays the palms on the ball. They are up and a little apart before it comes, and stay out for a moment when it falls. */
export function holdPunt(s: Field, b: Bones, body: Object3D) {
  const t = clock(s)!,
    out = ease(-0.62, GUIDED, t),
    open = 0.09 * (1 - ease(CAUGHT - 0.1, CAUGHT, t))
  carried(MathUtils.clamp(t, CAUGHT, DROPPED), center)
  turned(MathUtils.clamp(t, CAUGHT, DROPPED), turn)
  q.copy(body.quaternion).invert()
  for (const side of [-1, 1]) {
    const leaves = side < 0 ? GUIDED : DROPPED,
      k = ease(-1.3, -1.02, t) * (1 - ease(leaves, leaves + 0.16, t)),
      gone = Math.max(0, t - leaves)
    if (!k) continue
    // Either side of the ball at the catch, and the right one under it to hold it out.
    way.set(side * 0.86, -0.4, 0.32)
    if (side > 0) way.lerp(at.set(0.5, -0.76, 0.4), out)
    way.normalize()
    leather(turn, way, point)
      .add(center)
      .addScaledVector(way, open + gone)
    point.sub(body.position).applyQuaternion(q)
    way.applyQuaternion(q)
    const [arm, hand] = side < 0 ? [b.armL, b.handL] : [b.armR, b.handR]
    layPalm(arm, hand, side, point, way, k)
  }
}
/** Draws the ball where the punter has it, who stands at `root`, on its way there from the snap, and off the boot onto its arc. */
export function drawPunt(s: Field, mesh: Group, shadow: Object3D, root: Object3D, h: number) {
  const t = clock(s)
  if (t === undefined || t > 0.3) return
  carried(MathUtils.clamp(t, CAUGHT, 0), at)
    .multiplyScalar(HEIGHT)
    .applyAxisAngle(UP, root.rotation.y)
    .add(root.position)
  if (t < 0) {
    const u = Math.min(1, 1 + (t - CAUGHT) / (stride('punt') + CAUGHT))
    mesh.position.set(s.hash * YARD, h + 0.22, grid(s.spot)).lerp(at, u)
    mesh.position.y += 0.33 * Math.sin(Math.PI * u)
    turned(t, mesh.quaternion)
    mesh.scale.setScalar(lerp(1.34, BALL, u))
  } else {
    const off = 1 - ease(0, 0.3, t)
    mesh.position.add(at.sub(center.set(s.hash * YARD, h + 0.22, grid(s.kick!.from))).multiplyScalar(off))
    mesh.quaternion.slerp(turned(0, turn), off)
    mesh.scale.setScalar(lerp(mesh.scale.x, BALL, off))
  }
  shadow.position.set(mesh.position.x, h + 0.04, mesh.position.z)
}
