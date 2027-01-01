// The jack and the host share these geometric tests. They never read a
// learned choice, a level number or a preset name.
import { clamp, forward, gripOffset, openFace, twist, wrap, spar, UNIT } from './parts.mjs'
import { at, rotate } from './math.mjs'

export function sightIssue(a) {
  if (!a.eye) return 'No Eye yet. Without sight your companion wanders.'
  if (!a.eyes.length) return 'The eye is blocked. Rotate it to face open space.'
  if (a.eye.r === 2) return 'I can only see behind me. Turn an Eye toward the path.'
  return ''
}

// A side lens can follow a path by crabbing along it. The chassis can yaw
// up to 56 degrees off the line of travel. A rear camera can look behind
// but cannot see a forward route even at full steering lock.
export const sidelong = a => (a.eye?.r % 2 === 1 && a.eyes.length ? -wrap(twist(a.eye)) * 0.62 : 0)
export function footIssue(a) {
  const n = a.legs.length - a.soles.length
  if (n)
    return (
      (n === 1 ? 'One leg hangs clear. Lower its joint' : 'Some legs hang clear. Lower their joints') +
      ' or lengthen the short legs.'
    )
  const sideways = a.soles.filter(l => l.r % 2 === 1).length
  if (sideways) return 'Sideways feet have less grip. Rotate the toes toward the snout.'
  if (a.turnedFeet) return 'Backward feet give a shorter push. Rotate the toes toward the snout.'
  return ''
}

// Clip a sight segment in stud space. A lens can have a clear center
// line yet lose an off-axis target behind a shoulder or under a brow.
function intersects(from, delta, x, y, z, hx, hy, hz) {
  let lo = 0,
    hi = 1
  for (const [d, p, h] of [
    [delta.x, x - from.x, hx],
    [delta.y, y - from.y, hy],
    [delta.z, z - from.z, hz],
  ]) {
    if (Math.abs(d) < 1e-8) {
      if (Math.abs(p) > h) return false
    } else {
      const a = (p - h) / d,
        b = (p + h) / d
      lo = Math.max(lo, Math.min(a, b))
      hi = Math.min(hi, Math.max(a, b))
      if (hi < lo) return false
    }
  }
  return true
}
function occludes(b, from, d) {
  const leg = b.kind === 'leg'
  if (intersects(from, d, b.x, b.y + (leg ? 0.34 : 0), b.z, 0.48, leg ? 0.16 : 0.48, 0.48)) return true
  if (b.kind !== 'wing') return false
  const r = spar(b)
  return intersects(from, d, r.x, b.y, r.z, r.rx, 0.09, r.rz)
}
// Both roaming and final pickup use the same cones. Transform the target
// once, then try each exposed lens, accounting for chassis pitch and roll.
export function sees(pet, target, object = null) {
  const { a, rb } = pet
  if (!a.eyes.length) return false
  const p = rb.translation(),
    q = rb.rotation()
  const v = rotate(
    { x: -q.x, y: -q.y, z: -q.z, w: q.w },
    { x: target.x - p.x, y: (target.y ?? p.y) - p.y, z: target.z - p.z },
  )
  for (const b of a.eyes) {
    const f = forward(b)
    const from = { x: b.x + 0.57 * f.x, y: b.y, z: b.z + 0.57 * f.z }
    const delta = { x: v.x / a.u - from.x, y: v.y / a.u - from.y, z: v.z / a.u - from.z }
    const dot = delta.x * f.x + delta.z * f.z
    if (dot <= Math.hypot(delta.x, delta.y, delta.z) * 0.42) continue
    if (pet.design.cells.some(c => c !== b && occludes(c, from, delta))) continue
    if (object?.blocked?.(at(p, q, from.x * a.u, from.y * a.u, from.z * a.u), target)) continue
    return true
  }
  return false
}

// Test the approach down the jaw axis, then the volume of the object
// at the closed grip. A one-stud slot may take the key but jam the core.
export function jawIssue(d, radius = 0) {
  const j = d.cells.find(b => b.kind === 'jaw')
  if (!j) return 'There’s no jaw to pick it up.'
  if (!openFace(d, j)) return 'The jaw is blocked. Turn it or clear the bricks in front.'
  if (!radius) return ''
  const tip = gripOffset(j, radius / d.unit)
  const reach = Math.max(0, radius / d.unit - 0.06)
  for (const b of d.cells) {
    if (b === j) continue
    const leg = b.kind === 'leg'
    const dx = Math.max(0, Math.abs(tip.x - b.x) - 0.48)
    const dz = Math.max(0, Math.abs(tip.z - b.z) - 0.48)
    const dy = Math.max(0, Math.abs(tip.y - b.y - (leg ? 0.34 : 0)) - (leg ? 0.16 : 0.48))
    if (dx * dx + dy * dy + dz * dz < reach * reach)
      return 'The load won’t fit in the jaw. Move the jaw farther out or clear space around it.'
  }
  return ''
}
// The jaws close on the rim of the prize. The only extra vertical
// reach comes from bending working legs, limited by belly clearance.
export const keyRadius = 0.071
export const biteReach = (a, radius) => radius + 0.37 * a.u + 0.01
export const crouchRange = a => clamp(a.stance + a.low - 0.19 * a.u, 0, Math.min(a.leg * 0.47, 1.38) * a.u)
export function biteGap(a, radius) {
  const restingTip = a.stance + a.u * (gripOffset(a.jaw).y - 0.066 * a.leg)
  return (restingTip - crouchRange(a) - radius - biteReach(a, radius)) / a.u
}
// Keep a little clearance for reaching forward when the feet are planted.
export const aboveLoad = (a, radius) => biteGap(a, radius) > -0.06

// The seated rider's capsule is also the volume the build must leave
// clear beside and above a saddle. The host checks again for each rider.
export const rider = { half: 0.35, radius: 0.31, height: 0.67 }
export function seatBlocked(d, s) {
  const u = d.unit
  return d.cells.some(c => {
    if (c.y <= s.y) return false
    const dx = Math.max(0, Math.abs(c.x - s.x) - 0.48) * u
    const dz = Math.max(0, Math.abs(c.z - s.z) - 0.48) * u
    const dy = Math.max(0, Math.abs((c.y - s.y - 0.5) * u - rider.height) - 0.48 * u - rider.half)
    if (Math.hypot(dx, dy, dz) < rider.radius) return true
    if (c.kind !== 'wing') return false
    const edge = spar(c)
    return (
      Math.hypot(
        Math.max(0, Math.abs(edge.x - s.x) - edge.rx) * u,
        Math.max(0, Math.abs((c.y - s.y - 0.5) * u - rider.height) - 0.09 * u - rider.half),
        Math.max(0, Math.abs(edge.z - s.z) - edge.rz) * u,
      ) < rider.radius
    )
  })
}
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) >= 2
export function chooseSeat(d, seats, people) {
  const empty = seats.filter(s => !people.some(p => p.seat === s))
  if (!empty.length) return { issue: 'Fit a spare saddle on top of the body.' }
  if (d.unit !== UNIT[2]) return { issue: 'A rider needs the large frame.' }
  const clear = empty.filter(s => !seatBlocked(d, s))
  if (!clear.length) return { issue: 'No shoulder room. Clear the bricks beside the saddle.' }
  // Among four sockets at most, take the first of the largest compatible
  // group. This also works if the middle saddle was placed first.
  let best = []
  function extend(row, options) {
    if (row.length > best.length) best = row
    for (let i = 0; i < options.length; i++) {
      const next = options[i]
      extend(
        [...row, next],
        options.slice(i + 1).filter(b => apart(next, b)),
      )
    }
  }
  extend(
    [],
    clear.filter(s => people.every(p => apart(s, p.seat))),
  )
  return best.length ? { index: seats.indexOf(best[0]) } : { issue: 'Leave an empty stud between riders.' }
}
