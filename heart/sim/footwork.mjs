import { clamp, ease, wrap } from './parts.mjs'
import { dir } from './math.mjs'
import { dt } from './course.mjs'

// Coordinate both legs in a common support frame. The stance foot stays put
// until its partner has taken the load. Only a running step can include flight.
export function footwork(w, p, v, turn, delta, power, duty, fast, ascending = false) {
  const c = w.clock,
    feet = w.feet,
    speed = c.speed
  const pivot = Math.abs(delta) > 0.29 || Math.abs(turn) > (speed < 2.5 ? 1.7 : 3.9) || Math.abs(c.turn) > 3.23
  const blocked = !pivot && speed < 0.14 && (c.drive > 0.28 || (speed < 0.04 && c.drive > 0.08)) && !c.started
  if (blocked) v.x = v.z = 0
  const stop = power <= 0.075 || blocked
  const run = !stop && !pivot && speed > 2.55 && speed < power * 5.3 + 0.32
  const state = (w.steps ??= {
    next: feet[1].from ? 0 : 1,
    rest: !feet.some(f => f.from),
    remaining: 0,
    parked: 0,
  })
  // A wall, the other boot or a stair can keep the feet a little apart.
  // Once at rest, make at most one adjustment with each foot.
  if (!stop || speed > 0.64 || Math.abs(turn) > 1.35) state.parked = 0
  const info = { stop, pivot, run, delta, lead: -1, ascending }
  if (!feet.every(f => f.p)) return info
  // Look one short step ahead in the turn. A foot about to cross the
  // center line moves first, even if the other foot would usually lead.
  const force = feet.map((f, i) => {
    const side = i ? 1 : -1
    const now = dir(f.p.x - p.x, f.p.z - p.z, -w.yaw)
    const fore = dir(f.p.x - p.x - v.x * 0.091, f.p.z - p.z - v.z * 0.091, -w.yaw - clamp(delta, -0.64, 0.64))
    const gap = Math.hypot(now.x - side * 0.151, now.z + 0.048)
    const pressure = Math.hypot(fore.x - side * 0.181, fore.z + 0.04) + Math.max(0, 0.08 - fore.x * side) * 1.2
    const angle = Math.abs(wrap(f.yaw - w.yaw))
    return { gap, angle, pressure, z: now.z, across: now.x * side }
  })
  const both = feet.every(f => !f.from)
  const restart = (c.started || state.rest) && !stop
  state.rest = stop
  state.remaining -= c.rate * dt
  if (restart && both) {
    state.next = pivot ? (force[0].pressure > force[1].pressure ? 0 : 1) : force[0].z > force[1].z + 0.02 ? 0 : 1
    state.remaining = 0
  }
  if (pivot && both && Math.min(force[0].across, force[1].across) < 0.055) {
    state.next = force[0].across < force[1].across ? 0 : 1
  } else if (both && (stop || pivot) && feet.every(f => f.age > 0.09)) {
    const score = force.map(o => (stop ? Math.max(o.gap, o.angle * 0.55) : o.pressure))
    state.next = score[0] > score[1] ? 0 : 1
  }
  if (stop && both) {
    const need = force.map(
      (o, k) =>
        !(state.parked & (1 << k)) &&
        (Math.abs(o.across - 0.151) > 0.094 || Math.abs(o.z + 0.048) > 0.143 || o.angle > 0.191),
    )
    if (!need[state.next]) state.next = 1 - state.next
    if (!need[state.next]) return info
  }
  const i = state.next,
    j = 1 - i,
    foot = feet[i],
    other = feet[j],
    a = force[i]
  // Coming out of a pivot, the next push-off may be ahead of the clock.
  // Start the swing before the other heel gets dragged behind the hip.
  const stranded = both && a.z > 0.062 && force[j].z + speed * 0.124 > 0.314
  const urgent = stranded || (pivot && a.across < 0.055) || a.z > 0.416 || a.gap > 0.537 || a.angle > 1.02
  const ready = !other.from
    ? (other.age >= dt || (urgent && !w.contacts)) && !w.contacts?.[j]?.lift
    : !ascending && other.u >= 0.71 && (run || (speed > 3.05 && (a.z > 0.388 || a.gap > 0.466)))
  if (!ready || foot.from || (!restart && foot.age < 0.021 && !urgent)) return info
  if (!stop && !restart && !urgent && (pivot ? a.angle < 0.23 && a.gap < 0.215 : state.remaining > 0)) return info
  if (stop) state.parked |= 1 << i
  info.lead = i
  state.next = j
  // Keep the fraction of a beat beyond the release tick. Rounding it
  // away on each step makes the two halves of a stride uneven.
  const launch = restart && !pivot ? 0.167 + 0.05 * fast : 0
  const excess =
    !restart && !stop && !pivot && state.remaining <= 0 && state.remaining > -c.rate * dt * 1.01 ? -state.remaining : 0
  const phase = (i === 1 ? 0 : 0.5) + launch + excess
  state.remaining = 0.5 - launch - excess
  const elapsed = other.from ? 0 : other.age
  info.cycles = 1 - duty - launch
  if (run && !ascending && !other.from && !restart) info.cycles = Math.max(0.29, 0.5 - Math.min(0.18, elapsed) * c.rate)
  if (stop || pivot) {
    info.duration = stop ? 0.167 : 0.125
    const stretch = ease(0.14, 0.41, a.gap)
    info.clearance = (stop ? 0.019 : 0.032) + 0.042 * stretch
    info.roll = (stop ? 0.14 : 0.22) + 0.74 * stretch
  }
  // Keep the arms in phase with each new stride. A shuffle at rest or
  // during a turn should never restart the upper body's running motion.
  const error = phase - c.beat
  if (!stop && !pivot) c.beat += error - Math.round(error)
  return info
}
