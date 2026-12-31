import { Quaternion, Vector3 } from 'three'

const Y = new Vector3(0, 1, 0)
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]

/** Snaps a direction to the closest of the six grid axes. */
export function nearestAxis(v: Vector3) {
  let best = AXES[0],
    dot = 0
  for (const a of AXES) {
    const d = v.dot(a)
    if (Math.abs(d) > Math.abs(dot)) {
      dot = d
      best = a
    }
  }
  return best.clone().multiplyScalar(dot < 0 ? -1 : 1)
}
/** Rounds away drift: the basis of a tilt is always made of whole grid axes. */
export function squareUp(q: Quaternion) {
  const x = nearestAxis(new Vector3(1, 0, 0).applyQuaternion(q)),
    y = nearestAxis(Y.clone().applyQuaternion(q))
  const z = x.clone().cross(y)
  return fromBasis(x, y, z)
}
function fromBasis(x: Vector3, y: Vector3, z: Vector3) {
  const t = x.x + y.y + z.z,
    q = new Quaternion()
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    q.set((y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, s / 4)
  } else if (x.x > y.y && x.x > z.z) {
    const s = Math.sqrt(1 + x.x - y.y - z.z) * 2
    q.set(s / 4, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s)
  } else if (y.y > z.z) {
    const s = Math.sqrt(1 + y.y - x.x - z.z) * 2
    q.set((y.x + x.y) / s, s / 4, (z.y + y.z) / s, (z.x - x.z) / s)
  } else {
    const s = Math.sqrt(1 + z.z - x.x - y.y) * 2
    q.set((z.x + x.z) / s, (z.y + y.z) / s, s / 4, (x.y - y.x) / s)
  }
  return q.normalize()
}
export function nearestSquareYaw(q: Quaternion) {
  const f = new Vector3(0, 0, -1).applyQuaternion(q)
  if (Math.hypot(f.x, f.z) < 0.2) f.set(0, 1, 0).applyQuaternion(q)
  return new Quaternion().setFromAxisAngle(Y, (Math.round(Math.atan2(-f.x, -f.z) / (Math.PI / 2)) * Math.PI) / 2)
}

/** Eight headings on a build plane, and a plane that tips in 90 degree steps any way you like. */
export class Orientation {
  heading = 0
  readonly tilt = new Quaternion()
  turn(steps: number) {
    this.heading = (this.heading + steps + 8) % 8
  }
  /** Tips the plane a quarter turn about an axis given in the build frame. */
  tip(axis: Vector3) {
    this.tilt.copy(squareUp(new Quaternion().setFromAxisAngle(nearestAxis(axis), Math.PI / 2).multiply(this.tilt)))
    // Upright again after several tips: what is left of them is a turn. The piece stays exactly as it is.
    const { y, w } = this.tilt
    if (Y.clone().applyQuaternion(this.tilt).y > 0.99) {
      this.turn(Math.round((2 * Math.atan2(y, w)) / (Math.PI / 4)))
      this.tilt.identity()
    }
  }
  /** Upright with the top facing the viewer: `long` (a level axis of the part) points up, or lies level across the view. */
  stand(ahead: Vector3, long: Vector3, onEnd: boolean) {
    const right = ahead.clone().cross(Y),
      want = onEnd ? ahead : right,
      v = new Vector3()
    let best = -2
    for (let h = 0; h < 8; h += 2) {
      const d = v
        .copy(long)
        .applyAxisAngle(Y, (h * Math.PI) / 4)
        .dot(want)
      if (d > best) {
        best = d
        this.heading = h
      }
    }
    this.tilt.identity()
    this.tip(right)
  }
  get flat() {
    return Math.abs(this.tilt.w) > 0.999
  }
  reset() {
    this.heading = 0
    this.tilt.identity()
  }
  quaternion(out = new Quaternion()) {
    return out
      .setFromAxisAngle(Y, (this.heading * Math.PI) / 4)
      .premultiply(this.tilt)
      .normalize()
  }
  copy(q: Quaternion) {
    // Recover plane and heading from a placed part.
    const up = nearestAxis(Y.clone().applyQuaternion(q))
    const tilt = new Quaternion().setFromUnitVectors(Y, up)
    const base = squareUp(tilt)
    const local = base.clone().invert().multiply(q)
    this.tilt.copy(base)
    this.heading = ((Math.round((2 * Math.atan2(local.y, local.w)) / (Math.PI / 4)) % 8) + 8) % 8
  }
}
