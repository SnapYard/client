import { wingFold } from './elbow-room.mjs'
import { makePads, plant, balance, cadence } from './contact.mjs'
import { anatomy, brickMass, xyz, len, wrap, clamp, ease, mix, forward, gripOffset, twist, spar } from './parts.mjs'
import { at, angles, dir, rotation, TAU } from './math.mjs'
import { motionClock, advance, copyPad } from './stride.mjs'
import { dt, G } from './course.mjs'

export function createAnimal(R, world, design, p, yaw = 0) {
  const a = anatomy(design),
    u = a.u
  const rb = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y + a.stance, p.z)
      .setRotation(rotation(yaw))
      .setCanSleep(false)
      .setCcdEnabled(true),
  )
  // The welded chassis has one body, with actual mass and geometry for every brick.
  // Legs are suspensions. Wings contribute a low-mass leading edge for gate contacts.
  for (const b of design.cells) {
    const leg = b.kind === 'leg',
      wing = b.kind === 'wing',
      mass = brickMass(b, u)
    const c = R.ColliderDesc.cuboid(0.48 * u, (leg ? 0.16 : 0.48) * u, 0.48 * u)
      .setTranslation(b.x * u, (b.y + (leg ? 0.34 : 0)) * u, b.z * u)
      .setMass(mass * (wing ? 0.48 : 1))
      .setFriction(0.31)
      .setCollisionGroups(0x0002ffff)
    world.createCollider(c, rb)
    if (wing) {
      const edge = spar(b)
      world.createCollider(
        R.ColliderDesc.cuboid((b.n * u) / 2, 0.09 * u, 0.39 * u)
          .setTranslation(edge.x * u, b.y * u, edge.z * u)
          .setRotation(rotation(twist(b)))
          .setMass(mass * 0.52)
          .setFriction(0.09)
          .setCollisionGroups(0x0002ffff),
        rb,
      )
    }
  }
  const feet = makePads(a)
  const bias = a.soles.reduce((n, l) => n + Math.sign(l.x) * (a.leg - l.n), 0) * 0.213
  return {
    clock: motionClock(),
    bias,
    R,
    world,
    design,
    a,
    rb,
    feet,
    ray: new R.Ray(xyz(0, 0, 0), xyz(0, -1, 0)),
    gait: 0,
    flap: 0,
    air: 0,
    contacts: 0,
    takeoff: 0,
    rest: 0,
    speed: 0,
    effort: 0,
    wingPower: 0,
    flare: 0,
    fold: 0,
    jaw: 0,
    bite: 0,
    crouch: 0,
    awake: 0,
    sleep: false,
    upHeld: false,
    idle: 0,
    stepTime: 0,
    look: 0,
    onFloor: false,
    heading: yaw,
  }
}

/** Off its pedestal, for whoever moves it: sim/pedestal.mjs puts it up there. */
function takeDown(an) {
  if (!an.plate) return
  an.world.removeCollider(an.plate, true)
  an.plate = null
  an.rb.lockTranslations(false, true)
  an.rb.lockRotations(false, true)
}
export function moveBody(an, p, yaw = 0) {
  const { rb, a } = an
  takeDown(an)
  rb.setTranslation(xyz(p.x, p.y + a.stance, p.z), true)
  rb.setRotation(rotation(yaw), true)
  rb.setLinvel(xyz(0, 0, 0), true)
  rb.setAngvel(xyz(0, 0, 0), true)
  an.heading = yaw
  an.crouch = 0
  an.takeoff = 0
  an.air = an.rest = 0
  an.flare = 0
  an.contacts = 0
  an.speed = 0
  an.feet = makePads(a)
  an.clock = motionClock()
  an.gait = an.effort = an.topple = 0
}
export function sleep(an, on) {
  if (an.sleep === on) return
  an.sleep = on
  const { R, rb } = an
  rb.setBodyType(on ? R.RigidBodyType.KinematicPositionBased : R.RigidBodyType.Dynamic, true)
  rb.setLinvel(xyz(0, 0, 0), true)
  rb.setAngvel(xyz(0, 0, 0), true)
  if (!on) {
    takeDown(an)
    an.awake = 1.65
    an.gait = 0
    an.takeoff = 0.01
  }
}
// A brief dog paddle after a missed crossing. Water takes the fall's
// momentum, then a less frantic pair of strokes brings the eye up for air.
// Reuse the actual legs, joints and wing hinges of the player's build.
function paddle(an, seconds, surface, swim) {
  const { a, rb } = an
  const p = rb.translation(),
    q = rb.rotation(),
    v = rb.linvel(),
    rot = angles(q)
  const u = a.u
  const settle = ease(0.47, 1.33, seconds)
  const beat = TAU * (swim ? seconds * 1.87 : 2.35 * seconds - 0.31 * seconds * seconds)
  const bob = 0.265 * Math.sin(beat - 1.3)
  const rise = ease(0.035, 0.249, seconds)
  const height = surface + u * (-0.34 + rise * (0.81 + bob + 0.285 * (1 - settle)))
  const force = (height - p.y) * 183 - v.y * 13.7
  const pulse = 0.38 + 0.25 * Math.sin(2 * beat)
  const advance = u * rise * pulse
  const drag = 7.8
  const crawl = swim ? dir(swim.x, swim.z, swim.yaw) : null
  const swimSpeed = (1.26 + 0.99 * pulse) * (a.soles.length ? 1 : 0)
  const step = a.mass * dt
  rb.applyImpulse(
    xyz(
      ((crawl ? crawl.x * swimSpeed : advance) - v.x) * drag * step,
      (G + clamp(force, -25, 44)) * step,
      ((crawl ? crawl.z * swimSpeed : -advance * 0.7) - v.z) * drag * step,
    ),
    true,
  )
  const pitch = -0.1 + rise * (0.34 + 0.076 * Math.sin(beat + 0.4))
  const roll = 0.132 * Math.cos(beat - 1.1)
  const yaw = (swim ? swim.yaw : -1.41 * ease(0.025, 0.51, seconds)) - 0.084 * Math.sin(beat) * rise
  const tilt = dir(clamp(wrap(pitch - rot.pitch) * 14, -4, 4), clamp(wrap(roll - rot.roll) * 15, -4, 4), rot.yaw)
  rb.setAngvel(xyz(tilt.x, clamp(wrap(yaw - rot.yaw) * 14, -4.65, 4.65), tilt.z), true)
  an.heading = rot.yaw
  an.onFloor = false
  an.contacts = 0
  an.air += dt
  an.speed = len(v.x, v.z)
  an.effort = mix(an.effort, 0.72 - 0.24 * settle, 0.16)
  an.gait = (beat / TAU) % 1
  an.clock.turn = an.clock.brake = an.look = 0
  an.fold = mix(an.fold, 0.19 + 0.035 * Math.cos(beat), 0.096)
  an.flap = an.gait
  an.flare = 0
  an.wingPower = mix(an.wingPower, 0.44, 0.16)
  const squeak = ease(0.18, 0.32, seconds) * (1 - ease(0.42, 0.63, seconds))
  an.jaw = mix(an.jaw, 0.186 + 0.52 * squeak, 0.22)
  for (const [i, f] of an.feet.entries()) {
    const b = a.legs[i]
    const phase = beat + (f.side < 0 ? Math.PI : 0) + (f.fore ? 0 : Math.PI)
    const sweep = Math.sin(phase)
    const kick = Math.cos(phase)
    const reach = b.n * (0.58 + 0.15 * kick)
    const target = at(
      p,
      q,
      (b.x + f.side * (0.37 + 0.163 * sweep)) * u,
      (b.y + 0.48 - reach) * u,
      (b.z + 0.44 * b.n * sweep + (f.fore ? -0.18 : 0.36)) * u,
    )
    if (f.p) {
      // Ease the landing tuck into the first outward kick.
      f.p.x = mix(f.p.x, target.x, 0.34)
      f.p.y = mix(f.p.y, target.y, 0.34)
      f.p.z = mix(f.p.z, target.z, 0.34)
    } else f.p = target
    f.contact = 0
    f.yaw = rot.yaw + f.side * 0.21
    f.pitch = 0.22 - 0.41 * kick
    f.lift = 0.5 - 0.5 * kick
  }
}

/** Lying on its belly across an edge, with no foot that reaches the ground. */
export const beached = an => an.air > 0.3 && Math.abs(an.rb.linvel().y) < 0.04
export function gaitStep(an, cmd) {
  if (an.sleep) return
  if (cmd.paddle != null) return paddle(an, cmd.paddle, cmd.surface, cmd.swim)
  const { rb, a } = an
  const p = rb.translation(),
    q = rb.rotation(),
    v = rb.linvel(),
    rot = angles(q)
  // Once support is lost, switch the Heart's motors off. Gravity and
  // contact between the real brick colliders determine the resting pose.
  if (an.support?.unstable) {
    an.topple = (an.topple || 0) + dt
    if (an.topple > 0.14) cmd = { ...cmd, yaw: rot.yaw, x: 0, z: 0, up: false }
  }
  const wants = len(cmd.x, cmd.z)
  const steer = cmd.face
  const wanted = steer ? (wants > 0.045 ? cmd.yaw + Math.atan2(-cmd.x, -cmd.z) : rot.yaw) : cmd.yaw
  const delta = wrap(wanted - rot.yaw)
  const turn = clamp(delta * 11, -5.3, 5.3)
  const alignment = steer && an.onFloor ? mix(0.08, 1, ease(1.8, 0.32, Math.abs(delta))) : 1
  const direction = dir(cmd.x / Math.max(1, wants), cmd.z / Math.max(1, wants), cmd.yaw)
  an.heading = rot.yaw
  an.awake = Math.max(0, an.awake - dt)
  an.idle += dt
  an.takeoff = Math.max(0, an.takeoff - dt)
  const speed = (an.speed = len(v.x, v.z)),
    walking = a.maxWalk || 0.5
  // At a pivot cadence follows the outside foot's arcing path, even
  // when the Heart itself is almost still.
  const edgeSpeed = Math.abs(turn) * a.u * 1.77
  const pace = Math.max(speed + 0.52 * edgeSpeed, edgeSpeed)
  const rate = clamp(
    1.04 + Math.sqrt(pace / Math.max(0.21, a.u * a.leg * 1.75)) * 0.815 + Math.abs(turn) * 0.202,
    1.17,
    3.56,
  )
  const pogo = a.soles.length === 1 && !a.wings.length
  const steps = Math.max(rate, cadence(a, an.clock, speed))
  const prevBeat = Math.floor(an.clock.beat)
  const clock = advance(
    an.clock,
    speed,
    turn,
    walking,
    pogo ? Math.min(rate, 2.52) : steps,
    Math.min(1, wants) * alignment,
  )
  an.effort = clock.effort
  an.freq = clock.rate
  an.gait = (clock.beat + 1) % 1
  const pivotBrake = 1 - 0.176 * ease(1.33, 5.15, Math.abs(clock.turn))
  const projected = {
    x: mix(v.x, direction.x * walking * alignment * pivotBrake, 0.23),
    z: mix(v.z, direction.z * walking * alignment * pivotBrake, 0.23),
  }
  an.crouch = mix(an.crouch, cmd.crouch || 0, 0.145)
  plant(an, p, q, v, rot.yaw, turn, projected)
  const force = a.mass * dt
  const canFlap = a.lift > 0.08 && !an.topple,
    down = cmd.down,
    up = cmd.up
  if (pogo && !up && an.onFloor && Math.floor(clock.beat) > prevBeat && wants > 0.4 && speed > walking * 0.18) {
    const vigor = ease(0.13, 0.64, an.effort)
    const rise = Math.min(a.u * 0.58, 0.096) * vigor
    const push = Math.max(0, Math.sqrt(2 * G * rise) - v.y)
    rb.applyImpulse(xyz(0, a.mass * push, 0), true)
    an.takeoff = Math.max(an.takeoff, 0.13 * vigor)
  }
  if (up && !an.upHeld && an.onFloor && a.soles.length) {
    // Aim the runway jump for a consistent vertical launch speed. The
    // walking spring may be winding up or down after pausing for a lesson.
    // Cancel only that small residual, never a fall or a midair maneuver.
    const springSpeed = cmd.runway ? clamp(v.y, -0.8, 0.8) : 0
    rb.applyImpulse(xyz(0, a.mass * Math.max(0, Math.sqrt(2 * G * a.u * 2.9) - springSpeed), 0), true)
    // Start with an open upstroke as the feet leave. The phase is
    // hidden while tucked and must never reset during a repeated flap.
    if (canFlap && an.fold > 0.97) an.flap = 0.115
    an.takeoff = 0.16
    an.onFloor = false
    an.air = 0.001
  }
  an.upHeld = up
  // A hop is only as high as the step in front, and carries the body over the edge even from a standstill right against it.
  if (cmd.hop && (an.onFloor || beached(an)) && !an.takeoff && !an.topple) {
    rb.applyImpulse(xyz(0, a.mass * Math.max(0, Math.sqrt(2 * G * cmd.hop) - v.y), 0), true)
    an.takeoff = 0.16
    an.onFloor = false
    an.air = 0.001
  }
  let fly = 0,
    limit = a.maxWalk,
    grip = an.onFloor ? 10 : cmd.leap ? 7 : 0
  const flying = canFlap && (!an.onFloor || up) && !down
  // Induced drag allows a glide but no thrust from undersized wings.
  if (canFlap && !an.onFloor) {
    const powered = clamp((a.lift - 0.75) / 0.58, 0, 1)
    const sink = mix(-2.6, -0.86, clamp(a.lift * 1.75, 0, 1))
    // Descend overrides even a large wing. A powered pair trims to level flight.
    const target = down ? -3.65 : up ? mix(sink, 3.45, powered) : mix(sink, 0, powered)
    // A climb rises on the downstroke. Release the controls to hold a
    // stable height, including when sighting a gate in the Eye camera.
    const thrust = -Math.cos(TAU * an.flap) * (up ? 2.82 : 1.32 * ease(0.04, 0.62, wants)) * an.wingPower * powered
    const lift = clamp(G + thrust + (target - v.y) * (up || down ? 5.2 : 8), 0, G * (0.6 + a.lift))
    rb.applyImpulse(xyz(0, lift * force, 0), true)
    fly = clamp(v.y * 0.048, -0.24, 0.17) + 0.202 * an.flare + 0.045 * an.wingPower * Math.sin(TAU * an.flap - 1.12)
    limit = mix(3.7, 6.9, clamp(a.lift, 0, 1))
    grip = clamp(a.lift * 7, 0, 5)
  }
  // Told to come down, yet hardly sinking: a wing tip or a low brick is on the
  // ground and no foot is. Once it has settled it stays so until it is sent up or on.
  const held = !an.onFloor && an.air > 0.2 && Math.abs(v.y) < 0.9
  an.rest = down && (held || an.rest > 0.15) ? an.rest + dt : 0
  // Open the wing at takeoff and fold it once the feet have taken weight.
  // A short unloaded interval between footfalls must not make a runner flap.
  if (a.wings.length) {
    const folded = !up && (an.onFloor || (an.air < 0.055 && an.fold > 0.7))
    an.fold = mix(an.fold, folded ? 1 : 0, folded ? 0.038 : 0.115)
  }
  // A short pair gives one visible kick, then holds a glide.
  const effort = a.lift > 0.85 ? (up ? 1 : 0.602) : 0.145 + 0.776 * (1 - ease(0.148, 0.344, an.air))
  an.wingPower = mix(an.wingPower, flying ? effort : 0.05, 0.07)
  an.flap = (an.flap + dt * mix(0.84, 2.52, an.wingPower)) % 1
  if (grip > 0 && !(an.topple > 0.3)) {
    const stumble = Math.abs(a.limp) * ease(0.034, 0.38, an.effort)
    const phase = an.gait * TAU + (a.limp < 0 ? Math.PI : 0)
    // A momentary check, a loaded catch and a quicker make-up step. Both
    // the lighter and heavier periods feed the same speed-limited motor.
    const trudge = 0.88 - 0.477 * Math.cos(phase - 0.055) - 0.148 * Math.cos(2 * phase + 0.245)
    const pulse = mix(
      1 - an.effort * (0.044 + a.spread * 0.24) * (0.5 + 0.5 * Math.sin(an.gait * TAU)),
      trudge,
      stumble,
    )
    const side = canFlap && !an.onFloor ? 0.68 : 1
    const move = dir((side * cmd.x) / Math.max(1, wants), cmd.z / Math.max(1, wants), cmd.yaw)
    // A turned pad pushes best toward its own toes. Weight by the actual
    // contact for this step so an airborne paw never changes traction.
    if (an.onFloor && a.turnedFeet && wants > 0.01) {
      const local = dir(move.x, move.z, -rot.yaw)
      const mag = Math.max(0.001, len(local.x, local.z))
      let loss = 0
      const feet = an.feet
      for (let i = 0; i < feet.length; i++) {
        if (!feet[i].contact || !a.legs[i].r) continue
        const axis = forward(a.legs[i])
        const along = (local.x * axis.x + local.z * axis.z) / mag
        loss += feet[i].contact * (0.26 * (1 - along * along) + 0.18 * Math.max(0, -along))
      }
      limit *= 1 - loss / an.contacts
    }
    const pace = limit * (an.onFloor ? pulse * alignment * pivotBrake : 1)
    const ax = clamp((move.x * pace - v.x) * grip, -18, 18),
      az = clamp((move.z * pace - v.z) * grip, -18, 18)
    rb.applyImpulse(xyz(ax * force, 0, az * force), true)
  }
  // Raise the carried load with the normal pitch servo. The cargo stays
  // on the jaw, with its mass, support footprint and contacts intact.
  const brace = cmd.carry && cmd.brace ? Math.min(0.245, cmd.brace) : 0
  balance(an, rot, wanted, speed, turn, fly + brace)
  an.bite = Math.max(0, an.bite - dt)
  an.jaw = mix(an.jaw, an.bite > 0 ? 1 : cmd.carry ? 0.39 : 0, 0.17)
}
export function socket(p, q, a, jaw = true, radius = 0) {
  const b = jaw ? a.jaw : a.eye
  if (!b) return null
  const u = a.u
  if (jaw) {
    const c = gripOffset(b, radius / u)
    return at(p, q, c.x * u, c.y * u, c.z * u)
  }
  const f = forward(b)
  return at(p, q, (b.x + 0.57 * f.x) * u, b.y * u, (b.z + 0.57 * f.z) * u)
}
export function animalSample(an) {
  const { rb, feet, gait, flap, wingPower, jaw, look, sleep, onFloor, speed, effort } = an
  return {
    p: { ...rb.translation() },
    q: { ...rb.rotation() },
    feet: feet.map(copyPad),
    turn: an.clock.turn,
    lean: an.clock.brake,
    air: an.air,
    gait,
    flap,
    wingPower,
    flare: an.flare,
    fold: wingFold(an),
    jaw,
    look,
    sleep,
    onFloor,
    speed,
    effort,
  }
}
