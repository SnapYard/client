import { gates } from '../sim/course.mjs'
import { at, rotation, TAU, angles } from '../sim/math.mjs'
import { xyz, mix, ease, clamp, twist as cellYaw, wingAxis } from '../sim/parts.mjs'
import { bevel, addAt, mul } from './sculpt.mjs'

const dark = 0x163043,
  lapis = 0x15576f,
  lagoon = 0x06a9a8,
  seafoam = 0x64d6c3,
  gold = 0xffb743,
  milk = 0xfff4d5,
  ice = 0xe4f0ee,
  brass = 0xc37630
const pinAxis = rotation(0, Math.PI * 0.5)
// Taper a molded brick in local Z. Preserve its planar faces and the
// round edge highlights by transforming the bevel normals as well.
export const tapered = bevel(0.107, 0.067)
{
  const { position: v, normal: n } = tapered.attributes
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      f = v.getZ(i) + 0.5
    const w = 1 - 0.82 * f,
      h = 1 - 0.46 * f
    const nx = n.getX(i) / w,
      ny = n.getY(i) / h,
      nz = n.getZ(i) + 0.82 * x * nx + 0.46 * y * ny
    const k = 1 / Math.hypot(nx, ny, nz)
    v.setX(i, x * w)
    v.setY(i, y * h)
    n.setXYZ(i, nx * k, ny * k, nz * k)
  }
}
// Length is measured from the heel of the wedge, so a blade stays
// pinned even when its spar tilts or the wrist folds.
function blade(model, p, q, w, h, d, c) {
  addAt(model.vanes, p, q, 0, 0, d * 0.5, w, h, d, c)
}

export function wings(model, state, room) {
  const { a, mesh, detail, discs } = model
  if (!a.wings.length) return
  const { u } = a
  const gait = (state.gait || 0) * TAU
  const flap = (state.flap || 0) * TAU
  const pump = state.sleep ? 0 : state.effort || 0
  const bank = angles(state.q).roll
  const fast = ease(0.4, 0.91, pump)
  const tucked = ease(1, 2, state.fold || 0)
  const rest = state.sleep ? 1 : ease(0.015, 0.976, state.fold || 0)
  // Feather the outer sections back while threading the narrow gates.
  // Use evaluated positions, including on peers and scrubbed frames.
  let narrow = 0
  if (room === 'air')
    for (const gate of gates) narrow = Math.max(narrow, ease(3.68, 1.72, Math.abs(state.p.z - gate.z)))
  const force = (state.wingPower || 0) * (1 - 0.725 * narrow)
  const lift = state.sleep ? 0 : 0.035 * Math.sin(flap)
  // Shoulder pushes down first, folding the wing against the airflow
  // on recovery. The outer pin and primaries trail by part of a beat.
  const wave = t => Math.sin(t) + 0.101 * Math.sin(2 * t + 0.12)
  for (const b of a.wings) {
    const stuck = a.jammed.includes(b)
    const fold = stuck ? 1 : rest,
      power = stuck ? 0 : force,
      flare = (state.flare || 0) * (1 - fold)
    const side = Math.sign(b.x) || 1,
      size = b.n * u
    const big = b.n >= 3.35
    const x = b.x * u,
      y = b.y * u,
      z = b.z * u
    const l = side * clamp((state.turn || 0) * 0.058, -0.082, 0.082)
    const reach = stuck ? 0 : pump * (big ? 0.157 + 0.14 * fast : 0.41 + 0.165 * fast)
    const beat = gait - 0.56 + side * 0.254
    const drive = reach * wave(beat)
    const lag = reach * wave(beat - 0.92)
    // Carry the low elbow clear of the floor on a hard turn. A folded
    // primary hangs well below the hinge, particularly on a long wing.
    const low = Math.max(0, -bank * side)
    const carry = big ? 0.094 * fast + 0.95 * low : 0
    const raise = state.sleep ? 0.733 : (big ? 0.81 : 0.668) + lift + 0.057 * pump + drive + carry * 0.54
    const flick = state.sleep
      ? -0.49
      : (big ? -0.581 : -0.55) + lift + 0.129 * pump + lag * (big ? 0.772 : 1.14) + carry * 0.829
    // During a banked launch, shorten the downstroke on the low side.
    // Measure at the pivot, in the same local frame as the deck or floor.
    const axle = wingAxis(b),
      yaw = cellYaw(b)
    const shoulder = xyz(x + axle.x * u * 0.37, y, z + axle.z * u * 0.37)
    const height = at(state.p, state.q, shoulder.x, y, shoulder.z).y
    const roomBelow = clamp((height - 0.49 * u) / (size + 1.96 * u), 0, 1)
    const limit = low - 0.953 * Math.asin(roomBelow)
    const safe = v => 0.5 * (v + limit + Math.hypot(v - limit, 0.091))
    // Alternate the two blades at the waterline. The outer wing
    // trails the shoulder on a push, then folds for the recovery.
    const rowing = state.paddling != null && !stuck
    const stroke = flap + (side < 0 ? Math.PI : 0)
    const upper = rowing
      ? 0.157 + 0.288 * Math.cos(stroke)
      : mix(safe(0.209 + 0.916 * power * wave(flap) + l + 0.411 * flare), raise, fold)
    const outer = rowing
      ? -0.258 + 0.426 * Math.cos(stroke - 0.75)
      : mix(safe(-0.081 + 1.073 * power * wave(flap - 0.847) + l + 0.256 * flare), flick, fold)
    const back = rowing
      ? 0.374 + 0.43 * Math.sin(stroke)
      : mix(
          0.086 + 0.235 * narrow + power * 0.121 * Math.cos(flap),
          0.493 + 0.024 * lift - 0.13 * fast + 0.27 * drive,
          fold,
        )
    const tipBack = rowing
      ? 0.692 + 0.496 * Math.sin(stroke - 0.49)
      : mix(
          0.255 + 0.49 * narrow + 0.227 * power * Math.cos(flap - 0.83),
          (big ? 1.155 : 0.878) - 0.279 * fast + 0.71 * lag,
          fold,
        )
    // The spars roll about their own long axes. Folding a wrist alone
    // leaves the wing edge-on like a pair of sticks from the front.
    const twist = rowing
      ? 0.38 - 0.49 * Math.cos(stroke)
      : mix(
          0.114 * power * Math.cos(flap - 0.54) - 0.137 - 0.09 * flare,
          0.846 - 0.227 * fast + 0.219 * lag - 0.44 * low,
          fold,
        )
    // Enter a shelter with the elbow forward and the wrist swept back.
    // Both hinged segments retain their length and stay joined.
    const q = mul(
      rotation(yaw - side * mix(back, -1.47, tucked), 0, side * mix(upper, 0.53, tucked)),
      rotation(0, mix(twist * 0.77, 0.5, tucked)),
    )
    const q2 = mul(
      rotation(yaw - side * mix(tipBack, 1.716, tucked), 0, side * mix(outer, -0.21, tucked)),
      rotation(0, mix(twist, 1.456, tucked)),
    )
    const first = size * 0.474,
      second = size - first
    const elbow = at(shoulder, q, side * first, 0, 0)
    const middle = at(shoulder, q, side * first * 0.5, 0, 0)
    const tip = at(elbow, q2, side * second * 0.5, 0, 0)
    mesh.add(x, y, z, u * 0.944, u * 0.802, u * 0.88, dark)
    mesh.add(middle.x, middle.y, middle.z, first, 0.253 * u, 1.06 * u, big ? lapis : 0x78b7c8, q)
    mesh.add(tip.x, tip.y, tip.z, second, 0.185 * u, 0.819 * u, big ? lagoon : 0xc8e2df, q2)
    mesh.add(elbow.x, elbow.y, elbow.z, 0.36 * u, 0.39 * u, 0.965 * u, dark, q)
    // Carry the Heart emblem onto the shoulder cap. A wing otherwise
    // completely masks the original socket from the side.
    if (b.z === 0 && b.y === 0) {
      const cap = rotation()
      const pulse = state.sleep ? 0.89 + 0.088 * Math.sin(flap) : 0.937 + 0.068 * Math.cos(2 * gait)
      const r = u * pulse
      addAt(discs, { x, y, z }, cap, 0, 0, -0.452 * u, 0.679 * u, 0.121 * u, 0.679 * u, lapis, pinAxis)
      addAt(discs, { x, y, z }, cap, 0, 0, -0.513 * u, 0.548 * u, 0.085 * u, 0.548 * u, dark, pinAxis)
      detail.add(x, y - 0.043 * r, z - 0.584 * u, 0.257 * r, 0.257 * r, 0.066 * u, 0xff4857, rotation(0, 0, 0.7854))
      for (const k of [-1, 1])
        discs.add(x + 0.093 * k * r, y + 0.053 * r, z - 0.583 * u, 0.193 * r, 0.074 * u, 0.193 * r, 0xff4857, pinAxis)
    }
    // Spar and wrist pin. Gold rings make the bend easy to follow from below.
    addAt(detail, middle, q, 0, 0.027 * u, -0.474 * u, first, 0.296 * u, 0.249 * u, model.color)
    addAt(detail, tip, q2, 0, 0.006 * u, -0.336 * u, second, 0.23 * u, 0.228 * u, lapis)
    addAt(detail, tip, q2, side * 0.4 * second, 0.014 * u, -0.012 * u, 0.205 * second, 0.25 * u, 0.844 * u, gold)
    for (const [off, r, h, col] of [
      [0, 0.519, 1.16, dark],
      [-0.579, 0.396, 0.116, gold],
      [-0.64, 0.219, 0.06, brass],
      [-0.677, 0.11, 0.023, milk],
    ]) {
      addAt(discs, elbow, q, 0, 0, off * u, r * u, h * u, r * u, col, pinAxis)
    }
    addAt(discs, shoulder, q, 0, 0, -0.49 * u, 0.359 * u, 0.248 * u, 0.359 * u, gold, pinAxis)
    if (big) {
      addAt(detail, middle, q, 0, 0.146 * u, -0.154 * u, first * 0.963, u * 0.088, 0.415 * u, ice)
      addAt(
        detail,
        tip,
        q2,
        -side * second * 0.114,
        0.111 * u,
        -0.171 * u,
        second * 0.723,
        0.07 * u,
        0.189 * u,
        seafoam,
      )
      for (const f of [-0.279, 0, 0.279])
        addAt(discs, middle, q, first * f, 0.22 * u, -0.154 * u, u * 0.29, u * 0.106, u * 0.29, ice)
    }
    // A narrow fan while parked, broad overlapping primaries in flight.
    // Each is a distinct toy piece, welded to the moving section at its root.
    const curl = mix(0.102 * power * Math.cos(flap - 1.42), 0.04 + lag * 0.19, fold)
    for (let panel = 0; panel < 2; panel++) {
      const spar = panel ? q2 : q,
        base = panel ? elbow : shoulder
      const span = panel ? second : first
      const n = big ? (panel ? 4 : 3) : 2
      const paint = big ? (panel ? [lapis, lagoon, seafoam, ice] : [lapis, lagoon, seafoam]) : [lagoon, gold]
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n
        const foot = at(base, spar, side * f * span, 0, (panel ? 0.088 : 0.197) * u)
        const vane = mul(
          spar,
          rotation(
            side *
              mix(
                panel ? 0.077 + 0.71 * f * (1 - 0.25 * fold) : -0.008 + 0.348 * f,
                panel ? Math.PI / 2 : -Math.PI / 2,
                tucked,
              ),
            curl - 0.011 * i,
          ),
        )
        const length = u * (big ? (panel ? 2.34 + 0.61 * f : 1.88 + 0.411 * f) : 1.265 + 0.38 * f)
        blade(model, foot, vane, (span / n) * (panel ? 1.884 : 1.916), 0.157 * u, length, paint[i])
        if (big) {
          const cover = at(foot, spar, 0, 0.076 * u, -0.09 * u)
          blade(
            model,
            cover,
            vane,
            (span / n) * 1.19,
            0.106 * u,
            length * (0.52 + 0.074 * (1 - f)),
            panel ? (i === 3 ? gold : lapis) : ice,
          )
        }
      }
    }
    model.claim?.(b)
  }
}

// The large lift class gets the same jaw joint and single Eye Brick as
// the tiny pet, inside a crown of swept tapered plates.
export function crest(model, o, q, tile, stud, top) {
  const { u } = model.a
  for (const side of [-1, 1]) {
    if (top) {
      const pin = at(o, q, side * 0.365 * u, 0.396 * u, 0.196 * u)
      const horn = mul(q, rotation(side * 0.301, -0.781))
      blade(model, pin, horn, 0.356 * u, 0.426 * u, 1.127 * u, gold)
      blade(model, pin, horn, 0.41 * u, 0.462 * u, 0.54 * u, lapis)
      tile(side * 0.218, 0.489, -0.295, 0.535, 0.162, 0.443, lagoon, rotation(0, 0.064, 0.139 * side))
    }
    const cheek = at(o, q, side * 0.477 * u, -0.049 * u, 0.159 * u)
    blade(model, cheek, mul(q, rotation(side * 0.316, -0.28)), 0.233 * u, 0.579 * u, 1.127 * u, lagoon)
    blade(model, cheek, mul(q, rotation(side * 0.327, 0.139)), 0.199 * u, 0.291 * u, 0.846 * u, lapis)
    stud(0.59 * side, 0.006, 0.055, 0.285, 0.086, gold, rotation(0, 0, Math.PI * 0.5))
  }
}
export function muzzle(model, o, q, tile) {
  const { u } = model.a
  tile(0, 0.216, -0.064, 0.994, 0.469, 1.108, lagoon)
  tile(0, 0.217, -0.61, 0.833, 0.387, 0.391, seafoam)
  for (const side of [-1, 1]) {
    tile(side * 0.218, 0.288, -0.803, 0.134, 0.104, 0.06, dark, rotation(0, 0, 0.37 * side))
    const fang = at(o, q, side * 0.379 * u, 0.063 * u, -0.581 * u)
    blade(model, fang, mul(q, rotation(0, 1.418)), 0.163 * u, 0.183 * u, 0.339 * u, milk)
  }
}
export function spine(model, b, o, q) {
  const { u } = model.a
  if (b.x !== 0 || b.z < -2 || b.z > 3) return
  const len = b.z === 3 ? 1.09 : b.z > 0 ? 0.64 : 0.816
  const p = at(o, q, 0, 0.414 * u, 0.071 * u)
  blade(model, p, mul(q, rotation(0, -0.772)), 0.31 * u, 0.526 * u, len * u, b.z === 3 ? gold : lagoon)
}

// A swept steering fin molded onto the last tail brick. Like the wing
// primaries, its trim lives on the rendered joint and adds no ballast.
export function rudder(model, o, q, state, air, t) {
  const { u } = model.a
  const base = at(o, q, 0, 0, -0.49 * u)
  const bend = state.sleep ? 0 : Math.sin(2.41 * t + 0.29)
  const steer = clamp((state.turn || 0) * 0.24, -0.2, 0.2)
  const sweep = 0.108 * bend - steer
  const curl = 0.21 + 0.21 * air + 0.048 * bend - 0.153 * (state.flare || 0)
  const tip = mul(q, rotation(sweep, -curl, steer))
  const pivot = at(base, q, 0, 0.038 * u, 0.833 * u)
  model.mesh.add(o.x, o.y, o.z, 0.77 * u, 0.7 * u, 0.966 * u, lapis, q)
  addAt(model.detail, base, q, 0, 0.021 * u, 0.109 * u, 0.89 * u, 0.805 * u, 0.232 * u, lagoon)
  addAt(model.detail, base, q, 0, 0.015 * u, 0.724 * u, 0.8 * u, 0.715 * u, 0.139 * u, gold)
  blade(model, at(base, q, 0, 0.29 * u, 0.213 * u), mul(q, rotation(0, -0.53)), 0.344 * u, 0.45 * u, 0.91 * u, gold)
  blade(model, pivot, tip, 0.685 * u, 0.526 * u, 1.77 * u, lagoon)
  blade(model, at(pivot, tip, 0, 0.145 * u, 0.083 * u), tip, 0.39 * u, 0.297 * u, 1.71 * u, gold)
  for (const s of [-1, 1]) {
    const root = at(pivot, tip, s * 0.094 * u, 0, 0.263 * u)
    blade(model, root, mul(tip, rotation(s * 0.482, 0.104, s * 0.26)), 0.513 * u, 0.181 * u, 1.174 * u, lapis)
    blade(model, root, mul(tip, rotation(s * 0.431, -0.006, s * 0.261)), 0.428 * u, 0.19 * u, 1.16 * u, seafoam)
  }
}
