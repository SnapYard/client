import { still } from './walker.mjs'
export { still, controls, spawn, buildWalker, walkerSample } from './walker.mjs'
import { xyz, wrap, len, clamp, mix, ease } from './parts.mjs'
import { gaitStep } from './creature.mjs'
import { dt, G, stairHeight } from './course.mjs'
import { advance, ramp, stride, copyPad, bootPose } from './stride.mjs'
import { dir, angMix, at } from './math.mjs'
import { slopeAt, stairs, startStep, tread } from './grounds.mjs'
import { footwork } from './footwork.mjs'
import { body, boot } from './figure.mjs'

// A braking or turning step can switch the planned landing from one
// tread to another. Keep the motion separate from that prediction.
// If the new step is too high, lift first and carry the toe over the
// edge once it clears. A late boot stays in swing until it catches up.
function crossRiser(w, previous, f) {
  const next = { p: { ...f.p }, yaw: f.yaw, pitch: f.pitch, lift: f.lift }
  const floor = soleOnTread(w, next) + 0.044
  next.p.y = Math.max(next.p.y, floor)
  if (!previous?.p) return next
  const start = previous.p,
    end = next.p
  const dx = end.x - start.x,
    dz = end.z - start.z,
    dy = end.y - start.y
  const d = len(dx, dz)
  if (d > 1.5) return next
  const dist = 15 * dt
  const height = (w.flying ? Math.max(8.2, Math.abs(w.lastY) + 1.9) : 8.2) * dt
  if (d <= dist && Math.abs(dy) <= height) return next
  const base = Math.min(1, dist / Math.max(0.0001, d))
  const move = k => {
    end.x = start.x + dx * k
    end.z = start.z + dz * k
    next.yaw = angMix(previous.yaw, f.yaw, k)
  }
  move(base)
  end.y = start.y + clamp(dy, -height, height)
  if (soleOnTread(w, next) + 0.044 > end.y + 0.0001) {
    let lo = 0,
      hi = base
    for (let i = 0; i < 5; i++) {
      const k = (lo + hi) * 0.5
      move(k)
      if (soleOnTread(w, next) + 0.044 > end.y + 0.0001) hi = k
      else lo = k
    }
    move(lo)
    end.y = start.y + height
  }
  next.lift = Math.max(next.lift, 0.05)
  return next
}
function soleOnTread(w, f) {
  const cz = Math.abs(Math.cos(f.yaw)),
    sz = Math.abs(Math.sin(f.yaw))
  return stairHeight(w.world, f.p.x, f.p.z, 0.184 * cz + boot.halfWidth * sz, 0.184 * sz + boot.halfWidth * cz)
}
// On the Hauler stairs a running stride spans two deep treads (four
// shallow ones). The capsule slows briefly on each edge. Measure progress
// by distance across the masonry so the feet can't drift out of phase.
const runStride = 2 * tread
const lead = 0.441
const contactZ = 0.785 * tread - lead
// Convert distance up the stairs to alternating load transfers. On the
// central staircase a jog lands once per tread. At walking pace a second
// print fits before the next riser. The side stairs have half the spacing.
function ascendingStep(w, z, duty, spacing) {
  const fore = spacing * 0.493
  const cycle = 2 * spacing
  const beat = (startStep - z + fore - tread * 0.255) / cycle + 1 - duty
  if (w.riseStep?.spacing !== spacing) {
    const phase = w.clock.beat - beat
    w.riseStep = { spacing, side: 0.5 * Math.round(phase * 2) }
  }
  const at = beat + w.riseStep.side
  // Matching the arm swing to push-off also moves the leading shoulder
  // over the foot that is about to accept the builder's weight.
  w.clock.beat = at
  return offset => {
    const k = at - offset
    const phase = k - Math.floor(k)
    const landing = z - fore - (1 - duty - phase) * cycle
    return { phase, u: Math.min(phase / (1 - duty), 1), landing, from: landing + cycle, up: true }
  }
}
function descendingStep(w, z, duty) {
  const beat = (z - startStep - contactZ) / runStride + 1 - duty
  // Pick the leading leg on entry. Keep it even through a sudden change
  // in speed. The arm swing catches up without resetting the gait clock.
  w.stepSide ??= 0.5 * Math.round(2 * (w.clock.beat - beat))
  return offset => {
    const k = beat + w.stepSide - offset
    const phase = k - Math.floor(k)
    const landing = z + lead + (1 - duty - phase) * runStride
    return { phase, u: Math.min(phase / (1 - duty), 1), landing, from: landing - runStride }
  }
}
// Keep anticipation and follow-through on the physics clock. The viewer
// can scrub backwards and guests see the same pose at any frame rate.
function momentum(w, delta, turn, speed, power, jumping) {
  // Look toward the requested heading immediately. Let the gaze soften
  // as the body catches up instead of looking past the new heading.
  const aim = clamp(0.88 * delta, -0.44, 0.44)
  const catching = Math.abs(aim) < Math.abs(w.focus ?? 0)
  w.focus = ramp(w.focus ?? 0, aim, catching ? 43 : 25)

  // Lateral acceleration, including its sign. A standing about-face
  // gets the same glance as a corner but almost no bank.
  const force = speed * turn
  const bank = 0.16 * Math.tanh(force / 9.1) * ease(0.36, 2.18, speed)
  w.bank = ramp(w.bank ?? 0, jumping ? 0 : bank, Math.abs(bank) > Math.abs(w.bank ?? 0) ? 38 : 18)

  // Accumulate the loss of horizontal kinetic energy on a deliberate
  // slowdown. The knees and chest briefly yield, then ease upright.
  const previous = w.clock.speed
  const loss = Math.max(0, previous * previous - speed * speed) / (5 * 5)
  const release = ease(0, 0.84, previous - power * 5.3)
  w.load = jumping ? 0 : ramp((w.load ?? 0) + 2.14 * loss * release, 0, 11)
  w.absorb = ramp(w.absorb ?? 0, Math.min(1, w.load), 28)
}
export function walk(w, v) {
  const b = w.body,
    p = b.translation(),
    velocity = b.linvel(),
    speed = len(velocity.x, velocity.z)
  const amp = Math.max(1, len(v.x, v.z))
  const target = dir(v.x / amp, v.z / amp, v.yaw),
    m = len(target.x, target.z)
  const delta =
    m > 0.075
      ? wrap(Math.atan2(-target.x, -target.z) - w.yaw)
      : v.lookAt
        ? wrap(Math.atan2(p.x - v.lookAt.x, p.z - v.lookAt.z) - w.yaw)
        : 0
  const turn = (w.angular = ramp(w.angular || 0, clamp(delta * 15, -5.86, 5.86), 41))
  w.yaw = wrap(w.yaw + turn * dt)
  w.travel += speed * dt
  // Going up and down with the canyon's bridge is neither a jump nor a fall.
  const slope = w.treads && !w.flying ? slopeAt(p.z, w.height(p.x, p.y - 0.21, p.z)) : null
  const grounded =
    !w.flying && (slope == null ? Math.abs(velocity.y) < 0.055 : Math.abs(velocity.y + velocity.z * slope) < 0.2)
  // Moving over a stair can give the collider a vertical speed even with
  // a supporting boot. Accept a real jump here, never at the apex.
  const stepSupport = !w.flying && w.stepY != null
  const kick = v.up && !w.wasUp && ((grounded && w.canJump) || stepSupport)
  w.wasUp = v.up
  w.canJump = grounded && !kick
  const turning = ease(2.53, 6.18, Math.abs(turn))
  const align = mix(0.06, 1, ease(2.23, 0.42, Math.abs(delta))) * (1 - 0.383 * turning)
  const rate = 1 - Math.exp(-(m > 0.075 ? 11 : 15) * dt)
  const desired = dir(0, -5.3 * align * m, w.yaw + delta * 0.522)
  // Keep a real boot on the stairs. Ease out of sprint before the first
  // riser, without changing a walking pace, a descent or a deliberate jump.
  const climbingZone = startStep - p.z < tread * stairs.length + 0.12
  const approach =
    climbingZone && w.treads && !w.flying && !kick && desired.z < -0.1 && stairHeight(w.world, p.x, p.z, 2.2, 0.14) > 0
  if (approach) {
    const d = startStep - p.z
    const rampIn = ease(-2.16, -0.65, d) * ease(tread * stairs.length + 1.3, tread * stairs.length - 0.3, d)
    const uphill = ease(2.4, 5.3, -desired.z) * rampIn
    desired.z *= 1 - 0.23 * uphill
  }
  const vx = velocity.x + clamp((desired.x - velocity.x) * rate, -dt * 29, dt * 29)
  const vz = velocity.z + clamp((desired.z - velocity.z) * rate, -dt * 29, dt * 29)
  const running = ease(1.73, 3.47, speed)
  const fast = ease(1.76, 3.25, Math.max(speed, align * m * 4.25))
  // The two planted spans are separated by a flight on a run, and
  // overlap briefly during walking. Rapid pivots take smaller steps.
  const baseline = Math.max(speed, m * align * 3.614)
  // Take shorter, quicker steps through the walk-to-run transition.
  // Otherwise a foot is planted so far ahead that the pelvis has to
  // drop abruptly to reach it. Keep speed and steering independent.
  const brisk = ease(1.34, 2.43, baseline) * (1 - ease(2.43, 4.78, baseline))
  const hz = clamp(0.698 + 0.26 * baseline + 0.247 * brisk + 0.151 * Math.abs(turn), 0.79, 2.58)
  let duty = mix(0.557, mix(0.337, 0.37, turning), Math.max(fast, turning * 0.47))
  let pace = hz,
    descent = false
  if (w.treads && !w.flying && Math.abs(vz) > 1.01 && Math.abs(vx) < speed * 0.4 && Math.abs(turn) < 1.5) {
    // One long stride per riser on the run, two shorter steps on foot.
    // Steer the next beat gradually so a heel lands on the tread, even
    // if the builder arrives with the other foot leading.
    const up = vz < 0
    const dist = startStep - p.z
    const entry = ease(-2.96, -0.41, dist) * ease(tread * stairs.length + 3.1, tread * stairs.length + 0.25, dist)
    descent =
      !up && dist < tread * stairs.length + 1.37 && dist > -0.84 && align * m >= 0.5 && Math.abs(vx) < speed * 0.24
    const factor = descent || fast > 0.61 ? 0.5 : 1
    if (descent) duty = 0.444
    const contact = descent ? contactZ : !up && factor === 1 ? 0.18 : -0.18
    const ideal = ((dist * (up ? 1 : -1) - contact) * factor) / tread + 1 - duty
    const slip = ideal - w.clock.beat
    const delta = slip - 0.5 * Math.round(slip * 2)
    const sync = (Math.abs(vz) * factor) / tread
    const lock = ease(0.94, 0.61, Math.abs(sync - hz)) * entry
    pace = mix(hz, sync + clamp(6.86 * delta, -0.34, 0.44), lock)
    if (descent) pace = sync + clamp(delta * 13, -0.73, 0.73)
  }
  const ascent =
    approach &&
    vz < -(w.riseStep ? 0.38 : 1.1) &&
    m * align > 0.35 &&
    Math.abs(vx) < -vz * 0.22 &&
    Math.abs(turn) < 1.7 &&
    !descent
  const spacing = -desired.z > 2.61 ? tread : tread * 0.5
  if (ascent) {
    duty = spacing === tread ? 0.507 : 0.545
    pace = -vz / (2 * spacing)
  } else if (approach) duty = Math.max(duty, 0.539)
  momentum(w, delta, turn, speed, m, kick || w.flying)
  const c = advance(w.clock, speed, turn, 5.3, pace, align * m)
  if (c.started) c.beat = 0.167 + 0.05 * fast
  c.run = ramp(c.run, running, 17)
  const plane = p.y - 0.87
  const scan = (x, z) => w.height(x, p.y - 0.21, z)
  // A downhill leap can clear several steps. An empty probe means there
  // is no support in range, not that the floor is at the current height.
  const ground = w.flying ? w.height(p.x, p.y - 0.21, p.z, 8) : scan(p.x, p.z)
  const height = ground == null ? Infinity : plane - ground
  if (kick) w.launch = 0.17
  else w.launch = Math.max(0, w.launch - dt)
  // Unfold for the actual approach to a landing. A height threshold
  // snaps the knees on a long fall and can leave a boot in midair.
  // The capsule needs room to roll over the stair nose. Its bottom
  // can be a full riser above the tread while a boot is still planted.
  // Only follow the stairs while grounded on approach. A real jump
  // retains its launch and free-fall all the way to contact.
  const stairZone = w.treads && stairHeight(w.world, p.x, p.z, stepSupport ? 2.35 : 1.46, 0.14) > 0
  const touchedLip = w.airTime > 0.45 && Math.abs(velocity.y) < 0.28 && height < 0.49
  const climbing = stairZone && !w.launch && height < 0.93 && (!w.flying || height <= 0.012 || touchedLip)
  const flight = w.launch > 0 || (!climbing && height > (w.flying ? 0.012 : 0.112))
  if (flight && !w.flying) {
    w.airTime = 0
    w.launchOffset = (w.stepY ?? plane) - plane
    const z = w.feet.map(f => (f.p ? dir(f.p.x - p.x, f.p.z - p.z, -w.yaw).z : 0))
    w.lead = z[0] < z[1] ? 0 : 1
  }
  w.airTime = flight ? w.airTime + dt : 0
  let vy = kick ? 5.7 : velocity.y
  // Follow the slope, and take off what gravity would add: nobody slides down it, standing or walking.
  if (slope != null && !flight && !kick) vy = G * dt - vz * slope - clamp((height - 0.002) * 12, 0, 0.6)
  // A capsule catches on vertical lips above its center of curvature. A
  // short look-ahead lifts the front foot over walkable treads. Probe at
  // boot height and obey the next actual step, including a moving bridge.
  if (w.treads && !flight && m > 0.06 && ground !== null && height < 0.56) {
    const stride = Math.max(0.001, len(desired.x, desired.z))
    const reach = 0.41 + 0.072 * Math.min(5.3, stride)
    const top = scan(p.x + (desired.x * reach) / stride, p.z + (desired.z * reach) / stride)
    const dz = top - plane
    if (top !== null && top - ground <= 0.512 && dz > 0.001 && dz <= 0.52)
      vy = Math.max(vy, Math.min(3.18, dz * 12.7 + 0.11))
  }
  const eta = vy >= 0 || ground == null ? 1 : (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, height))) / G
  const tuck = ease(0, 0.205, w.airTime) * ease(0.006, 0.275, eta)
  const descend = ease(0.35, 0.032, eta)
  w.jump = tuck
  w.impactForce = (w.impactForce || 0) * Math.exp(-dt * 11)
  if (!flight && !climbing && Math.abs(velocity.y) < 0.055 && w.lastY < -0.86)
    w.impactForce = clamp(-w.lastY / 5.6, 0, 1)
  w.impact = ramp(w.impact, Math.min(1, 1.73 * w.impactForce), 32)
  if (w.flying && !flight) c.beat = w.lead === 1 ? 0.14 : 0.64
  // Start the leap at the current support height and blend into the
  // ballistic path while the knees tuck.
  const takeoff = flight ? w.launchOffset * (1 - ease(0, 0.21, w.airTime)) : 0
  w.flying = flight
  w.lastY = velocity.y
  const wasSwing = w.feet.map(f => !!f.from)
  const previous = stairZone ? w.contacts || w.feet.map(f => ({ yaw: f.yaw, p: f.p && { ...f.p } })) : null
  const climb = ascent && climbing && !flight && startStep - p.z < tread * stairs.length - 0.61
  w.ascent = ramp(w.ascent || 0, climb ? 1 : 0, climb ? 19 : 11)
  if (!climb) w.riseStep = undefined
  const plan = climb
    ? ascendingStep(w, p.z + vz * dt, duty, spacing)
    : descent && climbing && !flight
      ? descendingStep(w, p.z + vz * dt, duty)
      : null
  if (!descent || !plan) w.stepSide = undefined
  const projected = { x: mix(vx, desired.x, 0.23), z: mix(vz, desired.z, 0.23) }
  w.staircase = climbingZone && climbing && !descent && !flight && (approach || vz < 0)
  const handoff = plan || flight ? null : footwork(w, p, projected, turn, delta, m, duty, fast, w.staircase)
  if (!handoff) w.steps = null
  // Never snap the upper body to a newly chosen leading foot. Keep time
  // between contacts and ease the arms back into phase over a few ticks.
  const beat = (w.poseBeat ?? c.beat) + (c.active ? c.rate * dt : 0)
  const error = c.beat - beat
  const drift = error - Math.round(error)
  w.poseBeat = !handoff || (c.started && w.feet.every(f => f.age > 0.18)) ? c.beat : beat + clamp(drift, -0.019, 0.019)
  // The ray can start inside a solid wall beside the path. A point
  // above the step height is not a place to plant a boot.
  const foothold = (x, z) => {
    const y = scan(x, z)
    return !climbing && y != null && y > plane + 0.525 ? ground : y
  }
  for (const [j, foot] of w.feet.entries()) {
    const side = j === 0 ? -1 : 1
    const offset = j === 0 ? 0.5 : 0
    if (flight) {
      const lead = j === w.lead
      const reach = mix(0.05, 0.235, ease(0, 4.5, speed))
      const sweep = dir(
        side * 0.162,
        -0.041 + (lead ? -1 : 1) * ((lead ? 0.319 : 0.202) * tuck + reach * descend),
        w.yaw,
      )
      const y = plane + takeoff + 0.044
      if (!foot.inAir) {
        const start = foot.p ? dir(foot.p.x - p.x, foot.p.z - p.z, -w.yaw) : dir(side * 0.15, -0.04, 0)
        foot.launch = { ...start, y: (foot.p?.y ?? y) - y, pitch: foot.pitch, lift: foot.lift }
      }
      const start = foot.launch
      const s = ease(0, 0.189, w.airTime)
      const prev = dir(start.x, start.z, w.yaw)
      foot.p = xyz(
        p.x + mix(prev.x, sweep.x, s) + vx * dt,
        Math.max(ground == null ? -50 : ground + 0.044, y + vy * dt + mix(start.y, (lead ? 0.157 : 0.221) * tuck, s)),
        p.z + mix(prev.z, sweep.z, s) + vz * dt,
      )
      foot.lift = mix(start.lift, tuck, s)
      foot.pitch = mix(start.pitch, -tuck * (lead ? 0.224 : 0.869), s)
      foot.yaw = angMix(foot.yaw, w.yaw, 0.28)
      foot.inAir = true
      foot.from = null
      foot.age = 1
      continue
    }
    if (foot.inAir) {
      foot.floor = Math.max(
        foothold(foot.p.x, foot.p.z) ?? ground ?? plane,
        stairZone ? soleOnTread(w, foot) : -Infinity,
      )
      foot.p.y = foot.floor + 0.044
      foot.age = 0
      foot.cycle = null
      foot.settling = true
      foot.inAir = false
    }
    stride(foot, c, p, projected, w.yaw, turn, foothold, {
      duty,
      offset,
      x:
        side *
        (0.151 + 0.007 * c.run + 0.052 * ease(0, 2.65, Math.abs(c.turn)) + (handoff?.pivot ? 0.02 : 0.059) * turning),
      // Place the heel closer to the hip as speed increases.
      // The boot can roll off its toe farther behind at push-off.
      z: -0.048 + 0.026 * ease(0, 1.51, speed) + 0.047 * c.run,
      reach: 0.681,
      handoff,
      plan: plan?.(offset),
      cs: 0.044,
      level: ground ?? plane,
      lift: climbing ? mix(0.048, 0.071, c.run) : mix(0.054, 0.134, c.run),
      biped: true,
      climbing,
      side,
      ankle: climbing ? 0.401 : mix(0.84, 0.809, c.run),
      heel: mix(0.188, 0.073, c.run),
      via: c.run * 0.056,
      ik: 0.24,
      pads: w.feet,
      world: w.world,
      length: 0.184,
      width: boot.halfWidth,
      size: 0.361,
    })
    if (!foot.from && foot.p.y > foot.floor + 0.044) {
      foot.p.y = Math.max(foot.floor + 0.044, foot.p.y - 0.056)
    }
  }
  // As the trailing boot clears the standing one, follow a curved path
  // around its outside edge. Move only the airborne pad, never the support.
  let balanceX = 0,
    balanceZ = 0
  if (!flight) {
    const [left, right] = w.feet
    for (const boot of w.feet) {
      // Redirect a midair boot if the runner changes direction after
      // takeoff. Preserve the landing toe and bend the knee to recover.
      if (!boot.from) continue
      const pos = dir(boot.p.x - p.x, boot.p.z - p.z, -w.yaw)
      const err = pos.x - clamp(pos.x, -0.349, 0.349)
      const steer = dir(err * ease(0.001, handoff ? 0.74 : 0.377, boot.lift), 0, w.yaw)
      boot.p.x -= steer.x
      boot.p.z -= steer.z
      // Keep the raised knee bent as the trailing foot comes through.
      const dz = pos.z - clamp(pos.z, -0.456, 0.464)
      const fore = dir(0, dz * ease(0.001, handoff ? 0.68 : 0.429, boot.lift), w.yaw)
      boot.p.x -= fore.x
      boot.p.z -= fore.z
    }
    const frame = xyz(p.x + vx * dt, plane, p.z + vz * dt)
    const bearing = handoff ? clamp(wrap(angMix(left.yaw, right.yaw, 0.5) - w.yaw), -0.856, 0.856) : 0
    const boxes = w.feet.map((f, j) => {
      const side = j ? 1 : -1
      const { base, q, angle, heading, ankle } = bootPose(copyPad(f), side, frame, w.yaw, w.jump)
      if (handoff) {
        const dx = ankle.x - side * body.hip,
          dz = ankle.z
        const reach = Math.hypot(dx, dz)
        const wide = ease(0.046, 0.21, Math.abs(dx))
        const weight = (0.16 * ease(0.185, 0.43, reach) * wide * (1 - 0.55 * f.lift)) / Math.max(0.1, reach)
        balanceX += dx * weight
        balanceZ += Math.min(0, dz) * weight
      }
      const c = at(base, q, 0, 0.091, 0)
      const ch = Math.abs(Math.cos(heading - bearing)),
        sh = Math.abs(Math.sin(heading - bearing))
      const d = 0.184 * Math.abs(Math.cos(angle)) + 0.097 * Math.abs(Math.sin(angle))
      return { c, x: 0.134 * ch + d * sh, z: 0.134 * sh + d * ch }
    })
    const [a, b] = boxes
    const span = dir(b.c.x - a.c.x, b.c.z - a.c.z, -bearing)
    const lateral = Math.max(0, a.x + b.x + 0.018 - span.x)
    const reach = a.z + b.z
    const arc = ease(reach + 0.146, reach, Math.abs(span.z)) * (1 - ease(0.289, 0.431, Math.abs(b.c.y - a.c.y)))
    // Share clearance continuously while both boots are in the air.
    const share = (b, i) => (wasSwing[i] && (!b.from || b.u > 0.44) ? 1 : ease(0.001, 0.097, b.lift))
    const la = share(left, 0),
      ra = share(right, 1)
    const swing = (Math.min(0.664, lateral) * arc) / Math.max(1, la + ra)
    const shift = dir(swing, 0, w.yaw + bearing)
    left.p.x -= shift.x * la
    left.p.z -= shift.z * la
    right.p.x += shift.x * ra
    right.p.z += shift.z * ra
  }
  // Shift over the support boot on a wide pivot. Smooth this at the
  // physics rate so a fast heel roll cannot jerk the upper body.
  w.balanceX = ramp(w.balanceX || 0, balanceX, 45)
  w.balanceZ = ramp(w.balanceZ || 0, balanceZ, 41)
  w.contacts = stairZone ? w.feet.map((f, j) => crossRiser(w, previous[j], f)) : null
  if (climbing) {
    // Smooth the support height between treads. Keep the visual root
    // within leg reach of the lower ankle as the other one comes up.
    let target = ground + (vz > 0.4 ? 0.012 : 0.42)
    for (const [j, f] of w.feet.entries()) {
      const placed = w.contacts[j]
      const a = bootPose(copyPad(placed), j ? 1 : -1, p, w.yaw, 0).ankle
      const rise = Math.sqrt(Math.max(0.135, 0.61 ** 2 - (a.x - (j ? 1 : -1) * body.hip) ** 2 - (a.z * 0.91) ** 2))
      const rest = placed.p.y - 0.044
      target = Math.min(target, p.y + a.y + rise - mix(0.731, 0.69, c.run) + 0.021, rest + 0.025)
      // Bend the support knee before the leading foot reaches a lower tread.
      if (f.from && f.target && f.target.y < f.from.y - 0.05) {
        if (plan) {
          // Load the lower leg just before its heel arrives. Anticipate
          // the vertical damping time, even when the pace changes.
          const remaining = (1 - f.u) * 2 * (1 - duty)
          const t = remaining - (vz * 0.029) / tread
          const heel = f.target.y - 0.044
          if (remaining < 1) target = Math.min(target, heel - 0.084 + 0.558 * ease(0.079, 0.727, t))
        } else {
          const time = (1 - f.u) * (f.duration || f.cycles / c.rate)
          target = Math.min(target, f.target.y - 0.044 - 0.088 + Math.max(0, time - 0.036) * 3.83)
        }
      }
    }
    // Lift with the leading leg as it straightens. The capsule can already
    // be on the upper box while the heel behind is carrying most of the load.
    if (climb) {
      const land = tread * 0.255
      const step = (startStep - p.z - vz * 0.056 + spacing * 0.493 - land) / spacing
      const n = Math.floor(step)
      const surface = k =>
        stairHeight(w.world, p.x, startStep - Math.min(tread * stairs.length - 0.01, k * spacing + land), 0, 0)
      const low = surface(n - 1),
        high = surface(n)
      const weight = mix(step - n, ease(0.035, 0.97, step - n), 0.52)
      target = mix(low, high, weight) - 0.02
    }
    const y = w.stepY ?? plane
    const speedY = clamp((target - y) * 29, -4, 3.86)
    w.stepRate = ramp(w.stepRate || 0, speedY, 68)
    w.stepY = y + w.stepRate * dt
  } else {
    w.stepRate = 0
    w.stepY = takeoff ? plane + takeoff + vy * dt : null
  }
  b.setLinvel(xyz(vx, vy, vz), true)
}
export function seek(p, x, z, yaw, range = 0, limit = 1) {
  const r = len(x - p.x, z - p.z),
    move = clamp((r - range) * 1.85, 0, limit)
  return { x: 0, z: -move, yaw: r > 0.01 ? Math.atan2(p.x - x, p.z - z) : yaw, up: false, down: false }
}
function patrol(id, t, p, yaw) {
  const a = t * 0.415 + id * 1.57
  const x = Math.sin(a) * (8 + id * 1.8),
    z = Math.cos(a) * (11 - id * 0.78)
  return seek(p, x, z, yaw, 0.2, 0.88)
}
function instinct(m, t, stress) {
  const b = m.pet,
    wp = m.walker.body.translation(),
    p = b.rb.translation()
  const yaw = b.heading
  if (m.recall > 0) {
    m.recall = Math.max(0, m.recall - dt)
    if (len(wp.x - p.x, wp.z - p.z) < 1.7) m.recall = 0
    else return seek(p, wp.x, wp.z, yaw, 1.3)
  }
  if (stress || m.bot) {
    // Walk on separate contours so the companions also cross paths under load.
    const a = 0.36 * t + m.id * 1.51 + 0.91
    return seek(p, Math.sin(a) * (5 + m.id * 1.25), Math.cos(a * 1.03) * (8 + m.id), yaw, 0.1)
  }
  if (m.pilot) return m.input
  switch (m.order) {
    case 'Follow': {
      const away = dir(0.85, 1.12, m.walker.yaw)
      return seek(p, wp.x + away.x, wp.z + away.z, yaw, Math.max(0.49, 0.45 * b.a.length))
    }
    case 'Wander': {
      const seed = m.who.seed * 0.000019,
        tick = Math.floor((t + m.id) / 4)
      const a = seed + tick * 2.39
      return seek(p, m.center.x + Math.cos(a) * 5.7, m.center.z + Math.sin(a) * 5.7, yaw, 0.3, 0.71)
    }
    default:
      return { ...still(), yaw }
  }
}
export function stepMember(m, t, stress, holding) {
  const aim =
    stress || m.bot
      ? patrol(m.id, t, m.walker.body.translation(), m.walker.yaw)
      : m.pilot || m.pet.sleep
        ? still()
        : m.input
  walk(m.walker, aim)
  gaitStep(m.pet, { ...instinct(m, t, stress), carry: holding })
}
