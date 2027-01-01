import * as T from 'three'
import { clamp, ease, wrap } from '../sim/parts.mjs'

/** Radians a second at most that the camera swings after Pip, who can turn on the spot much faster. */
const swingRate = 2.5
/** Turn `yaw` after `heading` at an easy pace. When Pip faces the other way, the side to go round by is chosen once. */
export function followHeading(state, heading, delta) {
  if (state.heading == null) return (state.heading = heading)
  let d = wrap(heading - state.heading)
  if (Math.abs(d) < 2) state.round = 0
  else {
    state.round ||= Math.sign(d)
    if (d * state.round < 0) d += state.round * 2 * Math.PI
  }
  const most = swingRate * delta
  return (state.heading = wrap(state.heading + clamp(d, -most, most)))
}
/** Blend from angle a to b. Near half a turn apart the shortest way keeps changing sides, so stay on the side it began. */
export function swing(memo, key, a, b, t) {
  let d = wrap(b - a)
  if (t < 0.001 || t > 0.999) memo[key] = null
  else {
    if (memo[key] != null) d = memo[key] + wrap(d - memo[key])
    memo[key] = d
  }
  return a + d * t
}

const pos = new T.Vector3()
const step = new T.Vector3()
const turn = new T.Quaternion()
const rest = new T.Quaternion()
const still = new T.Quaternion()
/** Carries the lens from one way of framing Pip to the next, so that only a real cut is ever seen as a cut. */
export class Steady {
  constructor() {
    this.clear()
  }
  /** The next picture is a cut: nothing is carried over. */
  clear() {
    this.ready = false
    this.fade = 0
  }
  /** `hand` changes when the player moves the camera: that is always followed at once. */
  apply(view, subject, hand, delta) {
    const cam = view.camera
    if (!(delta > 0) && this.ready) delta = 0.0001
    const moved = this.ready ? Math.hypot(subject.x - this.sx, subject.y - this.sy, subject.z - this.sz) : 0
    if (!this.ready || delta > 0.25 || moved > 2.4) {
      this.raw = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, shift: view.shift || 0 }
      this.shown = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, shift: view.shift || 0 }
      this.v = new T.Vector3()
      this.spin = 0
      this.paced = false
      this.off = { p: new T.Vector3(), q: new T.Quaternion(), fov: 0, shift: 0 }
      this.fade = 0
      this.ready = true
    } else {
      const { raw, shown, off } = this
      const shift = view.shift || 0
      const scale = Math.max(1, delta * 60)
      step.copy(cam.position).sub(raw.p)
      const spin = cam.quaternion.angleTo(raw.q)
      // Right after a jump there is no pace yet to compare with: only another jump counts.
      const jump =
        (this.paced
          ? pos.copy(step).addScaledVector(this.v, -delta).length() > 0.11 * scale
          : step.length() > 0.5 * scale) ||
        spin - (this.paced ? this.spin * delta : 0.08 * scale) > 0.024 * scale ||
        Math.abs(cam.fov - raw.fov) > 1.2 * scale ||
        Math.abs(shift - raw.shift) > 0.02 * scale
      if (jump && hand === this.hand) {
        off.p.copy(shown.p).sub(cam.position)
        off.p.x += subject.x - this.sx
        off.p.y += subject.y - this.sy
        off.p.z += subject.z - this.sz
        off.q.copy(shown.q).multiply(turn.copy(cam.quaternion).invert())
        off.fov = shown.fov - cam.fov
        off.shift = shown.shift - shift
        this.paced = false
        this.fade = this.length = clamp(0.45 + off.p.length() * 0.2 + off.q.angleTo(still) * 0.42, 0.5, 1.8)
      } else {
        this.v.copy(step).divideScalar(delta)
        this.spin = spin / delta
        this.paced = true
      }
      raw.p.copy(cam.position)
      raw.q.copy(cam.quaternion)
      raw.fov = cam.fov
      raw.shift = shift
      if (this.fade > 0) {
        const k = 1 - ease(0, this.length, this.length - this.fade)
        this.fade -= delta
        cam.position.addScaledVector(off.p, k)
        cam.quaternion.premultiply(rest.copy(still).slerp(off.q, k))
        view.projection(
          raw.fov + off.fov * k,
          cam.near,
          cam.far,
          Math.abs(shift + off.shift * k) < 0.0005 ? 0 : shift + off.shift * k,
        )
      }
      shown.p.copy(cam.position)
      shown.q.copy(cam.quaternion)
      shown.fov = cam.fov
      shown.shift = view.shift || 0
    }
    this.hand = hand
    this.sx = subject.x
    this.sy = subject.y
    this.sz = subject.z
  }
}
