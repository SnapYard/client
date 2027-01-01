import { clamp, ease, len, voice, xyz } from './parts.mjs'
import { dt } from './course.mjs'
import { crossing, plan } from './paths.mjs'
import { moveBody } from './creature.mjs'

// Same poses for the host's Rapier colliders, the remote scene and the
// camera. Each section has its own falling time. There is no "won the race"
// timer. A step only holds while there is a surface under a foot.
export const span = {
  level: 1.56,
  water: -2.42,
  paddleTime: 1.48,
  lip: -90,
  tiles: 12,
  width: 4.5,
  ready: 2.3,
  start: xyz(0, 1.56, -88.35),
  home: xyz(0, 1.59, -84),
  finish: xyz(0, 1.56, -104.65),
  brake: xyz(-4.65, 1.56, -87.26),
  bell: xyz(3.19, 1.56, -86.65),
  switch: xyz(5.67, 1.56, -89),
  perch: xyz(6.19, 1.56, -85.27),
}
const depth = 6.5
const range = (p, q) => len(p.x - q.x, p.z - q.z)
export const dropAt = i => span.ready + 1.42 + i * 0.342
// The cut-out stops the winch when a runner goes under a rising plank.
// An early jump should never be catapulted back up by the next piston.
export const winchTime = (s, t) => (s.stoppedAt ?? t) - s.begin
export function slabPose(state, t, i) {
  const sec = winchTime(state, t)
  const top = ease(span.ready - 0.77 - i * 0.131, span.ready - i * 0.131, sec)
  const falling = state.lock ? 0 : clamp((sec - dropAt(i)) * 1.18, 0, 1)
  const sign = i % 2 ? 1 : -1
  return {
    x: sign * falling * falling * 0.53,
    y: span.level - 0.2 - depth * (1 - top + falling ** 2),
    z: span.lip - i - 0.5,
    tilt: sign * (0.17 * Math.sin(Math.PI * top) + 0.69 * falling * falling),
    falling,
    top,
  }
}
export function keeperPose(state, t) {
  const t0 = state?.call
  const f = t0 == null ? 0 : ease(0, 1.63, t - t0)
  const { perch: a, switch: b } = span
  return xyz(a.x + (b.x - a.x) * f + 0.84 * Math.sin(f * Math.PI), span.level, a.z + (b.z - a.z) * f)
}
export function spanEngine(R, world) {
  const deck = []
  const pos = p => xyz(p.x, p.y, p.z)
  const rot = p => ({ x: 0, y: 0, z: Math.sin(p.tilt / 2), w: Math.cos(p.tilt / 2) })
  function sync(s, t) {
    if (s?.begin == null) {
      for (const rb of deck) world.removeRigidBody(rb)
      deck.length = 0
      return
    }
    for (let i = 0; i < span.tiles; i++) {
      const p = slabPose(s, t, i)
      if (!deck[i]) {
        const rb = world.createRigidBody(
          R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z).setRotation(rot(p)),
        )
        world.createCollider(R.ColliderDesc.cuboid(span.width / 2, 0.2, 0.5).setFriction(0.72), rb)
        deck.push(rb)
      }
      deck[i].setNextKinematicTranslation(pos(p))
      deck[i].setNextKinematicRotation(rot(p))
    }
  }
  return { sync }
}

function atBridge(w, m) {
  const b = m.brain
  m.landed = true
  b.blocked = 0
  b.encounter = null
  b.cross = { phase: 'landed', since: w.t }
}
export function reachedMeadow(w, m) {
  // Celebrate only a physical touchdown, not a return from the bench.
  atBridge(w, m)
  w.tell('meadow', m.id)
}
function resetCrossing(w, m) {
  const b = m.brain
  moveBody(m.pet, span.home)
  m.pet.awake = 0.89
  b.blocked = 0
  b.last = { ...m.pet.rb.translation() }
  if (w.span?.id === m.id) w.span = null
}
export function returnToSpan(w, m, miss = '') {
  resetCrossing(w, m)
  atBridge(w, m)
  if (miss) pauseCrossing(w, m, m.brain.cross, miss)
}
export function newAttempt(w, m, op) {
  const c = m.brain.cross
  if (m.brain.prompt || !c || c.phase !== 'lesson' || c.id !== op.id || op.rev !== m.personality.rev || w.cleared)
    return 'The crossing has changed.'
  c.phase = 'landed'
  c.since = w.t
  c.miss = ''
  return ''
}
function pauseCrossing(w, m, c, why) {
  c.phase = 'lesson'
  c.since = w.t
  c.id = ++m.turn
  c.miss = why
  m.brain.phase = 'Back in the meadow'
}
function retry(w, m, c, why) {
  resetCrossing(w, m)
  pauseCrossing(w, m, c, why)
  w.tell('puzzled', m.id)
}
function start(w, m, c) {
  const { route, rush, delay, pace } = crossing(m.personality)
  c.path = route
  c.phase = route === 'clock' ? 'align' : 'seek'
  c.since = w.t
  c.rush = rush
  c.delay = delay
  c.pace = pace
  c.broken = 0
  c.reached = 0
  c.aligned = false
  c.lock = false
  c.held = 0
  c.depart = null
  m.brain.blocked = 0
  m.brain.last = { ...m.pet.rb.translation() }
  w.span = { id: m.id, path: route, begin: null, lock: false, call: null }
}
function mount(w, m, c) {
  c.phase = 'count'
  c.since = w.t
  const s = w.span
  s.begin = w.t
  s.lock = c.lock
  c.depart = c.lock ? span.ready : c.rush ? span.ready * (1 - c.rush) : null
  w.tell('winch', m.id)
}
export function showSpan(w, m, out) {
  const c = m.brain.cross
  if (!c) return
  out.cross = {
    id: c.id,
    phase: c.phase,
    miss: c.miss,
    path: c.path,
    since: c.since,
    progress: c.reached,
  }
}
// Let the lock, the ringing bell and actual contact at the brake decide
// how a crossing plays out. Body speed, turning and stance remain physical.
export function cross(w, m, face, idle, stopped) {
  const { brain: b, pet: a } = m,
    c = b.cross
  const p = a.rb.translation()
  const wait = (phase, look = span.finish) => {
    b.phase = phase
    b.blocked = 0
    b.last = { ...p }
    return idle(a, look)
  }
  if (c.phase === 'lesson') return wait('Back in the meadow')
  if (c.phase === 'landed') {
    const other = w.span
    if (other && other.id !== m.id && other.helper === m.id) {
      const friend = w.members.get(other.id)
      const helping = friend?.pet.rb.translation()
      if (other.latched || (range(p, span.switch) < 0.29 && a.onFloor))
        return wait('Holding the brake for ' + (friend?.who.name || 'a friend'), helping)
      b.phase = 'Answering the bell'
      // Travel around the outside of the caller and its folded wings.
      // Don't cut across the bell and nudge the caller over the edge.
      const outside = xyz(span.switch.x, span.level, -83.12)
      if (c.assisting !== other) {
        if (range(p, outside) > 0.46) return face(a, outside, 0, 1)
        c.assisting = other
      }
      return face(a, span.switch, 0, 1)
    }
    if (w.t - c.since < 0.84) return wait('Safe landing')
    if (other && other.id !== m.id) {
      const friend = w.members.get(other.id)
      const otherPos = friend?.pet.rb.translation()
      // Spectators leave a clear line between the bell and the first
      // plank. A moving helper must not shove them into the caller.
      if (w.members.size > 2) {
        const x = [-2.45, -5.4, 4.5, 0][m.id]
        const spot = xyz(x, span.level, m.id === 3 ? -78.7 : -80.1)
        if (range(p, spot) > 0.45) {
          b.phase = 'Making room for a friend'
          return face(a, spot, 0, 0.88)
        }
        return wait('Watching the crossing', otherPos)
      }
      // A shy onlooker keeps clear of company at the bell. A social one
      // can answer a call if it has flown over on its own.
      if (
        other.path === 'duet' &&
        otherPos &&
        range(otherPos, p) < 5.52 &&
        plan(m.personality, 'keeper').values[3] < 0.36 &&
        p.x > -3.85
      ) {
        b.phase = 'Giving a friend some space'
        return face(a, xyz(-4.12, span.level, -82), 0, 0.7)
      }
      return wait('Watching the crossing', otherPos)
    }
    if (w.offer(m)) return wait('Watching the bridge')
    start(w, m, c)
  }
  const s = w.span
  if (!s || s.id !== m.id) return wait('Waiting for the bridge')
  if (c.phase === 'seek') {
    const brake = c.path === 'brake'
    const dest = brake ? span.brake : span.bell
    b.phase = brake ? 'Inspecting the blue brake' : 'Calling the keeper'
    if (stopped(m, p)) {
      retry(w, m, c, 'stuck')
      return idle(a)
    }
    if (range(p, dest) > 0.41 || !a.onFloor) return face(a, dest, 0, 0.94)
    c.phase = 'hold'
    c.since = w.t
    if (!brake) {
      const distance = o => range(o.pet.rb.translation(), span.switch)
      const volunteer = [...w.members.values()]
        .sort((a, b) => distance(a) - distance(b))
        .find(
          o =>
            o !== m &&
            o.brain.cross?.phase === 'landed' &&
            !o.brain.prompt &&
            !o.brain.consider &&
            !(o.brain.received?.until > w.t) &&
            o.pet.onFloor &&
            plan(o.personality, 'keeper').path === 'duet',
        )
      if (volunteer) {
        s.helper = volunteer.id
        s.invited = w.t
        w.tell('voice', volunteer.id)
      } else s.call = w.t
      w.tell('keeper', m.id)
    }
  }
  if (c.phase === 'hold') {
    const friend = c.path === 'duet'
    const pad = friend ? span.switch : span.brake
    let companion = w.members.get(s.helper)
    if (s.helper != null && (companion?.brain.cross?.phase !== 'landed' || w.t - s.invited > 6.4)) {
      // The bell has a local keeper as well. A recall, a disconnect or
      // a slow companion can never strand the group in the call phase.
      s.call = w.t
      delete s.helper
      companion = null
      c.held = 0
    }
    const partner = companion ? companion.pet.rb.translation() : keeperPose(s, w.t)
    const pressing = friend
      ? companion
        ? range(partner, pad) < 0.53 && companion.pet.onFloor
        : range(partner, pad) < 0.12
      : range(p, pad) < 0.65 && a.onFloor
    c.held = pressing ? (c.held || 0) + dt : 0
    if (!friend && !pressing) {
      c.phase = 'seek'
      return face(a, pad)
    }
    if (c.held < 0.42)
      return wait(
        friend ? 'Waiting for ' + (companion?.who.name || 'the keeper') : 'Setting the brake',
        friend ? partner : span.finish,
      )
    s.latched = true
    c.lock = true
    c.phase = 'align'
    w.tell('bolt', m.id)
  }
  if (c.phase === 'align') {
    b.phase = 'Approaching the span'
    if (stopped(m, p)) {
      retry(w, m, c, 'stuck')
      return idle(a)
    }
    if (range(p, span.start) > 0.31 || !a.onFloor) return face(a, span.start, 0, 0.88)
    if (Math.abs(a.rb.linvel().z) > 0.22 || Math.abs(a.rb.linvel().x) > 0.22) return wait('Lining up')
    mount(w, m, c)
  }
  const elapsed = winchTime(s, w.t)
  if (elapsed >= span.ready && !c.aligned) {
    c.aligned = true
    w.tell('lit', m.id)
    if (c.depart == null) {
      // The stars have just come on. This is a *second* forward pass.
      const signal = crossing(m.personality)
      c.depart = span.ready + signal.delay
      c.pace = signal.pace
    }
  }
  if (!c.lock && c.broken < span.tiles && elapsed >= dropAt(c.broken)) {
    w.tell('crumble', m.id, c.broken++)
  }
  if (c.phase === 'count') {
    if (c.depart == null || elapsed < c.depart)
      return wait(!c.aligned ? 'Watching the gears' : c.lock ? 'Brake locked' : 'Is it safe?')
    c.phase = 'run'
    c.since = w.t
    c.early = !c.aligned
  }
  c.reached = Math.max(c.reached, clamp((span.lip - p.z) / span.tiles, 0, 1))
  if (p.y < span.level + Math.min(0.26, a.a.stance * 0.26) - 0.12 || c.phase === 'fall') {
    if (c.phase !== 'fall') {
      c.phase = 'fall'
      c.since = w.t
      if (!c.aligned) s.stoppedAt = w.t
      w.tell('slip', m.id)
    }
    b.phase = c.early ? 'Too soon!' : 'The bridge gave way!'
    if (p.y < span.water + 0.15 && !s.splash) {
      s.splash = { at: w.t, x: p.x, z: p.z, unit: a.a.u }
      w.tell('splash', m.id, voice(m.who.seed, a.a.mass).key)
    }
    // The crossing has already failed. The Heart can float but never
    // swim to the finish. Leave the dry retry and its reason unchanged.
    if (s.splash) {
      const seconds = w.t - s.splash.at
      if (seconds < span.paddleTime) {
        if (seconds > 0.15) b.phase = 'Paddling!'
        return { ...idle(a), paddle: seconds, surface: span.water }
      }
    } else if (w.t - c.since <= 1.76) return { ...idle(a), down: true }
    retry(w, m, c, c.early ? 'early' : c.lock ? 'stuck' : c.pace < 0.93 || c.delay > 0.43 ? 'late' : 'slow')
    return idle(a)
  }
  b.phase = c.lock
    ? c.path === 'duet'
      ? s.helper != null
        ? 'Crossing together'
        : 'The keeper is holding on'
      : 'Crossing on the brake'
    : c.early
      ? 'Rushing ahead'
      : 'Racing the collapse'
  if (range(p, span.finish) < 1.05 && p.y >= span.level && a.onFloor) {
    s.finished = w.t
    m.reward = w.t
    w.complete(m)
    return idle(a)
  }
  if (stopped(m, p)) {
    retry(w, m, c, 'stuck')
    return idle(a)
  }
  // Tuck the wings for the run. A missing board really drops the body.
  return { ...face(a, span.finish, 0, c.lock ? 0.87 : c.pace), down: true }
}
