import { Quaternion, Vector3, type Object3D } from 'three'
import { build } from '../../core/football/builds.ts'
import { clamp, distance, team, type Field } from '../../core/football/field.ts'
import { HEIGHT, YARD } from './scale.ts'
import { HAND, type Bones } from './rig.ts'
import type { Stance } from './technique.ts'
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}
const pi = Math.PI
/** Head outside the runner, feet still driving, both hands closing on the waist.
 * A low tackle chops the legs. A second defender arrives higher to stop the hips. */
export function collision(a: Stance, s: Field, i: number, stop: number) {
  const p = s.players[i],
    h = s.hold
  if (p.move === 'stumble') {
    const turn = Math.sign(p.vx) || 1
    const t = smooth(1 - p.action / 0.47),
      stumble = Math.sin(pi * t)
    a.lean = 0.84 - 0.62 * t
    a.tilt = turn * (0.26 - 0.38 * t)
    a.legL = 0.61 * Math.sin(t * 10)
    a.legR = -a.legL
    a.hip = 0.11 * stumble
    a.step = turn * 0.083 * stumble
    a.right = s.tuck === 1 ? 1.35 : 0.41
    a.left = s.tuck === -1 ? 1.35 : 0.41
    if (s.tuck === 1) a.spreadL = -1.22 * stumble
    else a.spreadR = 1.22 * stumble
    a.nod = 0.33
    return
  }
  if (!h || (p.move !== 'wrap' && i !== s.carrier)) return
  const age = h.age + stop
  const release = smooth((stop - 0.74) / 0.65)
  const crush = smooth((age - h.span * 0.54) / (h.span * 0.5 + 0.15)) * (1 - release)
  const low = h.kind === 'ankles' && i === h.lead
  const effort = (h.drive ? 1.5 : 1) * Math.sin(age * 26 + i)
  const lean = h.kind === 'hit' || h.kind === 'sack' ? -1 : 1
  const sign = (s.players[h.lead].x - s.players[s.carrier].x) * (s.picked ? -1 : 1) >= 0 ? 1 : -1
  const k = smooth(age / 0.12) * (1 - release)
  if (i === s.carrier) {
    const was = { ...a }
    const push = smooth((age - 0.05) / 0.12)
    a.lean += (0.38 + (h.drive ? 0.23 : 0) + effort * 0.034 - a.lean) * k
    a.lean += (lean * 1.43 - a.lean) * crush
    a.hip = 0.19 * k * (1 - crush)
    a.lift *= 1 - push
    a.tilt = sign * (-0.18 * k + 0.48 * crush)
    a.twist = -sign * 0.24 * k
    a.nod = 0.22 * k - 0.32 * crush
    a.step = -sign * 0.13 * k
    a.cock = sign * 0.08 * k
    // Cover both ends of the ball, driving or falling in either direction.
    a.left += (1.31 - a.left) * push
    a.right += (1.28 - a.right) * push
    a.crossL = -0.56 * push
    a.crossR = 0.56 * push
    a.legL = (0.37 + 0.23 * effort) * k
    a.legR = (-0.31 - 0.26 * effort) * k
    a.dive = crush
    a.wide = 0.24 - 0.19 * crush
    // Nobody is wrapped up out of nowhere. They may still have their arms up for the catch.
    const on = smooth(age / 0.12)
    for (const n of Object.keys(a) as (keyof Stance)[]) a[n] = was[n] + (a[n] - was[n]) * on
  } else {
    const assist = i !== h.lead
    const contact = assist ? (i === h.second ? 1 : -1) : sign
    a.lean = (low ? 0.99 : assist ? 0.51 : 0.6) + (low ? 0.44 : 0.64) * crush
    a.hip = (low ? 0.36 : 0.17) * k
    a.right = 1.64
    a.left = 1.61
    a.dive = (low ? 0.55 : 0.05) * k * (1 - crush) + crush * 0.94
    a.nod = 0.31 - crush * 0.19
    a.step = 0.19 * contact * k
    a.tilt = contact * (0.23 + crush * 0.32) * k
    a.twist = contact * 0.19 * k
    a.scan = -contact * 0.23
    a.wide = 0.25
    a.legL = (0.12 + 0.21 * effort) * (1 - crush)
    a.legR = (-0.45 - 0.27 * effort) * (1 - crush)
  }
}
const up = new Vector3(0, 1, 0),
  target = new Vector3(),
  glove = new Vector3(),
  q = new Quaternion(),
  identity = new Quaternion()
/** Aim each actual glove separately after the torso has turned. Push the
 * near pad with one hand while the other recovers on a pass set. An open hand
 * stands up from the wrist, so on the line the wrist aims below the numbers. Tells which arms are on whom, or 0 for nobody. */
export function hands(s: Field, i: number, b: Bones, body: Object3D, yaw: number, t: number, stop: number) {
  const p = s.players[i]
  if (p.link < 0 || stop > 0.83) return 0
  const d = s.players[p.link],
    wrap = p.move === 'wrap',
    line = p.move === 'engaged'
  const fight = s.flight && (p.link === s.flight.target || i === s.flight.target) && p.move === 'idle'
  if ((!wrap && !line && !fight) || distance(p, d) > 2.54) return 0
  const low = wrap && s.hold?.kind === 'ankles' && s.hold.lead === i
  const player = build(s, p.link)
  const drop = wrap && s.hold ? smooth((s.hold.age + stop - s.hold.span * 0.45) / 0.38) : 0
  const height = wrap ? (low ? 0.33 : 0.69) - drop * (low ? 0.04 : 0.33) : 0.78
  const release = 1 - smooth((stop - 0.29) / 0.55)
  let on = 0
  const lead = Math.sin((t * 15.4 + i) * (team(i) === s.offense ? 1 : -1))
  for (const side of [-1, 1]) {
    const arm = side < 0 ? b.armL : b.armR
    target.set(
      ((d.x - p.x) * YARD) / HEIGHT,
      player.height * (height + side * (wrap ? 0.036 : 0.063)),
      ((p.y - d.y) * YARD) / HEIGHT,
    )
    target.applyAxisAngle(up, -yaw)
    if (fight && (target.x * side < 0 || Math.abs(target.z) > 0.98)) continue
    target.x += side * player.breadth * (wrap ? 0.32 + 0.11 * drop : 0.185)
    target.z += wrap ? 0.07 : 0.17
    target.sub(body.position).applyQuaternion(q.copy(body.quaternion).invert()).sub(arm.position)
    const reach = target.length()
    if (reach < 0.1) continue
    const amount = release * (wrap ? 0.98 : fight ? 0.67 : 0.76 + 0.21 * side * lead)
    glove
      .set(HAND[0] * side * arm.scale.x, HAND[1] * arm.scale.y, 0)
      .normalize()
      .applyQuaternion(arm.quaternion)
    q.setFromUnitVectors(glove, target.normalize()).slerp(identity, 1 - amount)
    arm.quaternion.premultiply(q)
    arm.scale.y *= 1 + amount * (wrap ? 0.13 : 0.084) * smooth((reach - 0.48) / 0.2)
    on += side < 0 ? 1 : 2
  }
  return on && on + 4 * p.link
}
/** Arms go to the other player and come away again over a few frames, whenever a block starts, ends or finds somebody else. */
export class Arms {
  private on = 0
  private left = 0
  private fresh = true
  private readonly was = [new Quaternion(), new Quaternion()]
  private readonly off = [new Quaternion(), new Quaternion()]
  update(dt: number, reset: boolean) {
    this.left = Math.max(0, this.left - dt / 0.15)
    if (reset) this.fresh = true
  }
  /** `on` is what `hands` said about this frame. */
  settle(b: Bones, on: number) {
    const arms = [b.armL, b.armR]
    if (this.fresh) this.left = 0
    else if (on !== this.on) {
      this.left = 1
      for (const [n, a] of arms.entries()) this.off[n].copy(a.quaternion).invert().premultiply(this.was[n])
    }
    this.fresh = false
    this.on = on
    for (const [n, a] of arms.entries()) {
      if (this.left) a.quaternion.premultiply(q.identity().slerp(this.off[n], smooth(this.left)))
      this.was[n].copy(a.quaternion)
    }
  }
}
