import { clamp, ease, len, mix } from './parts.mjs'

/** Wings are as low as anything on the body, so raising them is what helps. */
const lowWings = a => a.wings.some(b => (b.y - 0.5) * a.u <= a.low + 1e-6)

// Project the center of mass onto the actual support polygon, in studs.
// Only feet that can touch without the belly hitting the ground participate.
// Compute once at a change in load. There are at most eight contacts.
export function support(a, extra = []) {
  const feet = a.soles
  const lowest = feet.reduce((v, b) => Math.max(v, b.n - b.y), 0)
  if (!feet.length) return { buried: lowWings(a) ? 'wings' : 'belly', unstable: true, stress: 2, x: 0, z: 0 }
  let x = a.cm.x * a.mass,
    z = a.cm.z * a.mass,
    mass = a.mass,
    sy = a.cm.y * a.mass
  for (const w of extra) {
    x += w.x * w.mass
    z += w.z * w.mass
    sy += w.y * w.mass
    mass += w.mass
  }
  x /= mass
  z /= mass
  // Nearest point on the convex hull. Inside iff the contact bearings
  // surround the center (there is no empty semicircle).
  const angles = feet.map(f => Math.atan2(f.z - z, f.x - x)).sort((a, b) => a - b)
  const inside =
    feet.length >= 3 && angles.every((v, i) => (angles[i + 1] ?? angles[0] + 2 * Math.PI) - v <= Math.PI + 1e-7)
  const tall = ease(1.85, 3.18, lowest - 0.5 + sy / mass)
  const alone = feet.length === 1
  const limitX = alone ? mix(0.97, 0.415, tall) : mix(0.96, 0.66, tall)
  const limitZ = alone ? mix(1.04, 0.49, tall) : mix(1.54, 1.24, tall)
  let dx = 0,
    dz = 0,
    best = inside ? 0 : Infinity
  if (!inside)
    for (let i = 0; i < feet.length; i++)
      for (let j = i; j < feet.length; j++) {
        const a = feet[i],
          b = feet[j]
        const u = (b.x - a.x) / limitX,
          v = (b.z - a.z) / limitZ
        const t = clamp((((x - a.x) * u) / limitX + ((z - a.z) * v) / limitZ) / (u * u + v * v || 1), 0, 1)
        const sx = x - mix(a.x, b.x, t),
          sz = z - mix(a.z, b.z, t)
        const gap = len(sx / limitX, sz / limitZ)
        if (gap < best) {
          best = gap
          dx = sx
          dz = sz
        }
      }
  const d = len(dx, dz) || 1
  return { unstable: best > 1, stress: best, x: dx / d, z: dz / d, feet: feet.length, alone, tall }
}
export function supportTip(s) {
  if (!s?.unstable) return ''
  if (s.buried === 'wings') return 'The wings hang below the feet. Raise them or fit longer legs.'
  if (s.buried) return 'The belly reaches the floor before the feet. Lower the joints or lengthen the legs.'
  if (s.alone) return 'One foot takes all the weight. Move it under the body or add a leg on the other side.'
  if (Math.abs(s.x) > Math.abs(s.z)) return 'Both sides need support. Put a foot under the heavy side.'
  return s.z > 0
    ? 'The tail tips it back. Shift weight forward or add a rear foot.'
    : 'The nose tips it forward. Move a leg forward or add a tail.'
}
