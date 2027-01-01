import { xyz, len, wrap, clamp, ease, mix, gripOffset } from './parts.mjs'
import { at, dir, TAU } from './math.mjs'
import { pad, stride } from './stride.mjs'
import { dt, G } from './course.mjs'
function floorAt(an, x, y, z, range) {
  const { ray, world, R, rb } = an
  ray.origin.x = x
  ray.origin.y = y
  ray.origin.z = z
  const hit = world.castRay(ray, range, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, rb)
  if (!hit) return null
  const top = y - hit.timeOfImpact
  // Studs are drawn on the ground and are not solid. Somebody may know of them, for a body that would be in them up to its belly.
  return an.studs ? top + an.studs(hit.collider, x, top, z) : top
}
// Build a stepping order from the actual sockets. Front and rear legs on
// one side have a clear delay at a walk. Opposite pairs converge at speed.
function makePads(a) {
  const mid = a.soles.reduce((s, l) => s + l.z, 0) / Math.max(1, a.soles.length)
  const order = [...a.soles].sort((a, b) => b.x - a.x || b.z - a.z)
  const fours = order.length === 4 && new Set(order.map(l => (l.x >= 0 ? 2 : 0) + (l.z > mid ? 1 : 0))).size === 4
  return a.legs.map(l => {
    const side = Math.sign(l.x),
      fore = l.z <= mid,
      rank = order.indexOf(l)
    const pair = o => o.x * side < 0 && (o.z === l.z || order.length === 2) && order.includes(o)
    const partner = rank < 0 ? -1 : a.legs.findIndex(pair)
    return { ...pad(), side, fore, rank, fours, partner }
  })
}
/** How much of a step a paw stays on the ground, and how much of a run this is. */
function tread(a, clock) {
  const run = ease(0.39, 0.94, clock.effort) * mix(0.23, 1, ease(1.13, 1.84, a.leg))
  const pivot = ease(1.6, 4.25, Math.abs(clock.turn))
  return { run, pivot, duty: mix(0.68, 0.448, Math.max(run, pivot * 0.765)) }
}
/** Studs at least that a paw reaches, however short its leg. */
const shortReach = 1.31
/** A paw lands at most this much of its reach ahead of its socket, and is left about as far behind. Steps come fast enough for that:
 * otherwise each paw lets go when it is stretched, not when its turn comes, and the two of a pair end up hopping together. */
const stretch = 1.42
export function cadence(a, clock, speed) {
  if (!a.soles.length) return 0
  const reach = Math.max(shortReach, Math.min(...a.soles.map(l => l.n))) * a.u
  return (speed * tread(a, clock).duty) / (stretch * reach)
}
function plant(an, p, q, v, heading, turnRate, velocity) {
  const { a, feet, gait, rb, speed, clock } = an
  const u = a.u,
    n = feet.length
  let flare = 0
  let loads = 0,
    stiffness = 0,
    depth = 0
  const { run, pivot, duty } = tread(a, clock)
  const centered = a.soles.some(j => j.x === 0)
  const short = a.spread > 0.61
  for (let i = 0; i < n; i++) {
    const l = a.legs[i],
      f = feet[i],
      reach = l.n * u
    // Keep a non-driving leg in the snapshot, hanging from the actual socket.
    // No ground anchor means it cannot contribute an impulse or steal a step.
    if (f.rank < 0) continue
    const hip = at(p, q, u * l.x, u * (l.y + 0.5), u * l.z)
    const sight = f.floating && v.y < 0 ? 4.93 : 1.8
    const probe = (x, z) => floorAt(an, x, hip.y + u * 0.46, z, reach + sight * u)
    const below = probe(hip.x, hip.z)
    const level = below ?? hip.y - reach
    const offset = f.fours
      ? f.fore
        ? l.x >= 0
          ? 0
          : 0.5
        : (l.x < 0 ? 0 : 0.5) + mix(0.267, 0.149, run)
      : a.soles.length === 3
        ? [0, 0.296, 0.63][f.rank]
        : f.rank / a.soles.length
    // Leave a separate lane for an unpaired center leg. Its hock
    // trails the body rather than crossing the outside forefeet on a turn.
    const outside = ease(0, 3.21, f.side * an.clock.turn)
    const paw =
      (l.x +
        f.side *
          ((f.fore ? (centered ? 0.105 : -0.15 - 0.068 * outside + 0.034 * pivot) : 0.653 + 0.184 * outside) +
            0.035 * run)) *
      u
    const fore =
      f.side === 0
        ? f.fore
          ? -0.48
          : 0.635
        : (f.fore ? -0.227 - 0.138 * outside : 0.225 + 0.112 * outside) * clamp(l.n / 1.85, 0.3, 1)
    const stance = (l.z + fore) * u
    const ground = (x, z) => {
      const y = probe(x, z)
      return y !== null && y <= hip.y - 0.14 * u ? y : null
    }
    const on = below !== null && hip.y - below < reach + u * 0.65 && an.takeoff <= 0
    const aerial = (an.takeoff > 0 || f.floating || (!on && an.air > 0.04)) && !an.sleep
    if (aerial) {
      // Extend into the landing using the floor under this hip. An airborne
      // foot follows the body, not its old world position. At running speed
      // that lag would leave the paw behind on the first planted stride.
      const gap = below === null ? sight * u : hip.y - below - reach
      const extend =
        an.takeoff > 0 ? 0 : ease(2.61 * u + 0.104 * Math.max(0, -v.y), 0.69 * u, gap) * ease(0.14, -0.61, v.y)
      const tuck = ease(0, 0.196, an.air) * (1 - extend)
      const leg = at(hip, q, 0.06 * u * f.side, -reach * (1 - 0.46 * tuck), reach * tuck * (f.fore ? 0.17 : 0.56))
      const approach = dir(paw, stance, heading)
      flare = Math.max(flare, extend)
      const next = f.fours ? f.side > 0 === f.fore : false
      const lead = speed > 0.04 ? Math.min(next ? 0.041 : 0.078, ((next ? 0.246 : 0.48) * reach) / speed) : 0
      const sole = 0.095 * u + 0.0015
      const onDeck = on && gap <= 0.46 * u
      const drop = Math.max(extend, onDeck ? 1 : 0)
      leg.x = mix(leg.x, p.x + approach.x + v.x * lead, drop)
      leg.z = mix(leg.z, p.z + approach.z + v.z * lead, drop)
      leg.y = mix(leg.y, level + sole + Math.max(0, gap - 0.46 * u), drop)
      const s = f.p ? 1 - Math.exp(-dt * (22 + 26 * drop)) : 1
      f.p ??= leg
      for (const k of ['x', 'y', 'z']) f.p[k] = mix(f.p[k] + v[k] * dt * 0.92, leg[k], s)
      const surface = ground(f.p.x, f.p.z) ?? below
      f.p.y = Math.max(surface === null ? -1e3 : surface + sole, f.p.y)
      f.from = null
      f.catchStride = 0
      f.yaw = heading
      f.pitch = -0.633 * tuck
      f.lift = tuck
      f.age = 0
      f.floor = f.p.y - sole
      f.floating = !onDeck
      if (onDeck) {
        // Let the first contact carry weight before starting a new step.
        // Weight passes across the diagonal before the next stride.
        // A shorter reach comes off first, leaving the other paw loaded.
        if (f.fours && a.wings.length && speed > a.maxWalk * 0.83) f.catchStride = next ? 1 : -1
        f.floor = surface
        f.p.y = f.floor + sole
        f.pitch = f.lift = 0
      }
    } else {
      f.floating = false
      const landing = f.catchStride && speed > a.maxWalk * 0.45
      stride(f, clock, p, velocity, heading, turnRate, ground, {
        catchStride: landing ? f.catchStride : 0,
        x: paw,
        z: stance,
        offset,
        duty: duty - (short && l.n < a.leg ? 0.079 : 0),
        cs: 0.095 * u + 0.0015,
        reach: Math.max(shortReach * u, reach),
        level,
        lift: u * (0.363 + 0.195 * run) * clamp(l.n / 1.79, 0.6, 1.15),
        pads: feet,
        partner: feet[f.partner],
        world: an.world,
        length: 0.462 * u,
        width: 0.311 * u,
        size: u,
        side: f.side,
        ankle: f.fore ? 0.73 : 0.93,
        heel: f.fore ? 0.27 : 0.19,
      })
      if (f.from || !landing || f.age > 0.205) f.catchStride = 0
      if (!f.from && below !== null && f.p.y > f.floor + u * 0.095 + 0.002) {
        f.p.y = Math.max(f.floor + u * 0.095 + 0.0015, f.p.y - dt * 2.7)
      }
    }
    const floor = below
    f.contact = 0
    if (floor !== null && an.takeoff <= 0 && !(an.topple > 0.32)) {
      const vertical = hip.y - floor
      if (vertical <= reach + 0.46 * u && vertical > -0.35 * u) {
        // The Heart can keep the body moving even if a short leg misses.
        // Load the support side while the other leg is recovering.
        const carry = clamp((reach + 0.46 * u - vertical) / (0.42 * u), 0.12, 1)
        const support = carry * (1 - 0.94 * f.lift)
        f.contact = support
        f.hip = hip
        loads += support
        // Crouching changes the spring's rest length. Applying it after the
        // stiffness clamp could double its travel on legs with tall spacers.
        const compression = reach * 0.934 - an.crouch - vertical
        depth += compression * support
        stiffness += support * clamp(compression, -0.33 * u, 0.33 * u)
      }
    }
  }
  an.flare = mix(an.flare, flare, flare > an.flare ? 0.181 : 0.076)
  an.contacts = loads
  // On a crossing trajectory route the swinging paw around its planted
  // neighbor. Always leave a supporting foot fixed in deck space.
  if (Math.abs(clock.turn) > 0.42)
    for (let i = 0; i < n; i++) {
      const f = feet[i]
      if (!f.from || !f.lift || f.floating) continue
      const side = f.side
      const here = dir(f.p.x - p.x, f.p.z - p.z, -heading)
      if (f.fore && side && here.x * side < 0.62 * u) {
        const shift = dir(side * (0.62 * u - here.x * side) * f.lift, 0, heading)
        f.p.x += shift.x
        f.p.z += shift.z
      }
      if (!side || centered) continue
      for (const other of feet) {
        if (other === f || other.side !== side || other.fore === f.fore || !other.p) continue
        const d = dir(f.p.x - other.p.x, f.p.z - other.p.z, -heading)
        const across = side * (f.fore ? -1 : 1)
        const dist = d.x * across
        const gap = ease(1.23, 0.54, Math.abs(d.z) / u)
        const clear = Math.max(0, 1.039 * u - dist) * gap
        const s = across * Math.min(0.34 * u, clear) * ease(0, 0.622, f.lift)
        f.p.x += s * Math.cos(heading)
        f.p.z -= s * Math.sin(heading)
      }
    }
  if (loads > 0.1) {
    const wave = gait * TAU
    // Solve for weight *before* applying the suspension forces. A heavy
    // front falls through after its paw hits. A missing rear socket makes
    // the other side catch the load, then heave the Heart upright again.
    const walk = a.regular * ease(0.04, 0.375, an.effort) * (1 - run)
    const asymmetric = Math.abs(a.limp) * ease(0.036, 0.335, an.effort)
    const catchPhase = wave + (a.limp < 0 ? Math.PI : 0)
    const unassisted =
      (Math.sin(wave * 2 - 0.35) * (0.05 + 0.085 * run) + Math.sin(wave - 0.84) * a.spread * 0.1) * an.effort
    const bob = mix(unassisted, 0.124 * Math.cos(2 * wave + 0.213), walk)
    const plunge = -0.224 * Math.cos(catchPhase - 0.21) - 0.071 * Math.cos(2 * catchPhase - 0.22) + 0.03
    const dip = u * (mix(bob, plunge, asymmetric) + 0.036 * Math.cos(2 * wave + 0.31) * run * a.frontLoad)
    const breathe = 0.014 * u * Math.sin(an.idle * 2.69) * (1 - an.effort)
    // A lone foot squats before the next push. The recoil comes from an
    // impulse at the planted foot, not a bounce added to the rendered mesh.
    const squat = a.soles.length === 1 && !a.wings.length ? 0.24 * u * ease(0.58, 0.92, gait) * an.effort : 0
    const compression = mix(stiffness / loads, depth / loads, 0.42) + dip + breathe - squat
    const w = 24
    const rise = clamp(G + w * w * compression - 1.58 * w * v.y, 0, G * 5.8)
    for (const f of feet)
      if (f.contact) rb.applyImpulseAtPoint(xyz(0, (a.mass * rise * dt * f.contact) / loads, 0), f.hip, true)
    an.air = 0
  } else an.air += dt
  an.onFloor = loads > 0.1
}
function balance(an, rot, wanted, speed, turn, fly) {
  const { rb, gait, a, effort } = an
  const wobble = Math.sin(gait * TAU),
    tilt = 0.025 + 0.146 * a.spread
  const regular = a.regular * ease(0.03, 0.36, effort) * (1 - ease(0.42, 0.86, effort))
  const spring = a.frontLoad * ease(0.51, 0.933, effort)
  const stride = gait * TAU
  const active = Math.abs(a.limp) * ease(0.05, 0.324, effort)
  const phase = stride + (a.limp < 0 ? Math.PI : 0)
  const limp = a.spread * 0.055 * wobble
  const nod = an.awake > 0 ? Math.sin(ease(0, 1.65, an.awake) * Math.PI) : 0
  an.look = nod
  // Alternate the recovery side. A single socket has no opposite foot
  // to absorb the angular momentum when its sole hits the ground.
  const pogo = a.soles.length === 1 && !a.wings.length ? ease(0.12, 0.76, effort) : 0
  // Uneven lift tilts a body in the air. Once it rests on a low corner the
  // wings carry nothing, so let it settle level and get its feet down.
  const trim = a.trim ? ease(0.02, 0.34, an.air) * (1 - ease(0.15, 0.5, an.rest)) : 0
  // Reach toward the real mouth, including one mounted off the centerline.
  // At full bend the chassis can tip four degrees, never extend the teeth.
  const mouth = an.crouch > 0.35 * a.u && a.jaw ? gripOffset(a.jaw) : null
  const reach = mouth ? (0.068 * ease(0.35, 1.18, an.crouch / a.u)) / Math.max(1, len(mouth.x, mouth.z)) : 0
  const pitch =
    (mouth ? mouth.z * reach : 0) +
    trim * (a.trim?.pitch || 0) * 0.292 +
    pogo * (0.178 * Math.cos(stride - 1) - 0.048 * Math.sin(2 * stride)) +
    clamp(a.dz * 0.114, -0.185, 0.1) +
    effort * (limp + Math.sin(gait * TAU * 2) * 0.033) * (1 - active) * (1 - regular) +
    regular * 0.038 * Math.cos(stride * 2 + 0.04) +
    spring * (0.036 * Math.cos(2 * stride + 0.267) - 0.011 * Math.cos(4 * stride - 0.63)) +
    active * (0.079 * Math.sin(phase - 1.49) - 0.036 * Math.cos(phase * 2 - 1.16)) -
    nod * 0.069 -
    an.clock.brake * 0.08 +
    fly
  const roll =
    (mouth ? -mouth.x * reach : 0) +
    trim * (a.trim?.roll || 0) * 0.551 +
    pogo * 0.31 * Math.sin(Math.PI * an.clock.beat - 0.72) +
    clamp(-a.dx * 0.13, -0.2, 0.2) +
    wobble * effort * tilt * (1 - active) * (1 - regular) +
    regular * 0.061 * Math.cos(stride - 0.824) +
    active * Math.sign(a.limp) * (0.077 - 0.243 * Math.cos(phase - 0.11) - 0.048 * Math.cos(2 * phase - 0.58)) +
    clamp(an.clock.turn * 0.041, -0.19, 0.19) * effort +
    (a.wings.length ? ease(0.02, 0.34, an.air) * clamp(an.clock.turn * 0.214, -0.277, 0.277) : 0) -
    clamp(an.bias || 0, -0.245, 0.245)
  const fall = ease(0.075, 0.49, an.topple || 0)
  const pTarget = fall ? mix(pitch, an.support.z * 1.23, fall) : pitch
  const rTarget = fall ? mix(roll, -an.support.x * 1.53, fall) : roll
  const ax = dir(clamp(wrap(pTarget - rot.pitch) * 14, -3.5, 3.5), clamp(wrap(rTarget - rot.roll) * 16, -4, 4), rot.yaw)
  // An angular servo on the Heart keeps a bad build playable without overriding translation.
  const av = rb.angvel(),
    k = 1 - Math.exp(-dt * 54)
  const springBack = k * (1 - ease(0.54, 0.93, an.topple || 0))
  if (springBack > 0)
    rb.setAngvel(
      xyz(mix(av.x, ax.x, springBack), mix(av.y, turn * (1 - fall), springBack), mix(av.z, ax.z, springBack)),
      true,
    )
}

export { floorAt, makePads, plant, balance }
