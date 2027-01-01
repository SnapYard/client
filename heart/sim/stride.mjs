// Footprints live in the floor's frame (the deck frame on a moving island).
// The solver lifts a planted foot, predicts where the socket will be halfway
// through *the next support*, then steers the swing there. No sliding stance.
import { xyz, clamp, ease, mix, wrap, len } from './parts.mjs'
import { dir, angMix, at, rotation } from './math.mjs'
import { dt, stairHeight, nextRiser } from './course.mjs'
import { boot } from './figure.mjs'

export const bump = (a, b, c, t) => ease(a, b, t) * (1 - ease(b, c, t))
export const ramp = (v, target, speed) => mix(v, target, 1 - Math.exp(-speed * dt))
export const pad = () => ({
  p: null,
  age: 0,
  from: null,
  wasUp: false,
  contact: 0,
  floor: 0,
  pitch: 0,
  yaw: 0,
  lift: 0,
  settling: false,
  cycle: null,
})
export const copyPad = f => f.p && { ...f.p, yaw: f.yaw, pitch: f.pitch, lift: f.lift }

export function motionClock() {
  return {
    beat: -0.008,
    speed: 0,
    drive: 0,
    effort: 0,
    rate: 0,
    turn: 0,
    brake: 0,
    run: 0,
    rest: 1,
    active: false,
    steps: 0,
  }
}
export function advance(c, speed, turn, walk, rate, power) {
  const s = clamp((speed + Math.abs(turn) * walk * 0.076) / walk, 0, 1)
  const moving = s > 0.034 || power > 0.07
  c.rest = moving ? 0 : c.rest + dt
  const active = moving || c.rest < 0.075
  c.started = active && !c.active
  c.brake = ramp(c.brake, clamp(((speed - c.speed) / (dt * walk)) * 0.18, -1, 1), 15)
  c.turn = ramp(c.turn, turn, 17)
  c.speed = speed
  c.drive = ramp(c.drive, power, 18)
  c.effort = ramp(c.effort, active ? s : 0, active ? 16 : 11)
  c.rate = c.active ? ramp(c.rate, rate, 16) : rate
  if (active) {
    if (!c.active) c.beat = -0.001
    const sooner = (c.early || 0) * (1 - Math.exp(-14 * dt))
    c.beat += c.rate * dt + sooner
    c.early = (c.early || 0) - sooner
  } else c.early = 0
  c.active = active
  return c
}

// Multi-legged creatures keep their per-paw phase and landing recovery.
// The builder instead chooses a single lead boot before either leg moves.
function releasePaw(f, clock, opt, slip, yaw, here, quick, flat) {
  const { offset, reach, duty } = opt
  const k = clock.beat - offset
  const phase = k - Math.floor(k)
  const step =
    clock.active &&
    ((clock.beat < 0.028 && phase < 0.055) ||
      (f.cycle == null
        ? phase < 0.065
        : phase < f.cycle - 0.5 || (clock.beat < 0.034 && offset === 0 && f.cycle > 0.08)))
  f.cycle = phase
  const angle = Math.abs(wrap(yaw - f.yaw))
  const tooFar = slip > reach * (clock.beat < 0.8 ? 0.563 : 0.783) || angle > 1
  const settle =
    flat && clock.rest > 0.06 + offset * 0.2 && (slip > reach * 0.13 || angle > 0.14 || Math.abs(here - f.floor) > 0.06)
  // Left and right take turns. Whoever is late waits until the other has all but landed.
  const other = opt.partner
  if (other?.from && other.u < 0.86) return false
  const hold = quick ? 0.024 : opt.catchStride < 0 ? 0.148 : Math.min(0.083, (duty * 0.52) / clock.rate)
  const release = (quick || step || tooFar || settle) && f.age > hold
  // A paw that has to go before its turn takes the clock along, so that the next one is not left with a limp.
  if (release && other && !quick && !step && tooFar && clock.active && phase > 0.6) clock.early = 1 - phase
  return release
}

// x,z are the neutral contact in local coordinates. cs is sole center height.
// ground(x,z) returns a physical support height, or null if it's a ledge.
export function stride(f, clock, base, velocity, yaw, turn, ground, opt) {
  const { x, z, duty, cs, reach, lift, side, ankle, heel } = opt
  const home = dir(x, z, yaw)
  const bx = base.x + home.x,
    bz = base.z + home.z
  const terrain = (x, z, a = yaw) => {
    const c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a))
    return stairHeight(opt.world, x, z, opt.length * c + opt.width * s, opt.length * s + opt.width * c)
  }
  const here = Math.max(ground(bx, bz) ?? opt.level, terrain(bx, bz))
  const amp = Math.max(clock.effort, clock.drive * 0.5, Math.min(1, Math.abs(turn) * 0.12))
  if (!f.p) {
    f.p = xyz(bx, here + cs, bz)
    f.yaw = yaw
    f.pitch = f.lift = 0
    f.age = 1
    f.from = null
    f.floor = here
  }
  const slip = len(bx - f.p.x, bz - f.p.z)
  const flat = clock.rest > 0.05
  const { plan, handoff } = opt
  const mate = handoff && opt.pads[side < 0 ? 1 : 0]
  const stop = handoff?.stop
  const quick = opt.catchStride > 0
  const release = handoff
    ? handoff.lead === (side < 0 ? 0 : 1)
    : !plan && releasePaw(f, clock, opt, slip, yaw, here, quick, flat)
  if (!plan && !f.from && release) {
    f.from = { ...f.p }
    f.yaw0 = f.yaw
    f.u = 0
    f.age = 0
    f.settling = flat
    f.clearance = handoff?.clearance ?? lift * (flat ? 0.42 : clamp(0.59 + amp * 0.51, 0.58, 1))
    if (handoff) f.stopping = stop ? 1 : 0
    f.roll = handoff?.roll ?? (flat ? 0.35 : clamp(amp * 1.6, 0.27, 1))
    f.via = opt.via || 0
    f.duration = handoff ? handoff.duration || 0 : flat ? 0.158 : quick ? 0.122 : 0
    if (quick) f.clearance *= 0.643
    f.cycles = handoff?.cycles || 0
    f.hold = duty
    f.target = null
    clock.steps++
  }
  if (plan) {
    const { u, landing, from, phase } = plan
    f.cycle = phase
    if (u === 1) {
      // Stance: leave the support at the same point in world space.
      if (f.from || Math.abs(f.p.z - landing) > 0.01) {
        f.yaw = yaw
        f.floor = Math.max(ground(bx, landing) ?? 0, terrain(bx, landing))
        f.p = xyz(bx, f.floor + cs, landing)
        f.age = 0
      }
      f.from = null
    } else {
      if (!f.from || Math.abs(f.from.z - from) > 0.01) {
        f.yaw0 = f.yaw
        f.from =
          Math.abs(f.p.z - from) < 0.01
            ? { ...f.p }
            : xyz(bx, cs + Math.max(ground(bx, from) ?? 0, terrain(bx, from)), from)
        f.target = null
        f.cycles = 1 - duty
        f.hold = duty
        f.duration = 0
        f.clearance = lift * (plan.up ? 1.75 : 0.57)
        f.via = 0
        f.roll = 0.76
        f.age = 0
        clock.steps++
      }
      f.u = u
    }
  }
  if (!f.from) {
    if (handoff?.pivot && mate.p && (mate.from || Math.hypot(mate.p.x - f.p.x, mate.p.z - f.p.z) > 0.46)) {
      const twist = wrap(yaw - f.yaw)
      const heading = f.yaw + clamp(twist - clamp(twist, -0.13, 0.13), -6.2 * dt, 6.2 * dt)
      if (!opt.climbing || terrain(f.p.x, f.p.z, heading) <= f.floor + 0.002) f.yaw = heading
    }
    f.lift = 0
    f.pitch = 0
    f.age += dt
    f.wasUp = false
    return
  }
  let dur = f.duration || (f.cycles || 1 - duty) / clock.rate
  if (stop || handoff?.pivot) {
    dur = Math.min(dur, stop ? 0.165 : mix(0.136, 0.226, ease(0.63, 0.91, f.u)))
  }
  // Recover a badly trailing contact on a pivot or an abrupt stop. The
  // clock stays global so the other joints can still keep their cadence.
  const hurry = clamp((slip / reach - 0.86) * 1.8, 0, 0.6)
  // Finish the swing sooner if an acceleration would pull the planted
  // heel beyond reach. Only a run has room for a brief suspension phase.
  if (handoff && mate.p && !mate.from && !stop) {
    const supporting = dir(mate.p.x - base.x, mate.p.z - base.z, -yaw)
    const stretch = Math.hypot(supporting.x + side * 0.15, Math.max(0, supporting.z))
    const left = Math.min(0.44 - supporting.z, 0.55 - stretch + Math.max(0, -supporting.z))
    const until = left / Math.max(0.65, clock.speed) + (handoff.run ? 0.084 : 0)
    const finish = Math.max(0.125, until / (1.0001 - f.u))
    if (finish < dur) f.duration = dur = finish
  }
  if (!plan) f.u = Math.min(1, f.u + (dt * (1 + hurry)) / dur)
  const u = f.u
  const end = (1 - u) * dur
  const support = (0.5 * (opt.biped ? f.hold : duty)) / clock.rate
  // Aim at the stopping distance on release. During a pivot use a
  // shorter horizon, and never aim farther than the boot can reach.
  const speed = len(velocity.x, velocity.z)
  let aim = end + support
  if (stop) aim = 0.085 + (0.045 + 0.52 * end) * ease(1.55, 4.6, clock.speed)
  else if (handoff?.pivot) aim = end + 0.064
  else if (handoff) aim = end + Math.min(support, (handoff.ascending ? 0.469 : 0.355) / Math.max(speed, 0.1))
  const a =
    yaw +
    (handoff?.pivot
      ? clamp(handoff.delta, -Math.abs(turn) * aim * 0.68, Math.abs(turn) * aim * 0.68)
      : clamp(turn * aim * 0.68, -0.78, 0.78))
  const lead = dir(x, z, a)
  const v = Math.max(1, (speed * duty * 0.5) / (clock.rate * reach * 0.72))
  const ahead = flat ? 0 : Math.min(1, 1 / v)
  const route = dir(velocity.x, velocity.z, clamp(turn * aim * (opt.biped ? 0.57 : 0.43), -0.57, 0.57))
  let tx = base.x + lead.x + route.x * aim * ahead
  let tz = base.z + lead.z + route.z * aim * ahead
  // Don't land on a foot which is still carrying weight. Especially
  // important on the inside of a short turn, where paws share a track.
  if (opt.pads && u > 0.21) {
    for (const mate of opt.pads) {
      if (!mate.p || mate === f || (mate.from && mate.u < 0.7)) continue
      const b = mate.target && mate.from ? mate.target : mate.p
      const delta = dir(tx - b.x, tz - b.z, -a)
      const marginX = opt.size * (0.66 + Math.min(0.22, Math.abs(wrap(mate.yaw - a)) * 0.47))
      const marginZ = opt.size * 1.018
      if (Math.abs(delta.z) >= marginZ || Math.abs(delta.x) >= marginX) continue
      const ax = marginX - Math.abs(delta.x),
        az = marginZ - Math.abs(delta.z)
      const correction =
        ax < az ? dir((Math.sign(delta.x) || side) * ax, 0, a) : dir(0, (Math.sign(delta.z) || 1) * az, a)
      tx += correction.x
      tz += correction.z
    }
  }
  if (plan) tz = plan.landing
  else if (opt.climbing) {
    // Avoid asking the foot to drop down the vertical face of a stair.
    // Leave room between the heel and the lip when landing below it.
    const rz = opt.length * Math.abs(Math.cos(a)) + opt.width * Math.abs(Math.sin(a))
    const riser = nextRiser(opt.world, tx, tz + rz, 0)
    if (riser && riser.gap < 2 * rz + 0.155) {
      const hip = base.z + velocity.z * end
      const edge = tz + rz - riser.gap
      const below = edge + rz + (flat || stop ? 0.032 : 0.155)
      // Pick a tread, not the last millimeter of a riser. The foot
      // needs room to roll from heel to toe at either end of stance.
      const above = edge - rz - 0.008
      tz =
        flat || stop
          ? hip < edge
            ? above
            : below
          : below - hip > 0.44 || (riser.gap < rz * 1.83 && hip - above < 0.43)
            ? above
            : below
    }
  }
  const ty = Math.max(ground(tx, tz) ?? here, terrain(tx, tz, a))
  const ik = opt.ik ?? 1
  if (!f.target) {
    f.target = xyz(tx, ty + cs, tz)
    f.nextYaw = a
  }
  const g = f.target
  const steer = Math.max(0, 1 - ease(opt.biped ? 0.815 : 0.65, 1, u))
  const lag = (1 - Math.exp(-dt * (stop ? 49 : handoff ? 72 : 58))) * steer
  g.x = mix(g.x, tx, lag)
  g.z = mix(g.z, tz, lag)
  f.nextYaw = angMix(f.nextYaw, a, lag)
  // A late stop can freeze the old running target a millimeter over
  // a riser. Give the sole a real patch to land on the lower tread.
  if (stop && opt.climbing && u > 0.64) {
    const c = Math.abs(Math.cos(f.nextYaw)),
      s = Math.abs(Math.sin(f.nextYaw))
    const depth = opt.length * c + opt.width * s
    const lip = nextRiser(opt.world, g.x, g.z, 0, opt.length * s + opt.width * c)
    if (lip && lip.gap > depth * 0.75 && lip.gap < depth + 0.022) g.z += depth + 0.022 - lip.gap
  }
  // When the landing point has stopped steering, keep its height on
  // that same tread even if the predicted next print moves to another.
  g.y = opt.climbing
    ? cs + Math.max(ground(g.x, g.z) ?? here, terrain(g.x, g.z, f.nextYaw))
    : mix(g.y, ty + cs, Math.min(1, lag + dt * 38))
  // A quick heel recovery, with a softer toe plant. Distance follows a
  // smooth quintic at both ends, but stays close to constant mid-swing.
  const smooth = ease(0, 1, u)
  // Ease the heel forward only as the shin unfolds. A symmetric swing
  // reaches the leg limit before touchdown and yanks the pelvis down.
  const t = opt.biped
    ? smooth - (plan ? 0 : 1.24 + 3.72 * clock.run) * u ** 7 * (1 - u) ** 2
    : mix(smooth, smooth * smooth * (3 - 2 * smooth), 0.13 * ik)
  const arc = 16 * u * u * (1 - u) * (1 - u)
  const d = g.y - f.from.y
  const extra = Math.abs(d) * 0.12
  const h = arc * (f.clearance + extra) * (1 + (0.5 - u) * (0.55 + f.via * 0.46))
  const vertical = d > 0 ? ease(0, 0.65, u) : ease(0.37, 1, u)
  f.yaw = angMix(f.yaw0, f.nextYaw, t)
  f.pitch = f.roll * (-ankle * bump(0, 0.29, 0.71, u) + heel * bump(0.66, 0.883, 1, u))
  // The final recovery has little push-off. Uncurl the toe sooner
  // so the heel can lead the last few centimeters into the stop.
  if (opt.biped && handoff) {
    f.stopping = ramp(f.stopping ?? 0, stop ? 1 : 0, 34)
    f.pitch += f.roll * f.stopping * (0.214 * bump(0, 0.32, 0.72, u) + 0.065 * bump(0.44, 0.68, 0.9, u))
  }
  const sweep = dir(side * arc * reach * (opt.biped ? 0.034 : 0.084), (f.via || 0) * arc * (1.2 - u), f.yaw)
  f.p.x = mix(f.from.x, g.x, t) + sweep.x
  f.p.z = mix(f.from.z, g.z, t) + sweep.z
  // Interpolate the arc of the socket as well as its travel. A straight
  // chord between prints cuts across the inside feet in a tight pivot.
  if (!opt.biped) {
    const start = dir(x, z, f.yaw0),
      end = dir(x, z, f.nextYaw),
      cur = dir(x, z, f.yaw)
    f.p.x += cur.x - mix(start.x, end.x, t)
    f.p.z += cur.z - mix(start.z, end.z, t)
  }
  f.p.y = mix(f.from.y, g.y, vertical) + h
  // Raise the toe *before* reaching a riser. This keeps a small mouse
  // clear of a full-size tread with no discontinuity as its center crosses.
  const under = terrain(f.p.x, f.p.z, f.yaw)
  if (opt.climbing && Math.abs(d) > 0.04) {
    // A running boot can cross several treads. Track the local lip
    // instead of lifting to the height of the final stair immediately.
    const c = Math.abs(Math.cos(f.yaw)),
      s = Math.abs(Math.sin(f.yaw))
    const rise = nextRiser(opt.world, f.p.x, f.p.z, 0.184 * c + 0.126 * s, 0.126 * c + 0.184 * s)
    const low = Math.min(f.from.y, g.y) - cs
    const high = Math.max(f.from.y, g.y) - cs
    let support = Math.max(low, under, ground(f.p.x, f.p.z) ?? low)
    if (rise && rise.height <= high + 0.01 && rise.height > support && rise.gap < 0.55) {
      const available = Math.max(f.from.z, g.z) - f.p.z + rise.gap
      const range = clamp(available, 0.073, plan ? 0.337 : 0.55)
      support = mix(support, rise.height, ease(range, 0, rise.gap))
    }
    f.p.y = support + cs + arc * f.clearance * 0.7
  } else {
    const aheadDist = opt.length * 0.95
    const dx = (g.x - f.from.x) / Math.max(0.0001, len(g.x - f.from.x, g.z - f.from.z)),
      dz = (g.z - f.from.z) / Math.max(0.0001, len(g.x - f.from.x, g.z - f.from.z))
    const next = terrain(f.p.x + dx * aheadDist, f.p.z + dz * aheadDist, f.yaw)
    // When stopping on the same tread, a riser beyond the final toe
    // should not make the builder kick at the air.
    const preLift = opt.climbing ? 0 : ease(0, 0.25, u) * ease(1, 0.8, u) * Math.max(0, next - under)
    f.p.y = Math.max(f.p.y, under + cs + preLift)
  }
  f.floor = f.p.y - h - cs
  f.lift = arc
  f.wasUp = true
  if (u >= 1) {
    f.from = null
    // Up against a wall or a step there is no ground to be found. The foot stays at the height it was going for.
    f.p.y = cs + Math.max(under, ground(f.p.x, f.p.z) ?? g.y - cs)
    f.floor = f.p.y - cs
    f.pitch = f.lift = 0
    f.wasUp = false
  }
}

// A lifted toe pitches up around the back edge and a pushing toe rolls
// around the front edge. Solve the pivot before placing any limb geometry.
export function sole(p, yaw, pitch, halfHeight, halfDepth) {
  const pivot = Math.sign(pitch) * halfDepth
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  const z = pivot * (1 - c) + halfHeight * s
  return xyz(p.x + Math.sin(yaw) * z, p.y + halfHeight * (c - 1) + pivot * s, p.z + Math.cos(yaw) * z)
}

// The simulation and the skinned builder agree on where the shoe is.
// A boot rolling over its toe has a different center from a flat footprint.
export function bootPose(f, side, p, yaw, jump) {
  const floor = 0.044
  const a = f ? dir(f.x - p.x, f.z - p.z, -yaw) : { x: side * 0.15, z: -0.037 }
  const back = ease(0.096, 0.544, a.z) * (1 - jump),
    fore = ease(-0.216, -0.484, a.z) * (1 - jump)
  // Roll high onto the toe only for a long trailing step. This keeps
  // the ankle within reach without lengthening the supporting leg.
  const push = 0.89 + 0.386 * ease(0.461, 0.683, a.z)
  const angle = (f?.pitch || 0) + (1 - (f?.lift || 0)) * (-back * push + fore * 0.19)
  const heading = f ? f.yaw - yaw : 0
  const q = rotation(heading, angle)
  const v = xyz(a.x, f ? f.y - p.y : floor, a.z)
  const pivot = sole(v, heading, angle, floor, boot.toe)
  const base = at(pivot, q, 0, -floor, 0)
  const ankle = at(base, q, 0, boot.ankle, boot.back)
  const lift = f?.lift || 0
  return { base, q, ankle, lift, angle, heading }
}
