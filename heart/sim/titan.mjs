import { xyz, ease, mix, clamp } from './parts.mjs'
import { rotation, at, TAU, mixQuat } from './math.mjs'
import { deck } from './course.mjs'
import { stoneTop } from './headland.mjs'
import { glanceBack } from './return-lift.mjs'

export const counts = [1500, 2000, 2500]
export const seaFloor = -13.25,
  riseSeconds = 7.8,
  rootHeight = 51,
  titanSpeed = 6.25,
  stepSeconds = 7.28
export const upper = 27,
  lower = 29
export const swingSeconds = stepSeconds * 0.239
const side = [-1, 1],
  level = rotation(),
  pt = (p, q = level) => ({ p, q })
const pulse = (from, peak, to, t) => ease(from, peak, t) * (1 - ease(peak, to, t))
const smooth = (a, b, t) => {
  const f = clamp((t - a) / (b - a), 0, 1)
  return f * f * f * (10 + f * (6 * f - 15))
}
const start = riseSeconds - 0.16
// One load transfer at a time. Right fore, left hind, left fore, right hind.
export const tracks = [
  [-1, -1, 0.5],
  [-1, 1, 0.25],
  [1, -1, 0],
  [1, 1, 0.75],
]
export const soleHeight = 5.6
const ramp = 3.65
function travel(s) {
  if (s <= 0) return 0
  if (s >= ramp) return titanSpeed * (s - ramp * 0.5)
  const r = s / ramp
  return titanSpeed * ramp * r * r * r * (1 - 0.5 * r)
}
export function deckPose(t) {
  const s = t - start
  const h = smooth(0.92, 7.48, t)
  const a = (s / stepSeconds) * TAU
  const turn = smooth(5.93, 8.38, t)
  const march = ease(0, 2.4, s)
  const brace = pulse(0.04, 0.84, 2.6, t)
  const dip = pulse(5.87, 7.32, 8.49, t)
  // The shoulders start the rise. The haunches catch up and settle.
  const pitch = pulse(0.62, 3.77, 6.89, t) * 0.118 - pulse(4.55, 6.27, 7.89, t) * 0.043
  const breath = 1.35 * pulse(5.33, 6.63, 7.64, t)
  const y = mix(4.4, rootHeight, h) - brace * 0.97 + breath - dip * 0.32
  // The weight on the next leg checks the stride just after contact.
  // The largest part of the mass stays between three planted supports.
  const lift = march * (0.659 * Math.sin(2 * a + 0.91) - 0.387 * Math.cos(4 * a - 0.41))
  const roll = turn * Math.cos(a + 0.285)
  const q = rotation(
    -0.017 * Math.sin(a - 0.47) * turn,
    pitch + 0.023 * Math.sin(2 * a - 0.65) * turn,
    0.035 * roll - 0.011 * pulse(2, 4.94, 6.82, t),
  )
  return pt(xyz(-2.21 * roll, y + lift, -travel(s)), q)
}
function unit(x, y, z) {
  const l = Math.hypot(x, y, z) || 1
  return xyz(x / l, y / l, z / l)
}
function segment(a, b) {
  const d = unit(a.x - b.x, a.y - b.y, a.z - b.z)
  const w = Math.sqrt(Math.max(0.000001, (1 + d.y) * 0.5))
  return pt(xyz((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5), {
    x: d.z / (2 * w),
    y: 0,
    z: -d.x / (2 * w),
    w,
  })
}
// Toe-off begins below the surface. Both the sole and the water renderer
// read the same articulated motion, including the shorter opening stride.
export function footPose(t, i) {
  const [x, z, offset] = tracks[i]
  const s = t - start
  const cycle = Math.floor(s / stepSeconds - offset)
  const begin = (cycle + offset) * stepSeconds
  const elapsed = s - begin
  const u = cycle < 0 ? 0 : clamp(elapsed / swingSeconds, 0, 1)
  const x0 = x * (z === -1 ? 42 : 40)
  const z0 = z * 38
  const peak = 0.5 * (stepSeconds + swingSeconds)
  const from = cycle <= 0 ? 0 : travel(begin + peak - stepSeconds)
  const to = cycle < 0 ? 0 : travel(begin + peak)
  const forward = ease(0.04, 0.962, u)
  const height = pulse(0.011, z === -1 ? 0.447 : 0.495, 0.986, u)
  const pitch = -0.341 * pulse(0, 0.243, 0.573, u) + 0.186 * pulse(0.451, 0.763, 0.987, u)
  const lift = (z === -1 ? 19.2 : 18.28) * height
  const drift = x * height * (z < 0 ? 3.03 : 2.35)
  const yaw = -x * (0.059 + 0.119 * pulse(0.021, 0.353, 0.923, u))
  const bank = -x * height * 0.054
  // A toe can push into the silt while the ankle is already rising.
  // Resolve the lowest of the four corners of the tilted sole first.
  const pivot =
    (soleHeight * Math.cos(bank) + 9.095 * Math.abs(Math.sin(bank))) * Math.cos(pitch) +
    10.945 * Math.abs(Math.sin(pitch)) -
    1.62 * Math.sin(pitch)
  const y = seaFloor + Math.max(pivot, soleHeight + lift + 1.16 * pulse(0, 0.179, 0.412, u))
  const p = xyz(x0 + drift, y, z0 - mix(from, to, forward))
  return {
    ...pt(p, rotation(yaw, pitch, bank)),
    cycle,
    elapsed,
    u,
    height,
    from: xyz(x0, 0, z0 - from),
    to: xyz(x0, 0, z0 - to),
  }
}
// Keep the links rigid from the crouched sleeping pose right through a
// planted, extended leg. The knee/elbow pole is projected off the limb axis.
function limb(a, foot, sign, z, raised) {
  const b = foot.p
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
  const line = unit(b.x - a.x, b.y - a.y, b.z - a.z)
  const c = (d * d + upper * upper - lower * lower) / (2 * d),
    h = Math.sqrt(Math.max(0, upper * upper - c * c))
  const dx = sign * (0.107 + 0.28 * raised + 0.213 * foot.height)
  const dy = -0.139 + 0.31 * raised
  const dz = -z
  const dot = dx * line.x + dy * line.y + dz * line.z
  const axis = unit(dx - dot * line.x, dy - dot * line.y, dz - dot * line.z)
  const knee = xyz(a.x + c * line.x + h * axis.x, a.y + c * line.y + h * axis.y, a.z + c * line.z + h * axis.z)
  return [segment(a, knee), segment(knee, b), foot]
}
// Lead the turn with the shoulders, then let the head look back at Pip.
// Tuck the last collar under the back of the skull, clear of the cheek.
// Solve from that socket back into the shell at constant length.
const neckLength = 28.65
function lookingBack(base, shell, skull, head, greet) {
  const lean = greet * (2 - greet)
  const nape = at(skull, head, -3 * lean, -7 * lean, 8 + 6.5 * lean)
  const shoulder = at(base, shell, -17 * lean, -5 * lean, 0)
  const d = unit(shoulder.x - nape.x, shoulder.y - nape.y, shoulder.z - nape.z)
  const joint = segment(nape, xyz(nape.x + d.x * neckLength, nape.y + d.y * neckLength, nape.z + d.z * neckLength))
  // Both rotations point along the bone. Turn the belly plates with it
  // to keep the gold underside facing down as the shoulder swings out.
  const upright = rotation(Math.atan2(d.x, d.z), -Math.acos(-d.y))
  joint.q = mixQuat(joint.q, upright, lean)
  return joint
}

export function titanPose(t, welcome = false, highland = false) {
  const root = deckPose(t)
  const awake = ease(0.95, 7.28, t)
  const poses = [root]
  const s = t - start,
    a = (s / stepSeconds) * TAU,
    walk = ease(-0.6, 2.1, s)
  for (let i = 0; i < 4; i++) {
    const [x, z] = tracks[i]
    const foot = footPose(t, i)
    const hip = at(root.p, root.q, x * 33, -11.5, z * 37)
    poses.push(...limb(hip, foot, x, z, awake))
  }
  // A stone animal unfolds its neck through a sheltered arch on the north
  // face. The water covers the face while the island is asleep.
  const emergence = highland ? stoneTop * ease(0.341, 3.172, t) : 0
  const neck = at(root.p, root.q, 0, -11.96 + emergence, -59.5)
  const yaw = walk * (0.112 * Math.sin(a - 0.865) + 0.072 * Math.sin(0.39 * a))
  const angle =
    -0.358 +
    0.931 * smooth(0.14, 4.63, t) +
    0.146 * pulse(1.45, 3.93, 5.52, t) -
    0.088 * pulse(5.42, 6.98, 8.46, t) +
    walk * (0.049 * Math.sin(2 * a - 1.18) + 0.044 * Math.sin(0.7 * a))
  const greet = welcome ? glanceBack(t) : 0
  const top = at(neck, rotation(yaw - 0.15 * greet, angle + 0.115 * greet), 0, 0, -neckLength)
  const head = rotation(
    yaw * 1.36 - greet * 1.78,
    -0.156 -
      greet * 0.087 +
      0.095 * awake +
      0.212 * pulse(2.16, 4.71, 6.32, t) +
      (0.057 * Math.sin(2 * a - 1.91) - 0.018 * Math.cos(4 * a - 1.016)) * walk,
    -0.047 * Math.sin(a - 0.79) * walk - greet * 0.113,
  )
  const skull = at(top, head, 0, 0, -8)
  skull.z -= greet
  poses.push(greet ? lookingBack(neck, root.q, skull, head, greet) : segment(top, neck))
  poses.push(pt(skull, head))
  let prev = at(root.p, root.q, 0, -12.5, 46)
  for (let i = 0; i < 4; i++) {
    const length = 15.4
    const wag = walk * (0.193 + 0.083 * i) * Math.sin(a - 0.664 * i - 0.327)
    const dip =
      0.09 +
      0.103 * i +
      awake * 0.118 +
      0.119 * pulse(3.51 + i * 0.25, 6 + i * 0.25, 7.6 + i * 0.25, t) +
      walk * 0.068 * Math.sin(2 * a - 0.99 * i)
    const next = xyz(
      prev.x + Math.sin(wag) * length * Math.cos(dip),
      prev.y - length * Math.sin(dip),
      prev.z + Math.cos(wag) * length * Math.cos(dip),
    )
    poses.push(segment(prev, next))
    prev = next
  }
  return poses
}

// Contact boxes and visible masonry share an articulated root per cluster.
// Subdivision changes seam density, never the silhouette or contact volume.
export function packTitan(budget = 2000) {
  if (!counts.includes(budget)) throw Error('Choose a measured brick count')
  const groups = [],
    packs = []
  function group(label) {
    const g = { label, hulls: [], bricks: [] }
    groups.push(g)
    return g
  }
  function hull(g, x, y, z, w, h, d) {
    g.hulls.push({ x, y, z, w, h, d })
  }
  function tile(g, x, y, z, w, h, d, weight, color, part) {
    packs.push({ g, x, y, z, w, h, d, weight, color, part })
  }
  function block(g, x, y, z, w, h, d, weight, color) {
    hull(g, x, y, z, w, h, d)
    tile(g, x, y, z, w, h, d, weight, color)
  }
  const shell = group('Deck')
  block(shell, 0, -2, 0, deck.w, 4, deck.d, 320, 0)
  hull(shell, 0, -7.6, 0, 89, 8, 114)
  hull(shell, 0, -15, 0, 76, 7, 100)
  hull(shell, 0, -21, 0, 55, 6, 79)
  tile(shell, 0, -5.32, 0, 81, 2.7, 117, 58, 2)
  tile(shell, 0, -9.42, 0, 79, 5.5, 110, 114, 1)
  tile(shell, 0, -15.71, 0, 69, 7.1, 93, 89, 2)
  tile(shell, 0, -21.7, 0, 56, 5, 75, 73, 3)
  tile(shell, 0, -25.86, 0, 45, 3.44, 54, 45, 4)
  for (const s of side) {
    block(shell, s * (deck.w + 0.2) * 0.5, 0.625, 0, 0.2, 1.25, deck.d, 16, 3)
    block(shell, 0, 0.625, s * (deck.d + 0.2) * 0.5, deck.w + 0.4, 1.25, 0.2, 11, 3)
    for (let i = -1; i <= 1; i++) block(shell, 24 * s, 1.1, i * 32, 4, 2.2, 5, 3, 3)
    for (let i = -4; i <= 4; i++) {
      const end = Math.abs(i),
        x = 42.2 - Math.max(0, end - 2) * 1.52
      const y = 1.63 * Math.cos(i * 0.68)
      tile(shell, x * s, -6.64 + 0.32 * y, i * 11.92, 6.3, 4.94, 11.46, 3, i % 2 === 0 ? 6 : 1)
      tile(shell, x * s, -4.04 + 0.32 * y, i * 11.92, 6.57, 0.94, 11.55, 2, 0)
      tile(shell, x * s, -9.51 + 0.32 * y, i * 11.92, 5.44, 1.12, 10.98, 1, 3)
      if (end <= 2) {
        // The Heart belongs inside the Act 4 chamber. Outside, only the
        // seams under the five middle scutes can light up after the rise.
        // Zero subdivision weight keeps each aperture whole at every budget.
        const slot = 8.82 - 1.63 * end
        const seam = -9.54 + 0.32 * y
        tile(shell, s * (x + 2.77), seam, i * 11.92, 0.45, 1.18, slot + 0.72, 0, 4)
        tile(shell, s * (x + 3.01), seam, i * 11.92, 0.16, 0.81, slot, 0, 4, 'vent')
        tile(shell, s * (x - 2.1), -12.61 + y * 0.4, i * 11.91, 6.29, 5.5, 11.23, 4, 2)
        tile(shell, s * (x - 4.16), -16.42 + y * 0.6, i * 11.91, 6.61, 4.7, 10.91, 3, 3)
      }
    }
    for (let x = -2; x <= 2; x++) {
      const q = Math.abs(x)
      tile(shell, x * 13.34, -6.58, s * (57.49 - q), 12.8, 6.92, 6.8, 4, 6)
      tile(shell, x * 13.34, -3.46, s * (57.76 - q), 13, 1.51, 7.3, 2, 0)
    }
    for (const z of side) {
      tile(shell, 32 * s, -10, z * 40, 14.1, 6.4, 23, 6, 2)
      tile(shell, 31 * s, -13, z * 37, 11.8, 5.6, 25.4, 4, 4)
    }
  }
  for (let i = 0; i < 4; i++) {
    const [s, z] = tracks[i]
    const big = z === -1 ? 1.06 : 1
    const shoulder = group('Hip ' + i)
    hull(shoulder, 0, 0, 0, 18, upper + 0.6, 17)
    tile(shoulder, 0, 1.6, 0, 17.2 * big, upper - 3, 16.5 * big, 43, 2)
    tile(shoulder, 0, 7, 0, 18.3 * big, 10, 18.45 * big, 19, 1)
    tile(shoulder, s * 8.2, 6.31, 0, 4.08, 11.55, 15.69, 7, 6)
    tile(shoulder, s * 8.77, 8.55, 0, 4.15, 2.35, 15.9, 3, 0)
    tile(shoulder, s * 7.56, -0.85, 0, 4.36, 3.59, 13.78, 5, 1)
    tile(shoulder, 0, -10.31, 0, 13.29, 8.8, 12.5, 12, 3)
    const shin = group('Shin ' + i)
    hull(shin, 0, 0, 0, 13.2, lower + 0.4, 14.2)
    tile(shin, 0, 0.47, 0, 13.4, lower - 2, 13.2, 32, 3)
    tile(shin, 0, 13.9, 0, 15, 10, 12.9, 11, 4)
    tile(shin, 7.98 * s, 13.5, 0, 2.99, 8.99, 9.22, 4, 1)
    tile(shin, 9.68 * s, 13.5, 0, 1.1, 5.01, 5.3, 2, 5)
    tile(shin, 0, 4.55, -5.55, 13.88, 7.81, 4.76, 8, 2)
    tile(shin, 0, -3.68, -4.96, 13.64, 7.89, 4.48, 8, 2)
    tile(shin, 0, -10.44, 0, 14.84, 3.73, 14.61, 7, 4)
    tile(shin, 0, -11.84, 0, 14.89, 1.03, 14.72, 3, 5)
    tile(shin, 0, -14.81, 0, 11.29, 5.5, 11.44, 6, 3)
    const paw = group('Foot ' + i)
    hull(paw, 0, -0.52, -1.48, 18.28, 10.17, 22.59)
    tile(paw, 0, -4.39, -1.62, 18.19, 2.42, 21.89, 12, 4)
    tile(paw, 0, -0.75, -1.55, 18.68, 5.31, 19.57, 17, 2)
    tile(paw, 0, 2.57, 0.48, 16.28, 3.21, 16.05, 9, 1)
    for (let a = -1; a <= 1; a++) {
      tile(paw, a * 6, -2.01, -10.67 + Math.abs(a), 5.47, 5.9, 5.54, 2, 3)
      tile(paw, a * 6, -1.19, -12.99 + Math.abs(a), 5.14, 3.18, 3.28, 1, 0)
    }
  }
  const neck = group('Neck')
  hull(neck, 0, 0, 0, 20.3, 29.1, 19)
  tile(neck, 0, 0, 0, 17, 29.47, 16, 34, 3)
  for (let i = 0; i < 4; i++) {
    tile(neck, 0, -10.9 + i * 7.34, 0.83, 22 - i * 0.96, 6.33, 20 - i * 0.75, 12, 2)
    tile(neck, 0, -12.84 + i * 7.34, 1.49, 22.45 - 0.96 * i, 1.5, 20.59 - 0.75 * i, 5, 1)
  }
  const head = group('Head')
  hull(head, 0, 1.27, 0, 27, 19, 26)
  hull(head, 0, -2.9, -12.3, 21.5, 9.5, 11.65)
  tile(head, 0, 0.6, -0.21, 24.93, 17.28, 23.59, 58, 2)
  tile(head, 0, 8.92, -0.68, 22.28, 4.76, 21.94, 23, 1)
  tile(head, 0, 11.54, 0.65, 16, 2.51, 15.8, 15, 6)
  tile(head, 0, -2, -11.18, 21.3, 8.89, 13.11, 28, 1)
  tile(head, 0, -4.87, -11.72, 21.43, 3.69, 12.59, 9, 4)
  tile(head, 0, -7.08, -10.43, 20.47, 3.56, 13.67, 23, 0, 'mouth')
  tile(head, 0, -9.24, -4.36, 16.78, 2.71, 17.96, 14, 1, 'mouth')
  for (const s of side) {
    hull(head, s * 12, 3.3, -6.7, 5.12, 9.8, 13)
    // Raked sockets keep both eyes legible even when walking at the camera.
    tile(head, s * 11.98, 2.03, -9.41, 5.12, 9.49, 13.26, 4, 4, 'socket')
    tile(head, s * 14.43, 2.08, -9.41, 1.21, 7.18, 10.19, 0.4, 5, 'rim')
    tile(head, s * 15.01, 2.08, -9.41, 1.04, 5.79, 8.69, 0.1, 7, 'eye')
    tile(head, s * 15.62, 2.05, -9.41, 0.51, 4.73, 4.59, 0.1, 9, 'pupil')
    tile(head, s * 15.9, 3.32, -10.36, 0.37, 1.59, 1.53, 0.1, 10, 'glint')
    tile(head, s * 12.36, 7.24, -9.43, 7.39, 3.12, 14.55, 3, 6, 'brow')
    tile(head, s * 12.85, 9.16, -9.34, 7.66, 1.42, 14.98, 2, 0, 'brow')
    tile(head, s * 12.1, -3.26, 0.66, 4.83, 6.12, 10.61, 7, 3)
    tile(head, s * 6.41, 2.52, -14.46, 4.07, 1.85, 4.63, 2, 3)
    tile(head, s * 6.35, 2.78, -16.62, 2.1, 1.13, 0.94, 1, 4)
    tile(head, s * 11.05, 5.34, 7.33, 6.25, 7.57, 11.34, 7, 1)
  }
  for (let i = 0; i < 4; i++) {
    const tail = group('Tail ' + i),
      width = 24.5 - i * 5.25,
      depth = 19 - i * 4.16
    hull(tail, 0, 0, 0, width, 15.4, depth)
    tile(tail, 0, 0, 0, width, 15.7, depth, 35 - 8 * i, 2)
    tile(tail, 0, 1.87, depth * 0.44, width * 0.75, 11.78, depth * 0.36, 9 - 2 * i, 6)
    tile(tail, 0, 5.9, 0, width + 1, 2.18, depth + 1, 7 - i, 3)
  }
  const sum = packs.reduce((s, p) => s + p.weight, 0)
  let cursor = 0,
    done = 0
  for (const p of packs) {
    cursor += p.weight
    const end = Math.round(((budget - packs.length) * cursor) / sum)
    const first = p.g.bricks.length
    split(p.g.bricks, p.color, end - done + 1, p.x, p.y, p.z, p.w, p.h, p.d)
    if (p.part) for (let j = first; j < p.g.bricks.length; j++) p.g.bricks[j].part = p.part
    done = end
  }
  return groups
}
function split(arr, color, n, x, y, z, w, h, d) {
  if (n === 1) {
    arr.push({ x, y, z, w, h, d, color })
    return
  }
  const a = Math.floor(n / 2),
    b = n - a,
    f = a / n,
    g = 1 - f
  if (h >= w && h >= d) {
    split(arr, color, a, x, y - (h * g) / 2, z, w, h * f, d)
    split(arr, color, b, x, y + (h * f) / 2, z, w, h * g, d)
  } else if (w >= d) {
    split(arr, color, a, x - (w * g) / 2, y, z, w * f, h, d)
    split(arr, color, b, x + (w * f) / 2, y, z, w * g, h, d)
  } else {
    split(arr, color, a, x, y, z - (d * g) / 2, w, h, d * f)
    split(arr, color, b, x, y, z + (d * f) / 2, w, h, d * g)
  }
}

// The exterior is a welded static island until activation. The *same* colliders
// are then moved by the articulated rig. The nested rider space always solves
// contacts in deck coordinates, never subtracting two large world positions.
export class Titan {
  constructor(R, world, budget, highland = false, age = 0) {
    this.highland = highland
    this.R = R
    this.world = world
    this.time = age
    this.moving = false
    this.groups = packTitan(budget)
    if (highland) {
      this.groups[0].hulls.push({ x: 0, y: stoneTop * 0.5, z: 0, w: 76, h: stoneTop, d: 118 })
    }
    const pose = titanPose(age, false, highland)
    this.bodies = this.groups.map((g, i) => {
      const { p, q } = pose[i]
      const rb = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.x, p.y, p.z).setRotation(q))
      for (const h of g.hulls)
        world.createCollider(
          R.ColliderDesc.cuboid(h.w / 2, h.h / 2, h.d / 2)
            .setTranslation(h.x, h.y, h.z)
            .setCollisionGroups(0x00020002),
          rb,
        )
      return rb
    })
  }
  start() {
    if (this.moving) return
    this.moving = true
    for (const rb of this.bodies) rb.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true)
  }
  step(delta) {
    if (!this.moving) return
    this.time += delta
    const transforms = titanPose(this.time, this.welcome, this.highland)
    for (let i = 0; i < transforms.length; i++) {
      this.bodies[i].setNextKinematicTranslation(transforms[i].p)
      this.bodies[i].setNextKinematicRotation(transforms[i].q)
    }
  }
}
