import { hall } from './lock-layout.mjs'
import {
  UNIT,
  layoutError,
  anatomy,
  blank,
  clamp,
  xyz,
  copy,
  openFace,
  gripOffset,
  wingAxis,
  dirs,
  spar,
  ease,
} from './parts.mjs'

import { sightIssue, footIssue, jawIssue, aboveLoad, biteGap, keyRadius, sidelong, seatBlocked } from './fit.mjs'
import { support, supportTip } from './support.mjs'

// No example bodies or saved lab designs are accepted as a source of parts.
// A tray defines materials and a budget. The world evaluates the resulting machine.
export const trays = [
  {
    gate: 1,
    title: 'The Tiny Scout',
    zone: 'Drain Gate',
    goal: 'Bring the key back through the drain.',
    target: 'the key',
    budget: 12,
    scales: 1,
    add: ['brick', 'mini', 'eye', 'jaw'],
    limits: { brick: 9, mini: 4, eye: 2, jaw: 1 },
    hint: 'Small legs fit under the bars. Keep the Eye clear and the Jaw low enough to pick up the key. Curious scouts notice the switch beside the drain.',
  },
  {
    gate: 2,
    title: 'The Balanced Hauler',
    zone: 'Broken Climb',
    goal: 'Carry the stone core up the steps.',
    target: 'the core',
    budget: 40,
    scales: 2,
    add: ['stride', 'ballast'],
    limits: { brick: 36, mini: 6, stride: 6, eye: 3, jaw: 1, ballast: 4 },
    hint: 'Rear weight balances the core. A careful hauler may notice the shallow stairs along the sides.',
  },
  {
    gate: 3,
    phase: 'A',
    title: 'The First Glide',
    zone: 'Sky Canyon',
    goal: 'Glide to the meadow and cross the falling bridge.',
    target: 'the landing',
    budget: 60,
    scales: 3,
    add: ['fin'],
    limits: { brick: 56, mini: 6, stride: 8, eye: 4, jaw: 1, ballast: 4, fin: 4 },
    hint: 'Glide with short wings. At the bridge the gold light means go. Watch the brake and the little keeper too.',
  },
  {
    gate: 3,
    phase: 'B',
    title: 'The Winged Flyer',
    zone: 'Sky Canyon',
    goal: 'Reach the latch across the gorge.',
    target: 'the latch',
    budget: 112,
    scales: 3,
    add: ['wing', 'seat'],
    limits: { brick: 108, mini: 6, stride: 8, eye: 4, jaw: 1, ballast: 6, fin: 4, wing: 8, seat: 4 },
    hint: 'Long wings lift a rider. If the load is heavy, see if your companion will follow the rising air.',
  },
  {
    gate: 4,
    title: 'The Silent Vault',
    zone: 'Inner chamber',
    goal: 'Restore both circuits in the vault.',
    target: 'the spark',
    budget: 128,
    scales: 3,
    add: ['coil'],
    limits: { brick: 124, mini: 6, stride: 8, eye: 4, jaw: 1, ballast: 8, fin: 4, wing: 8, seat: 4, coil: 1 },
    hint: 'The spark’s way is low and only fits a small body, such as your Tiny Scout. My bodies in Build keeps it. The keeper’s way is taller, behind a gate. They open it for a friend who asked for their help at the falling bridge. Then fly a coil to the socket.',
  },
]
export const gateLabel = k => String(k.gate) + (k.phase || '')
export const done = trays.length
export const kit = n => trays[clamp(n, 0, done - 1)]
export const scaleNames = ['Tiny', 'Standard', 'Large']
export const materials = {
  brick: { label: 'Brick', kind: 'brick', desc: 'Tap any free face to extend your body.' },
  mini: { label: 'Mini leg', kind: 'leg', n: 1.25, desc: 'Tap a piece to hang a leg underneath it.' },
  eye: { label: 'Eye', kind: 'eye', desc: 'Face the Eye down the path. Side views make your scout turn.' },
  jaw: { label: 'Jaw', kind: 'jaw', desc: 'Tap a front face. Keep the mouth close to the floor.' },
  stride: { label: 'Long leg', kind: 'leg', n: 2.65, desc: 'Tap a piece to fit or replace a leg below it.' },
  ballast: {
    label: 'Weight',
    kind: 'ballast',
    desc: 'One weight balances six bricks. Place it behind the legs.',
  },
  fin: {
    label: 'Glider',
    kind: 'wing',
    n: 1.9,
    desc: 'Tap opposite side faces. Short wings glide downhill.',
  },
  wing: { label: 'Wing', kind: 'wing', n: 5.8, desc: 'Tap opposite side faces. Long wings can climb.' },
  seat: { label: 'Saddle', kind: 'seat', desc: 'Tap a top face and leave room above for a rider.' },
  coil: { label: 'Coil', kind: 'coil', desc: 'Tap a face. This connects a charged Heart to the socket.' },
  rotate: { label: 'Rotate', kind: 'rotate', desc: 'Tap a piece to turn it 90°. Tap again to keep turning.' },
  erase: { label: 'Remove', kind: 'erase', desc: 'Tap a piece to remove it. The rest must stay connected.' },
}
export function tag(b) {
  if (b.kind === 'wing') return b.n <= 2.25 ? 'fin' : 'wing'
  if (b.kind === 'leg') return b.n <= 1.45 ? 'mini' : 'stride'
  return b.kind
}
export function counts(d) {
  const n = {}
  for (const b of d.cells) n[tag(b)] = (n[tag(b)] || 0) + 1
  return n
}
export const starter = () => ({ ...blank(), unit: UNIT[0] })
export function limits(d, stage) {
  const error = layoutError(d)
  if (error) return error
  const k = kit(stage)
  if (d.cells.length > k.budget) return 'This tray holds ' + k.budget + ' pieces, including the Heart.'
  if (UNIT.indexOf(d.unit) >= k.scales) return 'That frame is still locked.'
  const n = counts(d)
  for (const [key, v] of Object.entries(n)) {
    if (key === 'heart') continue
    const label = materials[key].label
    if (!k.limits[key]) return label + ' is still locked.'
    if (v > k.limits[key]) return label + ' limit reached (' + k.limits[key] + ').'
  }
  for (const b of d.cells) {
    if (b.kind === 'leg' && b.n < 0.8) return 'Legs need at least 0.8 studs of clearance.'
    if (!['leg', 'wing'].includes(b.kind) && b.n !== 0) return 'Only joints can be resized.'
    if (b.kind === 'seat' && d.cells.some(c => c.x === b.x && c.z === b.z && c.y > b.y))
      return 'Leave space above each saddle.'
    if (b.kind === 'wing') {
      const axis = wingAxis(b)
      if (
        d.cells.some(c => {
          if (c.y !== b.y || c === b) return false
          const dx = c.x - b.x,
            dz = c.z - b.z,
            along = dx * axis.x + dz * axis.z
          return dx * axis.z === dz * axis.x && along > 0 && along < b.n + 1
        })
      )
        return 'Leave the wing path clear.'
    }
  }
  return ''
}
export function designFor(d, stage) {
  return limits(d, stage) ? starter() : copy(d)
}
export const hasSight = d => d.cells.some(b => b.kind === 'eye' && openFace(d, b))
export const hasBite = (d, radius = 0) => !jawIssue(d, radius)
export const stoneMass = 7.6
export const stoneRadius = 0.31
export const stairs = [0.35, 0.43, 0.4, 0.46, 0.35, 0.41, 0.43, 0.38, 0.43, 0.38, 0.36, 0.42]
const highestStep = Math.max(...stairs)
export const socketPad = { floor: 16.56, reach: 1.68 }
const ankleMargin = a => highestStep + 0.18 * a.u
// A workshop estimate only. The collision between the actual carried stone,
// leg housings and steps decides the climb. A rigid riser raises the cargo
// without giving the ankle extra travel. A low jaw has the inverse tradeoff.
export function haulProfile(a) {
  const { u, jaw } = a
  if (!jaw || !a.legs.length) return null
  const moment = leverage(a)
  const arm = gripOffset(jaw, stoneRadius / u).z
  const footing = coreSupport(a)
  const pitch = clamp(0.114 * moment, -0.185, 0.1)
  const height = a.stance + u * (jaw.y - 0.34 - 0.066 * a.leg - arm * Math.sin(pitch))
  const gap = height - stoneRadius
  const ankle = a.leg * u * 0.934 - 0.21 * u
  const step = Math.max(0, Math.min(ankle, gap + stoneRadius * 0.45))
  const tooHigh = aboveLoad(a, stoneRadius)
  const short = a.soles.filter(j => j.n <= 1.45).length
  const hint = tooHigh
    ? 'The jaw sits above the core. Move it down one brick or shorten the rigid supports.'
    : Math.abs(moment) > 0.81
      ? moment < 0
        ? 'The core pulls the nose down. Move weight behind the feet.'
        : 'Too much weight at the back. Remove a weight or move it closer to the feet.'
      : footing.unstable
        ? coreTip(footing)
        : step >= highestStep - 0.014
          ? gap < highestStep - stoneRadius * 0.32
            ? 'The core may clip a step. Raise the jaw or lengthen the legs a little.'
            : ankle < ankleMargin(a)
              ? 'The feet may catch an edge. Lengthen the working legs a little.'
              : a.spread > 0.6
                ? 'Uneven legs rock the core. Match the lengths of the legs that touch down.'
                : ''
          : u === UNIT[0]
            ? 'The Tiny frame rides low. Select Standard, then use Long leg on each foot.'
            : short > 0
              ? 'Choose Long leg, then tap ' +
                (short === 1 ? 'the short leg.' : 'each short leg. Rigid bricks raise the body but don’t bend.')
              : ankle < highestStep
                ? 'The joints are short. Increase Long leg length and tap the feet to refit them.'
                : 'The core hangs low. Raise the jaw or lengthen the legs a little.'
  return { moment, step, height, gap, ankle, tooHigh, short, hint, footing }
}
export function climbHint(a) {
  const h = haulProfile(a)
  if (a.u === UNIT[0])
    return 'The Tiny frame caught on the stairs. Switch to Standard and refit the feet with Long leg.'
  if (h?.short) return 'The short joints hit the stairs. Select Long leg and tap each short foot.'
  if (a.spread > 0.6) return 'The core rocked into a step. Match the lengths of the legs that touch down.'
  if (h?.ankle < ankleMargin(a)) return 'The feet caught on the steps. Set Long leg near 2.65 and tap each foot.'
  if (h?.gap < highestStep)
    return a.leg < materials.stride.n
      ? 'The core hit a step. Set Long leg near 2.65 and tap each foot.'
      : 'The core hit a step. Raise the jaw or lift the body on longer legs.'
  return 'The body caught on the stairs. Try matching leg lengths and checking for low bricks.'
}
export const coilExposed = d => {
  const coil = d.cells.find(b => b.kind === 'coil')
  // A face must have a straight path to the exterior. An empty stud
  // trapped inside a sealed box is no use to the socket.
  return (
    !!coil &&
    dirs.some(([x, y, z]) => {
      if (!y) return openFace(d, coil, { x, z })
      return !d.cells.some(p => {
        if ((p.y - coil.y) * y <= 0) return false
        if (p.x === coil.x && p.z === coil.z) return true
        if (p.kind !== 'wing') return false
        const b = spar(p)
        return Math.abs(b.x - coil.x) <= b.rx && Math.abs(b.z - coil.z) <= b.rz
      })
    })
  )
}
export const passengerMass = 24
// Signed error from center of support, including the mouth's load. A tail
// made of ordinary pieces can do the same job as a dense counterweight.
export function coreSupport(a) {
  return support(a, [{ ...gripOffset(a.jaw, stoneRadius / a.u), mass: stoneMass }])
}
export function coreTip(footing) {
  return Math.abs(footing.x) > Math.abs(footing.z)
    ? 'The core tips the body sideways. Move the jaw inward or add a foot under it.'
    : footing.unstable && footing.z < 0
      ? 'The load makes me nose-heavy. Move a leg forward or add a tail.'
      : supportTip(footing)
}
export function leverage(a, cargo = stoneMass) {
  if (!a.soles.length || !a.jaw) return 0
  const mid = a.soles.reduce((s, l) => s + l.z, 0) / a.soles.length
  // Two staggered rows have a longer base than a single axle. Include
  // the contact patch itself when measuring the lever about the feet.
  const width = 1 + Math.max(...a.soles.map(l => Math.abs(l.z - mid)))
  const moment = a.mass * a.dz + cargo * (gripOffset(a.jaw, stoneRadius / a.u).z - mid)
  return moment / ((a.mass + cargo) * Math.sqrt(width))
}
// First moments of the wing panels and the loaded body. The Heart can trim
// a little mismatch. It cannot cancel an arbitrarily large turning couple.
export function wingProfile(a, riders = 0) {
  const loads = Array.isArray(riders) ? riders : a.seats.slice(0, riders)
  const gross = a.mass + (Array.isArray(riders) ? riders.length : riders) * passengerMass
  const cm = axis => (a.mass * a.cm[axis] + loads.reduce((s, w) => s + w[axis] * passengerMass, 0)) / gross
  const side = sign => {
    let area = 0,
      y = 0,
      z = 0,
      x = 0,
      powered = false
    for (const w of a.wings) {
      if (wingAxis(w).x !== sign || a.jammed.includes(w)) continue
      const size = w.n * (w.n > 2.25 ? 1.28 : 1)
      area += size
      y += w.y * size
      z += w.z * size
      x += (w.x + sign * w.n * 0.5) * size
      powered ||= w.n > 2.25
    }
    return { area, y: y / (area || 1), z: z / (area || 1), x: x / (area || 1), powered }
  }
  const l = side(-1),
    r = side(1),
    pair = Math.min(l.area, r.area)
  const clash = 'The wings cross. Rotate one or move its joint to clear the other.'
  if (!pair)
    return {
      lift: 0,
      roll: Math.sign(r.area - l.area),
      pitch: 0,
      advice: a.jammed.length
        ? clash
        : a.wings.length
          ? 'Give each side a wing pointing outward.'
          : 'Add a wing on each side.',
    }
  const dy = r.y - l.y,
    dz = r.z - l.z
  const skew = Math.hypot(dz, dy * 1.04)
  const cant = (r.area - l.area) / Math.max(r.area, l.area)
  const offset = (l.x + r.x) * 0.5 - cm('x'),
    lead = (l.z + r.z) * 0.5 - cm('z')
  const drift = Math.hypot(offset * 1.32, lead)
  const mismatch = ease(1.02, 5.25, skew)
  const loading = ease(1.08, 3.66, drift)
  const span = ease(0.23, 0.72, Math.abs(cant))
  const lift =
    clamp((7.2 * pair * Math.pow(a.u / 0.28, 3)) / gross, 0, l.powered && r.powered ? 1.85 : 0.69) *
    (1 - 0.89 * mismatch) *
    (1 - 0.88 * loading) *
    (1 - 0.74 * span)
  const advice = a.jammed.length
    ? clash
    : mismatch > 0.25
      ? Math.abs(dz) >= Math.abs(dy)
        ? 'Line up the wings. One is too far behind the other.'
        : 'Mount the two wings at a similar height.'
      : span > 0.35
        ? 'One wing is doing most of the work. Lengthen the shorter one.'
        : loading > 0.32
          ? 'The wings lift too far from the weight. Move the load toward the wing roots.'
          : ''
  return {
    lift,
    advice,
    roll: clamp(cant + offset * 0.33 + dy * 0.09, -1, 1),
    pitch: clamp(-lead * 0.28, -1, 1),
  }
}
export const flight = (a, riders = 0) => wingProfile(a, riders).lift
export function balanceWings(pet, seats = []) {
  const { a } = pet
  a.mass = pet.baseMass
  a.trim = wingProfile(a, seats)
  a.lift = a.trim.lift
  a.mass += passengerMass * seats.length
}
// A single diagnosis drives the text and the markers in the jack. These
// are observations, never a veto on testing an experimental body.
// Check the builder's actual scout, including rigid spacers and how far
// the legs can crouch. Only offer a move if this Jaw can fit on a lower
// front face without displacing any other part or leaving a loose branch.
export function highBeak(a) {
  return !!a.jaw && !!a.legs.length && aboveLoad(a, keyRadius)
}
// A short-legged scout can sometimes dip the last fraction of a stud
// on a step. Warn before leaving the jack without ruling that out.
export function beakWarning(a) {
  if (!highBeak(a)) return ''
  return biteGap(a, keyRadius) > 0.18 ? 'Jaw too high for the key' : 'Jaw may miss the key'
}
export function scoutSight(d, a) {
  if (a.eye && !a.eyes.length && highBeak(a)) {
    // A single high jaw can explain both a blind scout and a missed key.
    // Don't blame the jaw if another piece would still block every lens.
    const withoutJaw = { cells: d.cells.filter(b => b.kind !== 'jaw') }
    if (withoutJaw.cells.some(b => b.kind === 'eye' && openFace(withoutJaw, b)))
      return 'My eye is blocked by the jaw. Lower it so I can see and reach the key.'
  }
  return sightIssue(a)
}
export function lowerBeak(d, a = anatomy(d)) {
  if (!highBeak(a)) return null
  const j = a.jaw
  const candidates = d.cells
    .filter(b => b !== j && b.kind !== 'leg' && b.y < j.y)
    .map(b => ({ x: b.x, y: b.y, z: b.z - 1 }))
    .sort(
      (p, q) => Math.hypot(p.x - j.x, p.y - j.y, p.z - j.z) - Math.hypot(q.x - j.x, q.y - j.y, q.z - j.z) || p.z - q.z,
    )
  const eyeWasClear = !sightIssue(a)
  for (const at of candidates) {
    const next = copy(d)
    Object.assign(
      next.cells.find(b => b.kind === 'jaw'),
      at,
    )
    if (limits(next, 0) || jawIssue(next, keyRadius)) continue
    const after = anatomy(next)
    if (aboveLoad(after, keyRadius) || support(after).unstable || (eyeWasClear && sightIssue(after))) continue
    return { next, at, drop: j.y - at.y }
  }
  return null
}
export function inspectFit(d, stage, { a = anatomy(d), riders = 0, lane = false, charged = !!a.coil } = {}) {
  const mark = (text, parts = []) => ({ text, parts })
  if (!a.legs.length)
    return mark(lane ? 'Place a Mini leg under your scout.' : 'No legs yet. A leg can attach beneath any brick.')
  const stance = support(a)
  const footing = supportTip(stance)
  const hanging = a.legs.filter(b => !a.soles.includes(b))
  if (footing) return mark(footing, stance.buried === 'wings' ? a.wings : hanging.length ? hanging : a.legs)
  const sight = stage === 0 && !lane ? scoutSight(d, a) : sightIssue(a)
  if (sight)
    return mark(
      sight,
      d.cells.filter(b => b.kind === 'eye'),
    )
  if (!lane && (stage < 2 || (stage === 4 && !charged))) {
    const name = stage === 1 ? 'core' : stage === 0 ? 'key' : 'spark'
    if (!a.jaw) return mark('It can find the ' + name + ' but has no jaw to lift it.')
    const radius = stage === 1 ? stoneRadius : stage === 0 ? keyRadius : 0.096
    const jam = jawIssue(d, radius)
    if (jam) return mark(jam, [a.jaw])
    if (stage === 0 && highBeak(a))
      return mark(beakWarning(a) + '. Try the front of a brick just above the feet.', [a.jaw])
    if (aboveLoad(a, radius)) return mark('The jaw sits too high. Lower it or shorten the supports.', [a.jaw])
    if (stage === 0 && (a.height > 0.77 || a.width > 1.14)) return mark('It may be too big for the drain.')
    if (stage === 0 && stance.alone && Math.abs(a.dx) > 0.8 && stance.stress > 0.87)
      return mark('That foot is far to one side. I may stumble in the drain. Try a foot under the heavy side.', a.soles)
    if (stage === 1) {
      const h = haulProfile(a)
      if (h.hint) {
        const weights = d.cells.filter(b => b.kind === 'ballast')
        const parts =
          Math.abs(h.moment) > 0.81 && weights.length
            ? weights
            : h.short
              ? a.soles.filter(l => l.n <= 1.45)
              : h.footing.unstable || (h.ankle >= ankleMargin(a) && a.spread < 0.6)
                ? [a.jaw]
                : a.soles
        return mark(h.hint, parts)
      }
    }
  }
  if (stage === 4 && charged) {
    if (!a.coil) return mark('Fit a coil outside the body to power the high socket.')
    if (!coilExposed(d)) return mark('The coil is buried. Leave one face open to the outside.', [a.coil])
    const lowestCoil = socketPad.floor + a.stance + (a.coil.y - 0.066 * a.leg) * a.u
    if (lowestCoil >= landmarks.socket.y + socketPad.reach)
      return mark('The coil may sit too high even after landing. Move it lower.', [a.coil])
  }
  if (stage === 2 || stage === 3 || (stage === 4 && charged)) {
    const { lift: f, advice } = wingProfile(a, riders)
    if (advice) return mark(advice, a.jammed.length ? a.jammed : a.wings)
    if (!f) return mark('It needs wings on opposite sides to glide.', a.wings)
    if (f < 0.5) return mark('This glide may come up short. Reduce weight or add lift.', a.wings)
    if (stage !== 2 && f < 1.05) return mark('It can glide but cannot gain enough height yet.', a.wings)
    if (stage === 3 && a.seats.length) {
      if (a.u !== UNIT[2]) return mark('A rider needs the Large frame.', a.seats)
      const cramped = a.seats.filter(s => seatBlocked(d, s))
      if (cramped.length) return mark('No shoulder room. Clear the bricks beside the saddle.', cramped)
      if (a.seats.some(s => a.seats.some(b => s !== b && Math.hypot(s.x - b.x, s.z - b.z) < 2)))
        return mark('Leave an empty stud between riders.', a.seats)
    }
  }
  if (hanging.length || a.turnedFeet) return mark(footIssue(a), hanging.length ? hanging : a.soles.filter(l => l.r))
  if (sidelong(a)) return mark('A side Eye makes me sidestep. Turn it forward for a straighter run.', [a.eye])
  return mark('')
}
export function feedback(d, stage, riders = 0) {
  return inspectFit(d, stage, { riders }).text
}
export const mark = (x, y, z) => xyz(x, y, z)
// Use the edge of the painted gold disc for both first contact and drawing.
export const landingPads = { glide: 3.52, latch: 2.22, gold: 0.845 }
export const landmarks = {
  key: mark(0, 0.1, -4.72),
  core: mark(1.65, 0.36, -21),
  press: mark(-1.8, 4.81, -44.2),
  grass: mark(0, 1.56, -82),
  latch: mark(1.8, 10.2, -114.2),
  spark: mark(-5, 9.72, -151),
  cradle: mark(-4.9, 9.82, -139),
  socket: mark(4.4, 17.3, -154),
  heart: mark(0, 9.62, -164.4 - hall.extension),
}
export const stops = [mark(0, 0, 7.72), mark(0, 0, -15.9), mark(0, 4.8, -59), mark(0, 4.8, -59), mark(0, 9.6, -134)]
export function startPoint(stage, id) {
  const home = stops[Math.min(stage, 4)]
  const wings = stage >= 2
  const x = wings ? [0, -6.58, 6.58, -3.29][id] : [0, -3.7, 3.7, 6.5][id]
  const z = home.z + (wings && id === 3 ? 4.44 : 0)
  return { body: mark(x, home.y + 0.03, z), player: mark(x - 1.14, home.y, z + (wings ? 3.77 : 1.42)) }
}
export const doors = [
  { x: 0, y: 0, z: 4.16, w: 12, h: 9, open: 1 },
  { x: 0, y: 4.8, z: -49, w: 14, h: 11, open: 2 },
  { x: 0, y: 9.6, z: -123, w: 15, h: 12, open: 4 },
]
export function objective(stage, charged = false) {
  return ['key', 'core', 'grass', 'latch', charged ? 'socket' : 'spark', 'heart'][stage]
}
// Loose cargo can be dropped at the steps. Its original landmark is only
// the spawn position. Use the live body for sight, picking and the marker.
export function objectivePoint(s) {
  if (s.key && !s.key.delivered && (s.stage < 2 || (s.stage === 4 && !s.charged))) return s.key.p
  return landmarks[objective(s.stage, s.charged)]
}
export function unlocked(v) {
  return Number.isInteger(v) && v >= 0 && v <= done ? v : 0
}
