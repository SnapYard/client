import { xyz, ease } from './parts.mjs'
import { dt, gear, gears, gearYaw } from './course.mjs'
import { still } from './player.mjs'

import { socket } from './creature.mjs'
import { jawIssue, sidelong, sees } from './fit.mjs'

import { plan, brakePad, lockDepth, lureStrength, lure, gleam } from './paths.mjs'

import { atGate } from './friend-route.mjs'
import { helperPose, orAsk } from './friend-gate.mjs'
import { settle } from './field-school.mjs'
import { landmarks as L, climbHint, haulProfile, highBeak } from './trials.mjs'
import { dist, face, idle, think, notify, stopped, drain, aimMouth, decideAt } from './intentions.mjs'
// At the entrance an attached scout can be reassured by a real builder
// walking over, or by teaching the same Heart to explore independently.
function entrance(w, m, p, owner) {
  const { brain: b, pet: a } = m
  if (!b.parted) {
    if (plan(m.personality, 'arch').path === 'together' && dist(owner, xyz(0, 0, 5.45)) > 2.18) {
      b.waiting = 'arch'
      think(m, 'Waiting for you at the arch')
      b.blocked = 0
      if (dist(p, xyz(0, 0, 5.76)) > 0.47) return face(a, xyz(0, 0, 5.76), 0, 0.86)
      return idle(a, owner)
    }
    b.waiting = null
    const entry = xyz(0, 0, 5.86)
    if (!b.prompt && w.needsExample(m) && dist(p, entry) > 0.52) {
      think(m, 'Looking at the gears')
      if (stopped(m, p)) return notify(w, m, 'Make a little room at the drain.')
      return face(a, entry, 0, 0.9)
    }
    if (w.offer(m)) {
      think(m, 'Watching the gears')
      // Look back for guidance, then face the opening before the first step.
      return idle(a, b.prompt ? xyz(0, 0, 8) : xyz(0, 0, 0))
    }
    b.parted = true
    b.path = plan(m.personality, 'drain').path
  }
  if (w.brake != null && lockDepth(w.brake, w.t) < 1) {
    think(m, 'Lowering the gears')
    b.blocked = 0
    return idle(a, xyz(0, 0, 0))
  }
  if (w.brake == null && b.path === 'release') {
    think(m, 'Curious about the blue switch')
    if (stopped(m, p)) return notify(w, m, 'The switch is blocked. Try moving closer to the center.')
    if (dist(p, brakePad) > 0.32 || !a.onFloor) return face(a, brakePad)
    b.press = (b.press || 0) + dt
    if (b.press > 0.32) {
      w.brake = w.t
      w.tell('bolt', m.id)
    }
    return idle(a)
  }
  return null
}
// At the vault both openings are visible. Follow sustained attention
// through a whole pulse, rather than choosing from a single bright frame.
// A hesitant pet looks from the keeper to the spark. No scripted answer
// or skill purchase can open either route.
const fork = xyz(-3.17, 9.6, -140.35)
function atFork(w, m, p) {
  const { brain: b, pet: a } = m
  if (!b.fork) {
    if (dist(p, fork) > 0.35) {
      think(m, 'Two ways in')
      if (stopped(m, p)) return notify(w, m, 'I can’t get to the entrances. Give me some space.')
      return face(a, fork)
    }
    b.fork = { age: 0, flips: 0, steady: 0 }
    w.tell('keeper', m.id)
  }
  const f = b.fork
  b.blocked = 0
  if (f.rev !== m.personality.rev && !b.waiting) {
    f.rev = m.personality.rev
    f.bias = plan(m.personality, 'passage').preference
  }
  f.age += dt
  const side = f.bias + lureStrength * lure(w.t) > 0 ? 'vent' : 'duct'
  if (f.side !== side) {
    if (f.side) f.flips++
    f.steady = 0
    f.side = side
  }
  f.steady += dt
  const aim = side === 'vent' ? helperPose(w.friendAsked, w.t) : gleam
  if (f.age > 0.55 && w.offer(m)) {
    think(m, 'Two ways in')
    return idle(a, aim)
  }
  if (b.waiting) {
    think(m, 'Torn between the two')
    return idle(a, aim)
  }
  if (f.steady >= 2.1) {
    b.fork = null
    b.path = side
    return null
  }
  if (f.flips >= 2 && f.age >= 2.28) {
    b.waiting = 'passage'
    b.question = ++m.turn
    w.tell('puzzled', m.id)
  }
  think(m, side === 'vent' ? 'The keeper is waving!' : 'Following the spark')
  return idle(a, aim)
}
export function groundRoute(w, m, owner) {
  const { pet: a, brain: b } = m,
    p = a.rb.translation(),
    stage = w.stage
  const key = w.key
  if (!key || key.delivered || (key.holder !== null && key.holder !== m.id)) {
    think(m, 'Watching the fetch')
    return idle(a, key?.body.translation())
  }
  const returning = key.holder === m.id
  // Let the trainer see (and praise) the successful grip before the next
  // gear becomes the focus. The key remains attached to the actual jaw.
  if (returning && stage === 0 && b.age - b.grabAt < 0.92) {
    think(m, 'Got it!')
    return idle(a)
  }
  const dest = returning ? (stage === 0 ? owner : stage === 1 ? L.press : L.cradle) : key.body.translation()
  // Acquire a clear view on approach before turning to present a side jaw.
  // Remember the prize even when the snout hides it during the last step.
  if (!returning && !b.spotted && dist(p, dest) < Math.max(4.25, a.a.length + key.radius + 1.5) && sees(a, dest, key))
    b.spotted = true
  if (stage === 0 && !returning && p.z > 4.5) {
    const choice = entrance(w, m, p, owner)
    if (choice) return choice
  }
  if (stage === 0) {
    if ((!returning && p.z > -3.8) || (returning && p.z < 5.13)) {
      if (stopped(m, p)) return notify(w, m, 'Stuck at the drain. Try a slimmer, lower body.')
      // Read the next wheel on approach. The loose key competes for
      // attention on the way in. In the jaws it no longer fires that input.
      const sign = returning ? 1 : -1
      const wheel = gears.findIndex(g => (g.z - p.z) * sign > 0.05 && dist(p, g) < 2.06)
      if (w.brake == null && wheel >= 0) {
        const site = (returning ? 'back' : 'out') + wheel
        decideAt(w, m, returning ? 'return' : 'gears', site)
        if (b.path === 'patience' && b.heldFor !== site) {
          // Watch a tooth turn clear before committing. The gear continues
          // turning during the pause and its phase is shared by both peers.
          const yaw = gearYaw(wheel, w.t) * gear.n
          if (b.watching !== site) {
            b.watching = site
            b.observedAt = b.age
          }
          if (b.age - b.observedAt < 0.38 || Math.cos(yaw) < 0.6) {
            b.blocked = 0
            think(m, 'Watching for an opening')
            return { ...still(), yaw: (returning ? Math.PI : 0) + sidelong(a.a) }
          }
          b.heldFor = site
        }
      }
      think(
        m,
        Math.abs(p.z) < 3.7
          ? w.brake == null
            ? 'Dodging the gears'
            : 'Through the cleared drain'
          : returning
            ? 'Coming home'
            : 'Finding the drain',
      )
      return drain(m, returning, w.brake != null)
    }
  }
  if (stage === 4 && !returning && !b.path) {
    const deciding = atFork(w, m, p)
    if (deciding) return deciding
  }
  if (stage === 4 && !returning && b.path === 'vent') {
    const waiting = atGate(w, m, fork)
    if (waiting) return waiting
  }
  if (stage === 4 && b.path === 'vent') {
    const corner = xyz(-1.56, 9.6, -150.92)
    const mouth = xyz(-1.56, 9.6, -141.3)
    const waypoints = returning ? [corner, mouth] : [mouth, corner]
    const count = returning ? 'outlet' : 'inlet'
    b[count] ??= 0
    const stop = waypoints[b[count]]
    if (stop && dist(p, stop) <= 0.18) b[count]++
    if (b[count] < 2) {
      if (stopped(m, p))
        return notify(
          w,
          m,
          'Caught in the bend. A shorter body can turn into the side passage.',
          !returning && a.a.stance < 0.83,
        )
      think(m, returning ? 'Bringing the spark around' : 'Exploring the side passage')
      const last = b[count] === 1
      const aim = last ? (returning ? Math.PI : 0) : returning ? -Math.PI / 2 : 0
      return face(a, waypoints[b[count]], 0, 0.88, aim)
    }
  } else if (stage === 4) {
    if (!returning && p.z > -143.4 && Math.abs(p.x + 5) > 0.11) {
      if (stopped(m, p))
        return notify(
          w,
          m,
          'The low passage is on the left. Try a smaller body.' + orAsk(m),
          !returning && a.a.width < 2.36,
        )
      think(m, 'Finding the passage')
      // From the shut gate the walk is longer. Aim a bit farther, so that weak legs don't stop just short of the line.
      return face(a, xyz(b.shut ? -5.1 : -5, 0, -141.4), 0, 0.95, 0)
    }
    if (returning && p.z < -143.4) {
      think(m, 'Returning with the spark')
      if (stopped(m, p)) return notify(w, m, 'The spark needs room to turn. Try a smaller body.' + orAsk(m))
      return face(a, xyz(-5, 0, -142), 0, 1, Math.PI)
    }
  }
  if (!returning) {
    const range = dist(p, dest)
    const near = range < Math.max(0.72, a.a.length + key.radius)
    if (near && !b.spotted) {
      b.search = (b.search || 0) + dt
      if (b.search > 1.45) return notify(w, m, 'I lost sight up close. Move an Eye to the front or above the snout.')
      think(m, 'Looking for the ' + w.target)
      return idle(a, dest)
    }
    think(m, near ? 'Inspecting the ' + w.target : 'Tracking the ' + w.target)
    if (!a.a.jaw && dist(p, dest) < 0.6) return notify(w, m, 'Found it, but there’s no jaw to pick it up.')
    if (a.a.jaw && near) {
      const jam = jawIssue(a.design, key.radius)
      if (jam) return notify(w, m, jam)
      decideAt(w, m, 'prize')
      const tip = socket(p, a.rb.rotation(), a.a)
      if (dist(tip, dest) < key.radius + 0.22 && !key.bite(m)) {
        a.pickHeading = null
        b.blocked = 0
        b.hold = 0
        b.phase = 'Got it!'
        b.grabAt = b.age
        // The way back begins here.
        b.around = null
        if (stage === 1) w.takeLoad(m)
        return idle(a)
      }
    }
    if (stopped(m, p)) {
      if (stage === 0 && highBeak(a.a))
        return notify(w, m, 'My jaw is too high for the key. Open Build and move it closer to my feet.')
      if (stage === 1 && haulProfile(a.a)?.tooHigh)
        return notify(w, m, 'The jaw is too high. Lower it a brick or shorten the rigid supports.')
      return notify(
        w,
        m,
        stage === 4 && p.z > -149
          ? 'The passage is too tight. Try the tiny frame.' + orAsk(m)
          : 'The jaw can’t reach. Place it low on the snout.',
        stage === 4 && p.z > -149 && a.a.width < 2.36,
      )
    }
    return b.spotted ? aimMouth(a, dest) : face(a, dest)
  }
  if (stage === 1) {
    // Give a badly loaded walker time to take the strain, then stumble and
    // turn back. Its weight still applies to the physical body throughout.
    if (Math.abs(b.loadMoment) > 0.81) {
      b.hold += dt
      think(m, b.loadMoment < 0 ? 'Tipping forward' : 'Tipping backward')
      if (b.hold > 0.94)
        return notify(
          w,
          m,
          b.loadMoment < 0
            ? 'Too nose-heavy. Try a weight on a tail.'
            : 'The tail pulls it back. Move the weight closer.',
        )
      return face(a, L.press, 0, 0.28)
    }
  }
  if (stage === 1) {
    if (!b.path && w.offer(m)) {
      think(m, 'Weighing the load')
      return idle(a, L.press)
    }
    b.path ??= plan(m.personality, 'stairs').path
    if (b.path === 'switchback' && !b.sideTop) {
      // The narrower aisles have twice as many risers at half the height.
      // Approach them squarely to clear the high outside lip with the load.
      if (stopped(m, p)) return notify(w, m, 'Stuck in the side aisle. Try a narrower stance or longer legs.')
      b.side ??= p.x < 0 ? -10 : 10
      const x = b.side
      if (!b.onSide) {
        think(m, 'Finding the shallow steps')
        if (Math.abs(p.x - x) > 0.27 || Math.abs(p.z + 22) > 0.54) return face(a, xyz(x, 0, -22), 0, 0.92)
        b.onSide = true
      }
      think(m, 'Taking the shallow steps')
      if (p.z > -41.98) {
        const brace = 0.238 * ease(-22.0, -23.4, p.z) * ease(-41.6, -39.52, p.z)
        return { ...face(a, xyz(x, 4.8, -42.64), 0, 0.94, 0), brace }
      }
      b.sideTop = true
    }
  }
  const tip = key.link(m)
  const r = stage === 0 ? 0.86 : stage === 1 ? 1.15 : 0.69
  const floor = stage === 1 ? 4.8 : stage === 4 ? 9.6 : 0
  const inReach = dist(tip, dest) < r && p.y > floor && p.y < floor + a.a.stance + 0.48 && (stage !== 0 || p.z > 4.65)
  if (stage !== 0 && !inReach) settle(b, false)
  if (inReach) {
    if (stage !== 0) {
      decideAt(w, m, 'pad')
      if (!settle(b, true)) {
        think(m, stage === 1 ? 'Holding the plate' : 'Charging the cradle')
        b.blocked = 0
        return idle(a)
      }
    }
    key.home = { x: tip.x, y: floor, z: tip.z, r: 0.82 }
    if (key.drop(m, true) && key.delivered) {
      w.complete(m)
      return idle(a, owner)
    }
  }
  const jammed = stopped(m, p)
  const climbing = stage === 1 && p.z < -22.8 && p.z > -41
  if (jammed || (climbing && b.blocked > 1.38)) {
    if (climbing) {
      // Measure with the unloaded geometry. The carried collider has already
      // changed the body's mass and balance by the time it reaches the steps.
      const unloaded = { ...a.a, mass: a.baseMass, dz: a.unladenDz }
      const canTry = b.path === 'scramble' && haulProfile(unloaded)?.step >= 0.2 && a.a.width < 3.32
      return notify(w, m, climbHint(unloaded), canTry)
    }
    return notify(w, m, 'I’m stuck. Call me back and try a different body.')
  }
  think(
    m,
    climbing && b.blocked > 0.42
      ? 'Trying the step'
      : stage === 1
        ? 'Hauling the core'
        : stage === 0
          ? 'Bringing it back'
          : 'Charging the cradle',
  )
  return face(a, dest, 0, 1)
}
