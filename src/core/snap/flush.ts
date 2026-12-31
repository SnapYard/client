import { Vector3, type Quaternion } from 'three'
import type { BuildWorld } from '../build.ts'
import { tightBounds } from '../build/shapes.ts'
import { nearestAxis, type Orientation } from '../orientation.ts'
import type { Aim } from '../snap.ts'
import { PLATE, STUD } from '../units.ts'

const Y = new Vector3(0, 1, 0)
interface Box {
  min: Vector3
  max: Vector3
}

/** Where a piece with these bounds sits flush against the surface at `p` that faces `flat`, lined up with the grid. */
export function flush(
  build: BuildWorld,
  orientation: Orientation,
  aim: Aim,
  p: Vector3,
  flat: Vector3,
  quat: Quaternion,
  bounds: Box,
) {
  const phase = new Vector3()
  if (aim.link) {
    const box = tightBounds(aim.link.part.def, aim.link.quat)
    phase.copy(box.min).add(aim.link.pos)
  }
  const pos = new Vector3(),
    spin = nearestAxis(Y.clone().applyQuaternion(quat))
  for (const a of ['x', 'y', 'z'] as const) {
    const lo = bounds.min[a],
      hi = bounds.max[a],
      grid = a === 'y' ? PLATE : STUD
    if (Math.abs(flat[a]) > 0.5) {
      let face = p[a]
      if (aim.ground && a === 'y') face = groundTop(build, p, bounds)
      pos[a] = flat[a] > 0 ? face - lo : face - hi
    } else if (orientation.heading % 2 && Math.abs(spin[a]) < 0.5)
      pos[a] = (Math.round((p[a] - phase[a]) / (grid / 2)) * grid) / 2 + phase[a] - (lo + hi) / 2
    else pos[a] = Math.round((p[a] - (hi - lo) / 2 - phase[a]) / grid) * grid + phase[a] - lo
  }
  return pos
}
/** How high a piece lies on the ground. */
function groundTop(build: BuildWorld, p: Vector3, b: Box) {
  const t = build.terrain
  if (!t || t.roadHeight(p.x, p.z) === null) return p.y
  // Roads slope, so rest on the highest corner, rounded up to a whole plate.
  let y = p.y
  const hx = (b.max.x - b.min.x) / 2,
    hz = (b.max.z - b.min.z) / 2
  for (const i of [-1, 1]) for (const k of [-1, 1]) y = Math.max(y, t.heightAt(p.x + i * hx, p.z + k * hz))
  return Math.ceil(y / PLATE - 0.02) * PLATE
}
