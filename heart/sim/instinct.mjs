import { mind, dist, look, face, idle, think, notify, stopped, decideAt } from './intentions.mjs'
import { groundRoute } from './ground-route.mjs'
export { mind, face, idle, aimMouth } from './intentions.mjs'
// The host decides on intentions, never wheel or rudder input from the trainer.
// Steering produces the same acceleration, foot placement, gravity and contacts
// as the open physics lab. No interpolation along a recorded solution.
import { hall } from './lock-layout.mjs'
import { clamp, wingAxis, xyz } from './parts.mjs'
import { dt } from './course.mjs'
import { still } from './player.mjs'
import { at } from './math.mjs'

import { sightIssue, sidelong } from './fit.mjs'
import { supportTip } from './support.mjs'
import { plan, windLine, rings } from './paths.mjs'
import { cross, reachedMeadow } from './span.mjs'
import { habit, perceive } from './habits.mjs'
import { outlook, recent } from './personality.mjs'
import { fetchIt, follow, dodge, fly } from './brain.mjs'

import { noseRoom } from './elbow-room.mjs'
import { landmarks as L, landingPads, socketPad, coilExposed, scoutSight, coreTip, tag } from './trials.mjs'

function wander(w, m, blind) {
  const a = m.pet,
    b = m.brain,
    p = a.rb.translation()
  b.wait -= dt
  const r = m.who.seed % 193
  // Hear the player, explore a local patch, turn away after a bump. A blind
  // companion will follow the sound of a whistle but cannot target a pickup.
  if (!b.point || b.wait <= 0 || dist(p, b.point) < 0.34 || b.blocked > 0.64) {
    const spin = r + ++b.tries * 2.401
    const center = m.center
    const radius = Math.min(4, Math.max(1.1, a.a.maxWalk * 1.5) * (b.decision?.mood?.range ?? 1))
    const x = center.x + Math.sin(spin) * radius,
      z = center.z + Math.cos(spin) * radius
    const wide = a.a.wings.length > 0
    b.point = xyz(clamp(x, -12, 12), 0, clamp(z, center.z - 3, center.z + (wide ? 0.15 : 0.54)))
    b.wait = 2.1 + Math.sin(r + b.tries) * 0.65
    b.blocked = 0
  }
  if (blind) think(m, 'Listening for you')
  else think(m, 'Exploring')
  // Listen to the trainer, then scan the lane from the heading at release.
  if (b.age < 0.9) {
    b.facing ??= a.heading
    if (!blind && w.key && b.age > 0.29) return { ...still(), yaw: b.facing }
    return idle(a, m.walker.body.translation())
  }
  const urge = !blind && habit(w, m)
  if (urge) {
    const { mood } = urge
    if (mood?.linger && b.age < urge.begin + mood.linger) {
      think(m, 'Checking in')
      return idle(a, m.walker.body.translation())
    }
    think(m, urge.label)
    if (urge.attempt) {
      task(w, m)
      // Keep the choice that started this errand teachable for a few seconds.
      m.brain.spontaneous = {
        choice: urge.choice,
        mask: urge.mask,
        scene: mood?.scene,
        attention: mood?.attention,
      }
      return idle(a, urge.aim)
    }
    if (urge.choice === fly) {
      if (!a.a.wings.length) think(m, 'I need wings to fly')
      return { ...idle(a), up: !!a.a.wings.length && b.age < urge.until - 1.12 && p.y < m.center.y + 3.25 }
    }
    if (urge.choice === follow) {
      const mate = w.members.get(urge.pal)?.pet
      const space = mate
        ? Math.max(1.12 * mood.personalSpace, (a.a.width + mate.a.width) * 0.52 + 0.13)
        : 1.26 * (mood?.distance ?? 1)
      return face(a, mate?.rb.translation() ?? m.walker.body.translation(), space, 0.72 * (mood?.tempo ?? 1))
    }
    if (urge.choice === dodge) return face(a, urge.aim, 0.09, Math.min(1, 0.83 * (mood?.tempo ?? 1)))
    if (urge.choice === fetchIt && !urge.aim) return face(a, b.point, 0.08, 0.5 * (mood?.tempo ?? 1))
    if (urge.choice === fetchIt && urge.aim && mood?.attention === 'prize' && dist(p, urge.aim) > 2.15 && !w.titan)
      return face(a, urge.aim, 2.15, 0.61 * mood.tempo)
    return idle(a, urge.aim)
  }
  // A flyer patrols the island between decisions. It still notices its
  // trainer, other pets and ledges, and responds with the same learned habits.
  if (w.titan && a.a.lift > 1.15 && !blind) {
    think(m, 'Circling')
    const t = w.t * 0.21 + m.id
    const v = xyz(Math.sin(t) * 10, 6, Math.cos(t) * 10)
    return flyTo(a, v, 5.2 + Math.cos(t) * 0.82)
  }
  if (b.wait < 0.73) return idle(a, blind ? null : m.walker.body.translation())
  stopped(m, p)
  return face(a, b.point, 0.08, 0.5)
}
export function flyTo(an, goal, position) {
  const p = an.rb.translation()
  const cmd = face(an, goal, 0, 1)
  cmd.altitude = position
  const dy = position - p.y
  if (dy > 0.13) cmd.up = true
  if (dy < -0.55) cmd.down = true
  if (dy > 1.15) {
    cmd.z *= 0.64
    cmd.x *= 0.64
  }
  return cmd
}
/** Why this body cannot climb to the high socket. Short wings never can, however light it is. */
function socketTip({ wings, trim }) {
  if (!wings.length) return 'The high socket needs lift. Add a long wing on each side.'
  if (trim?.advice) return trim.advice
  const long = side => wings.some(b => tag(b) === 'wing' && wingAxis(b).x === side)
  return long(-1) && long(1)
    ? 'The high socket needs lift. Try longer wings or a lighter body.'
    : 'Short wings can’t climb to the socket. Fit a long wing on each side.'
}
/** Come down onto a spot with the heading of the approach. Turning to look at
 * something right below never ends, and the bank of that turn holds the feet up. */
function setDown({ pet, brain }, spot, pace) {
  brain.bearing ??= pet.heading
  return { ...face(pet, spot, 0, pace, brain.bearing), down: true }
}
function soar(w, m) {
  const { pet: a, brain: b } = m,
    p = a.rb.translation()
  const elapsed = b.age
  const glide = w.stage === 2,
    coil = w.stage === 4
  const dest = glide ? L.grass : coil ? L.socket : L.latch
  if (glide && b.cross) return cross(w, m, face, idle, stopped)
  if (!a.a.wings.length && p.z < -63.9 && !coil) return notify(w, m, 'No wings to carry it across the gap.')
  // Decide on solid ground with runway left to accelerate. The raised
  // socket presents the same gap, this time above the companion.
  if ((coil || p.z < -61.1) && a.a.wings.length && a.a.lift) decideAt(w, m, 'gap')
  const rising = coil || !glide
  if (rising && (coil || p.z < -60 || b.prompt || b.consider || b.received) && !b.path) {
    if (a.a.lift && (!coil || a.a.coil) && w.offer(m)) {
      think(m, 'Feeling the wind')
      return idle(a, dest)
    }
    b.path = plan(m.personality, coil ? 'socket' : 'sky').path
  }
  if (b.launch == null) b.launch = false
  if (!coil && !b.launch) {
    think(m, 'Lining up the leap')
    if (p.z > -65.25) {
      if (stopped(m, p)) return notify(w, m, 'The runway is blocked. Make room and call me back.')
      const wp = m.walker.body.translation()
      if (m.mounted === null && wp.z <= p.z && wp.z > p.z - 3.5 && Math.abs(p.x - wp.x) < 0.94 + a.a.width * 0.5) {
        const side = wp.x < 0 ? 1 : -1
        return face(a, xyz(wp.x + side * (a.a.width + 0.96), 0, wp.z - 1.05))
      }
      // The fourth jack starts behind the other builders. Keep its run
      // between them until it clears the front row.
      return face(a, xyz(m.id === 3 && p.z > -62.9 ? -3.3 : 0, 0, -69))
    }
    if (!a.a.wings.length || !a.a.lift)
      return notify(w, m, a.a.trim?.advice || 'A wing on each side would steady the leap.')
    b.launch = true
    // Land on separate parts of the same gold disc. A companion can wait
    // here indefinitely for advice, so never aim at its back. The real
    // touchdown is still judged against the painted circle below.
    if (glide && m.id > 0) {
      const side = m.id === 1 ? -2.15 : m.id === 2 ? 2.15 : 0
      b.pad = xyz(dest.x + side, dest.y, dest.z + (side ? 0 : 2.16))
    }
    b.hold = 0
  }
  if (coil && !a.a.coil && dist(p, L.socket) < 5.8) return notify(w, m, 'Fit a coil to connect the high socket.')
  if (coil && (!a.a.wings.length || a.a.lift < 0.9) && elapsed > 3) return notify(w, m, socketTip(a.a))
  const level = glide ? 1.56 : coil ? socketPad.floor : 9.6
  const near = dist(p, dest)
  if (rising && (!a.onFloor || elapsed < 0.43) && p.y > level + a.a.stance + 0.3) b.hadHeight = true
  if (!a.onFloor) b.airborne = true
  const touchdown = (glide ? landingPads.glide : landingPads.latch) * landingPads.gold
  if (b.airborne && a.onFloor && near >= touchdown && p.z < -67 && !coil) {
    return notify(
      w,
      m,
      a.a.trim?.advice || 'Landed short. Try more wing area or look for rising air.',
      b.path === 'direct' && a.a.lift >= 0.82,
    )
  }
  if (b.path === 'thermal' || b.path === 'spiral') {
    // A wide flight trades distance for lift. The wind lives in the
    // world and only acts where the wing surfaces meet moving air.
    const vents = coil ? rings : windLine
    b.vent ??= 0
    let point = vents[b.vent]
    if (point && (coil ? dist(p, point) < 1.35 && p.y > point.y - 1.26 : p.z <= point.z + 0.66)) {
      b.vent++
      point = vents[b.vent]
      b.blocked = 0
    }
    if (point) {
      if (stopped(m, p) || elapsed > 19) return notify(w, m, 'The current helps, but the wings can’t lift this load.')
      think(m, coil ? 'Following the rising rings' : 'Riding the warm air')
      const cmd = flyTo(a, point, point.y + a.a.stance * 0.79)
      cmd.runway = !coil && p.z > -66
      return cmd
    }
  }
  if (coil) {
    const coilCell = a.a.coil
    const contact = coilCell && at(p, a.rb.rotation(), coilCell.x * a.a.u, coilCell.y * a.a.u, coilCell.z * a.a.u)
    const goal = dest
    const aim = coilCell
      ? xyz(goal.x - coilCell.x * a.a.u, goal.y - coilCell.y * a.a.u, goal.z - coilCell.z * a.a.u)
      : goal
    const high = Math.max(aim.y, socketPad.floor + a.a.stance + 0.085)
    const cmd = flyTo(a, aim, high + (near > 4 ? 0.55 : 0))
    if (near < 5) Object.assign(cmd, face(a, aim, 0, 0.48, 0))
    if (high > p.y + 0.19) {
      cmd.up = true
      cmd.down = false
    }
    if (high < p.y - 0.43) {
      cmd.down = true
      cmd.up = false
    }
    // A high-mounted coil can overshoot the socket even at the target
    // flight height. Settle on the pedestal instead of hovering out of reach.
    // A soft landing on the pedestal counts even if the flyer never
    // overshoots it. A contact from below still can't power the socket.
    const seated = a.onFloor && p.y >= socketPad.floor + a.a.stance - 0.16 && near < 1.52
    const aligned = contact && (b.hadHeight || seated) && dist(contact, goal) < 1.23
    if (aligned && contact.y > goal.y + 0.2) {
      cmd.up = false
      cmd.down = true
    }
    b.outOfReach = aligned && a.onFloor && contact.y - goal.y >= socketPad.reach ? (b.outOfReach || 0) + dt : 0
    if (b.outOfReach > 0.65) return notify(w, m, 'The coil sits too high even when landed. Move it down a brick.')
    if (aligned && Math.abs(contact.y - goal.y) < socketPad.reach) {
      if (!coilExposed(a.design)) return notify(w, m, 'The coil is buried. Move it to the outside so it can connect.')
      b.hold += dt
      think(m, 'Connecting the coil')
      if (b.hold > 0.86) w.complete(m)
    } else {
      b.hold = 0
      think(m, 'Seeking the high socket')
    }
    if (elapsed > 18 || (!aligned && stopped(m, p)))
      return notify(
        w,
        m,
        'The coil missed. Try mounting it lower or adding lift.',
        b.path === 'ascend' && a.a.lift >= 0.9 && coilExposed(a.design),
      )
    return cmd
  }
  if (stopped(m, p) && b.airborne && near < touchdown)
    return notify(w, m, 'I made it over, but my feet never touched down. Fit longer legs or raise my lowest parts.')
  if (stopped(m, p))
    return notify(
      w,
      m,
      a.a.trim?.advice || 'Can’t reach the far ledge. Try more wing area or less weight.',
      b.path === 'direct' && a.a.lift >= 0.82,
    )
  const arrived = near < touchdown && a.onFloor && b.airborne && p.y >= level - 0.12
  if (arrived) {
    if (near < 1.62 || (b.pad && dist(p, b.pad) < 1.18)) {
      if (glide) reachedMeadow(w, m)
      else w.complete(m)
      return idle(a)
    }
    think(m, glide ? 'Heading into the meadow' : 'Approaching the latch')
    return face(a, b.pad || dest)
  }
  if (glide) {
    think(m, 'Gliding')
    const pad = b.pad || dest
    if (dist(p, pad) < 2.08) return setDown(m, pad, 1)
    const cmd = face(a, pad)
    cmd.up = p.z > -66
    cmd.runway = cmd.up
    return cmd
  }
  think(m, near < 4 ? 'Landing' : 'Climbing over the gorge')
  const cmd = flyTo(a, dest, level + a.a.stance + 2.4)
  cmd.runway = p.z > -66
  return near < 2.4 ? { ...setDown(m, dest, 0.5), altitude: cmd.altitude } : cmd
}
export function task(w, m) {
  mind(m, 'task')
  if (m.personality && m.brain.canSee) {
    const mask = perceive(w, m).mask | (m.startledUntil > w.t ? recent : 0)
    m.brain.approach = outlook(m.personality, mask)
  }
  m.brain.offset = 0
  const xs = m.pet.design.cells.map(p => p.x)
  m.brain.offset = (Math.max(...xs) + Math.min(...xs)) * 0.5 * m.pet.a.u
  m.pet.pickHeading = null
}
export function decide(w, m) {
  const { pet: a, brain: b } = m,
    p = a.rb.translation(),
    owner = m.walker.body.translation()
  if (!b.prompt && !b.consider && !(b.received?.until > w.t)) b.age += dt
  if (a.sleep) return still()
  if (b.mode === 'answer') {
    const count = w.members.size,
      index = [...w.members.keys()].sort().indexOf(m.id)
    const x = (index - (count - 1) * 0.5) * 2.22
    const goal = xyz(x, 9.6, -162.2 - hall.extension)
    const landing = xyz(x * 0.63, 9.6, -157.49 - hall.extension)
    if (p.y > 11.25 && !a.onFloor) return { ...face(a, landing, 0.24, 0.81), down: true }
    if (w.opened[3] < 0.56 || p.z > -156.3 - hall.extension) {
      if (dist(p, landing) < 0.38) return idle(a, L.heart)
      const lane = p.z > -152.4 - hall.extension ? xyz(x * 0.48, 9.6, -153.9 - hall.extension) : landing
      return face(a, lane, 0.19, 0.92)
    }
    if (dist(p, goal) < 0.56) {
      b.hold += dt
      return idle(a, L.heart)
    }
    think(m, 'Listening')
    return face(a, goal, 0.27, 0.65)
  }
  if (a.a.legs.length && a.support?.unstable) {
    // Release a slipping load while it is still beside the body. Waiting
    // for a full 90-degree topple puts the core under the recovering foot.
    const q = a.rb.rotation()
    const slipped = b.loadMoment != null && a.topple > 0.18 && 1 - 2 * (q.x * q.x + q.z * q.z) < 0.68
    if (slipped || a.topple > 0.74) {
      if (!b.reason) return notify(w, m, b.loadMoment != null ? coreTip(a.support) : supportTip(a.support))
      return idle(a)
    }
    think(m, b.loadMoment != null ? 'Losing balance' : 'Trying to balance')
    return idle(a)
  }
  if (b.mode === 'task') {
    if (!a.a.legs.length) return notify(w, m, 'A leg joint gives it a way to move.')
    if (!b.canSee) {
      if (b.age > 3.1)
        return notify(
          w,
          m,
          a.a.eye
            ? w.stage === 0
              ? scoutSight(a.design, a.a)
              : sightIssue(a.a)
            : 'It can hear you. An exposed eye would let it see the target.',
        )
      think(m, 'Searching by sound')
      return wander(w, m, true)
    }
    if (a.a.eye?.r === 2) {
      // Let the trainer watch the animal look back at the signal, then
      // lose it as soon as it lines up to travel nose-first.
      if (b.age > 1.48) return notify(w, m, sightIssue(a.a))
      const target = w.key && !w.key.delivered ? w.key.body.translation() : (L[w.target] ?? owner)
      think(m, b.age < 0.86 ? 'Looking back' : 'Lost sight of the path')
      return { ...still(), yaw: look(p, target) + (b.age < 0.86 ? Math.PI : 0) }
    }
    if (b.approach?.linger && b.age < b.approach.linger) {
      think(m, 'Checking in')
      return idle(a, owner)
    }
    if (b.age < (b.approach?.linger ?? 0) + (sidelong(a.a) ? 0.82 : 0.49)) {
      think(m, 'Looking')
      return idle(a, w.key && !w.key.delivered ? w.key.body.translation() : L[w.target])
    }
    if (w.stage < 2 || (w.stage === 4 && !w.charged)) return groundRoute(w, m, owner)
    return soar(w, m)
  }
  if (b.mode === 'stay' || b.mode === 'wait') return idle(a, b.reason ? owner : null)
  if (!a.a.legs.length) return idle(a, owner)
  if (b.mode === 'follow') {
    think(m, 'Following')
    const flying = a.a.lift > 1.05 && !a.onFloor
    const gap = Math.max(1.1 * (b.approach?.distance ?? 1), noseRoom(a.design))
    const s = face(a, owner, gap + (flying ? 0.9 : 0), Math.min(1, b.approach?.tempo ?? 1))
    // Come down in front of the friend, not onto them.
    if (flying && (p.y > owner.y + 1 || dist(p, owner) < gap + 1.5)) s.down = true
    return s
  }
  if (b.mode === 'point') {
    if (!b.canSee) return wander(w, m, true)
    if (a.a.eye?.r === 2) return notify(w, m, sightIssue(a.a))
    if (dist(p, b.point) < 0.34) {
      mind(m, 'stay')
      return idle(a)
    }
    if (stopped(m, p)) return notify(w, m, 'Something blocks that path. Point me somewhere else.')
    think(m, 'Investigating')
    return face(a, b.point, 0.08)
  }
  return wander(w, m, !b.canSee)
}
