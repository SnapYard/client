// Two Heart locks. The room is an observation, never an extra lesson.
// Each pair reads ONE reaction. Both sides see the same Pip, even on a retry.
import { feel } from './personality.mjs'
import { clamp, ease, xyz } from './parts.mjs'
import { dt, G } from './course.mjs'
import { gateDown } from './friend-gate.mjs'
import { face, idle, mind } from './instinct.mjs'
import { moveBody, sleep } from './creature.mjs'

import { hall, forkZ, archZ, laneX, forkMask, forkBalance } from './lock-layout.mjs'

// Before a chime, a bold, focused companion steps up sooner than one who
// wants to look around or check on the builder. No millisecond timing test
// for the player or a penalty for a short-legged or very heavy body.
export function response(net, index) {
  const impulse = forkBalance(index, feel(net, forkMask(index)).values)
  if (!index) {
    const step = hall.strike - Math.tanh(impulse * 4) * 0.48 + (impulse > 0 ? -0.36 : 0.36)
    return { step, calls: false }
  }
  return { step: 1.55, calls: impulse > 0 }
}

// Left and right are complementary, including at the decision boundary.
// The sun and moon listen for a footstep. The owl and keeper listen for a voice.
export function fits(index, side, reaction) {
  if (side !== 1 && side !== 2) return false
  return index === 0 ? reaction.step < hall.strike === (side === 1) : reaction.calls === (side === 2)
}

const rest = i => xyz(0, hall.floor, forkZ(i))
const pin = q => 5 + q.index * 2 + (q.side - 1)
const marker = (q, depth) => xyz(laneX(q.side), hall.floor, archZ(q.index) + depth)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function phase(w, q, name) {
  q.phase = name
  q.at = w.t
  q.stalled = 0
  q.pull = false
  q.best = Infinity
}

export function openHall(w, id, checkpoint = 0) {
  const index = checkpoint === 2 ? 1 : 0
  const q = (w.locks = {
    id,
    index,
    side: 0,
    miss: 0,
    turn: (w.turnSerial = (w.turnSerial || 0) + 1),
    since: checkpoint ? w.t - 3 : w.t,
  })
  phase(w, q, checkpoint ? 'ready' : 'arrive')
  if (checkpoint) {
    w.opened[4] = 1
    if (index && !w.opened[5] && !w.opened[6]) {
      const past = response(w.members.get(id).personality, 0)
      w.opened[fits(0, 1, past) ? 5 : 6] = 1
    }
    w.course.sync(w.opened, true, gateDown(w.friendAsked, w.t))
  }
  w.deliveredBy = id
  for (const member of w.members.values()) joinHall(w, member, checkpoint)
  w.revision++
  if (!checkpoint) w.tell('lock', id, 'coil')
}

export function joinHall(w, member, checkpoint = true) {
  const q = w.locks
  if (member.pet.sleep) sleep(member.pet, false)
  mind(member, 'stay')
  member.idea = null
  member.landed = false
  if (member.id === q.id) {
    q.reaction = response(member.personality, q.index)
    if (checkpoint) moveBody(member.pet, rest(q.index))
  } else if (member.pet.rb.translation().z < hall.start + 9) {
    // Give the coil carrier a clear runway even when two players rang
    // the socket on the same tick. Watchers regroup at their own jacks.
    moveBody(member.pet, w.home(member.id).body)
  }
}

export function leaveHall(w, id) {
  const q = w.locks
  if (q?.id !== id) return
  // If the guest who carried the coil drops out, keep the group's last
  // lit lock. The next choice belongs to the host and uses the host's pet.
  const next = w.members.get(0) || w.members.values().next().value
  if (next) {
    w.opened.fill(0, 5 + q.index * 2)
    openHall(w, next.id, q.index + 1)
  }
}

export function choose(w, id, op) {
  const q = w.locks
  if (!q || op.epoch !== w.epoch || op.turn !== q.turn || q.phase !== 'ready') return 'Wait for the next fork.'
  if (id !== q.id) return 'The builder who connected the coil chooses the path.'
  if (op.side !== 1 && op.side !== 2) return 'Pick path 1 or 2.'
  q.side = op.side
  q.miss = 0
  phase(w, q, 'out')
  w.tell('lock', id, 'choose')
  return ''
}

export function hallFrame(w) {
  const q = w.locks
  if (!q) return
  const { id, index, phase, at, side, turn, miss } = q
  // Keep one answer for both doors and all retries. The presentation only
  // needs it once the creature reaches a plate and actually reacts.
  const frame = { id, index, phase, at, side, turn, miss, since: q.since }
  return phase === 'read' || phase === 'pass' ? { ...frame, ...q.reaction } : frame
}

// The coil powers the threshold plates. The timer starts at the plate,
// not on click. Wait for clearance before heading through a raised gate.
export function syncHall(w) {
  const q = w.locks
  w.opened[4] = clamp((w.t - q.since - 0.16) / 2.1, 0, 1)
  if (q.phase === 'pass') w.opened[pin(q)] = ease(0, 0.78, w.t - q.at)
}

function signal(w, m, q, age) {
  const { step, calls } = q.reaction
  const tap = q.index ? hall.hear : step
  const post = (t, type) => {
    if (age >= t && age - dt < t) w.tell('lock', m.id, type)
  }
  if (!q.index) {
    post(step, 'step')
    post(hall.strike, 'chime')
    // Whether early or late, Pip leans into the same contact pad.
    m.pet.bite = Math.max(m.pet.bite, ease(tap - 0.15, tap, age) * (1 - ease(tap, tap + 0.14, age)) * 0.12)
  } else {
    post(0.1, 'listen')
    if (calls) {
      post(tap, 'reply')
      if (q.side === 1) post(tap + 0.09, 'startled')
    }
  }
  const decisionAt = q.index ? 1.64 : Math.max(hall.strike, step) + 0.18
  if (age >= decisionAt) {
    const pass = fits(q.index, q.side, q.reaction)
    if (!pass) q.miss = q.side
    phase(w, q, pass ? 'pass' : 'recoil')
    w.tell('lock', q.id, pass ? 'open' : 'miss')
  }
  const dest = marker(q, 2.75)
  if (!q.index && age >= step) return face(m.pet, dest, 0.06, 0.56, 0)
  return { ...idle(m.pet, dest), yaw: 0, crouch: age < tap ? 0.22 * ease(0, tap, age) : 0 }
}

function ready(w, q) {
  q.side = 0
  q.turn = ++w.turnSerial
  phase(w, q, 'ready')
  w.revision++
}

export function inHall(w, m) {
  const q = w.locks
  const a = m.pet
  if (m.id !== q.id) return idle(a, rest(q.index))
  // An unfinished body can inherit the coil from a departing friend.
  // Let the rail hold it upright, only inside this personality test.
  if (a.support?.unstable) a.topple = 0
  const p = a.rb.translation()
  const age = w.t - q.at
  const home = rest(q.index)
  const focus = xyz(0, hall.floor, home.z - 9)
  if (q.phase === 'ready') {
    const notice = Math.sin(age * 1.68)
    return {
      ...idle(a, focus),
      yaw: notice * 0.36,
      // A little weight shift on both glances, independent of the answer.
      crouch: notice * notice * 0.065,
    }
  }
  if (q.phase === 'read') return signal(w, m, q, age)
  if (q.phase === 'recoil') {
    if (age > 1.04) phase(w, q, 'back')
    return { ...face(a, marker(q, 4.36), 0.16, 0.47, 0), crouch: 0.32 * (1 - ease(0, 0.48, age)) }
  }
  if (q.phase === 'arrive' && w.opened[4] < 0.68)
    return { ...face(a, xyz(0, hall.floor, -156), 0.32, 0.82), down: true }
  if (q.phase === 'pass' && age < 0.61) return { ...idle(a, marker(q, -1)), yaw: 0 }

  const out = q.phase === 'out',
    pass = q.phase === 'pass'
  const target = out ? marker(q, 4.17) : pass ? marker(q, -4.03) : q.phase === 'home' ? rest(q.index + 1) : home
  const gap = distance(p, target)
  if (gap < 0.38 && p.y < hall.floor + a.a.stance + 0.47) {
    if (out) phase(w, q, 'read')
    else if (pass) phase(w, q, 'home')
    else if (q.phase === 'home') {
      if (q.index === 1) {
        w.awaken(m)
        return idle(a, focus)
      }
      q.index++
      w.checkpoint = 2
      q.reaction = response(m.personality, q.index)
      ready(w, q)
      w.tell('lock', q.id, 'half')
    } else ready(w, q)
    return { ...idle(a, focus), yaw: 0 }
  }

  // The glowing rails lend traction to tiny or lopsided flyers, including
  // a friend's incomplete body after a handoff. A slow body can never turn
  // the personality question into a third build test.
  if (gap + 0.08 < q.best) {
    q.best = gap
    q.stalled = 0
  } else q.stalled += dt
  if (q.stalled > 0.86 || age > 5.4 || a.a.maxWalk < 2.14 || a.support?.unstable) q.pull = true
  if (q.pull) {
    // A coil hauls the body along the lit floor at walking speed. It still
    // has to clear each physical arch and can never jump through a shutter.
    const rb = a.rb,
      v = rb.linvel()
    const pace = Math.min(3.8, gap * 4.8) / Math.max(0.01, gap)
    const force = rb.mass() * dt
    const float = !a.a.maxWalk || a.support?.unstable
    const level = hall.floor + a.a.stance + (float ? 0.13 : 0)
    const lift = float || p.y > level + 0.35 ? G + clamp((level - p.y) * 126 - v.y * 16, -29, 35) : 0
    const push = (speed, offset) => force * clamp((pace * offset - speed) * 13, -26, 26)
    rb.applyImpulse(xyz(push(v.x, target.x - p.x), lift * force, push(v.z, target.z - p.z)), true)
  }
  const speed = Math.min(1, 4.7 / Math.max(1, a.a.maxWalk))
  // A long counterweight can hit the opposite jamb as the animal pivots.
  // Side-step in a tight lane, then turn toward the next room in open space.
  const long = Math.max(a.a.length, a.a.width) > 3.4
  const cmd = face(a, target, 0.045, speed, pass || long ? 0 : null)
  if (q.phase === 'arrive' || q.pull) cmd.down = true
  return cmd
}

export function express(q, pet, t) {
  const age = t - q.at
  if (q.phase === 'ready') {
    pet.alert = 0.26 + 0.15 * Math.sin(age * 3.36)
  }
  if (q.phase === 'read') {
    const beat = q.index ? hall.hear : q.reaction.step
    const jump = ease(beat - 0.09, beat + 0.02, age) * (1 - ease(beat + 0.18, beat + 0.44, age))
    pet.alert = q.index && !q.reaction.calls ? -jump * 0.48 : jump
    if (q.index && q.reaction.calls) pet.jaw = Math.max(pet.jaw, jump * 0.88)
  }
  if (q.phase === 'recoil') pet.alert = 1 - ease(0, 0.94, age)
}
