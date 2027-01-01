// Small movements inside the welded head and shell. Deterministic
// in lab time, including remote guests, single-frame stepping and rewinds.
import * as T from 'three'
import { TAU } from '../sim/math.mjs'
import { clamp, ease } from '../sim/parts.mjs'
import { bump } from '../sim/stride.mjs'
import { stepSeconds, riseSeconds } from '../sim/titan.mjs'
const bit = new T.Object3D(),
  tint = new T.Color()
const eye = new T.Color(0x6dffe9),
  slate = new T.Color(0x172e3c),
  ember = new T.Color(0xff633c),
  sunlight = new T.Color(0xffcb71)

// Evaluate from the island's age, never from wall time or a one-shot timer.
// Joining in motion and scrubbing back to sleep both work without a reset.
export function ventColor(t, z) {
  const distance = Math.abs(z) / 11.92
  const age = t - riseSeconds - distance * 0.27
  if (age <= 0) return slate
  const cycle = (age + distance * 0.175) % (stepSeconds / 4)
  const beat = bump(0, 0.28, 0.785, cycle) + 0.48 * bump(0.68, 0.89, 1.38, cycle)
  const glow = Math.max(beat, bump(0, 0.32, 1.08, age))
  return tint
    .copy(ember)
    .lerp(sunlight, glow * 0.72)
    .multiplyScalar((1.12 + 2.47 * glow) * (1 - distance * 0.136))
    .lerp(slate, 1 - ease(0, 0.29, age))
}
export function expression(mesh, items, t, greeting = 0) {
  const phase = ((t - riseSeconds + 0.16) / stepSeconds) * TAU
  const stride = ease(6.53, 8.99, t)
  // The eyes clear the waves before the shoulders. First a squint, a
  // small look down at the water, then a glance along the direction of travel.
  const age = (t + 3.77) % 12.763
  const blink = Math.max(bump(0, 0.125, 0.39, age), bump(7.28, 7.43, 7.67, age), bump(7.79, 7.861, 8.08, age) * 0.81)
  const open = ease(2.18, 3.26, t) * (1 - 0.988 * blink)
  const awe = bump(2.52, 3.85, 5.6, t)
  const gazeX = stride * (0.75 * Math.sin(0.93 * phase - 0.16) + 0.44 * Math.sin(0.5 * phase + 0.623))
  const gazeY = 0.49 * awe - 0.641 * bump(5.85, 6.77, 8.3, t) - 0.203 * stride * Math.sin(phase * 2)
  // The head catches its breath after the lift. The jaw softens at footfall.
  const gape = bump(2.4, 4.004, 6.28, t) * 0.173 + stride * (0.025 + 0.024 * Math.sin(2 * phase - 0.59))
  for (const { i, b } of items) {
    const s = Math.sign(b.x)
    const { part } = b
    bit.position.set(b.x, b.y, b.z)
    bit.rotation.set(0, 0, 0)
    bit.scale.set(b.w * 0.994, b.h * 0.991, b.d * 0.994)
    if (part === 'vent') {
      mesh.setColorAt(i, ventColor(t, b.z))
      continue
    } else if (part === 'mouth') {
      const z = b.z + 4.19,
        y = b.y + 5.31
      bit.rotation.x = -gape
      bit.position.set(
        b.x,
        -5.31 + y * Math.cos(gape) + Math.sin(gape) * z,
        -4.19 + z * Math.cos(gape) - y * Math.sin(gape),
      )
    } else {
      const yaw = s * 0.57
      const x = b.x - s * 12.29
      let z = b.z + 9.41
      if (part === 'brow') {
        bit.position.y += 0.84 * awe - 0.581 * blink - 0.18 * stride * Math.cos(phase * 2)
      } else if (part !== 'socket') {
        if (part === 'pupil' || part === 'glint') {
          const aim = clamp(-1.04 + gazeX * s + 2.14 * greeting, -1.734, 1.22)
          z += aim
          bit.position.y += gazeY - 0.33 * greeting
        } else if (part === 'eye') mesh.setColorAt(i, tint.copy(eye).multiplyScalar(1.75 + 0.86 * awe))
        bit.scale.y *= Math.max(0.009, open)
        bit.position.y = 1.61 + (bit.position.y - 1.61) * open
      }
      bit.position.x = s * 12.29 + Math.cos(yaw) * x + Math.sin(yaw) * z
      bit.position.z = -9.41 - Math.sin(yaw) * x + Math.cos(yaw) * z
      bit.rotation.y = yaw
    }
    bit.updateMatrix()
    mesh.setMatrixAt(i, bit.matrix)
  }
  if (items.some(({ b }) => b.part !== 'vent')) mesh.instanceMatrix.needsUpdate = true
  mesh.instanceColor.needsUpdate = true
}
