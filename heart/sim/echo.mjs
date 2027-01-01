// A teammate's step is a sensory cue, never a movement command for Pip.
// The host drives both sets of feet and verifies sustained physical contact.
import { plan } from './paths.mjs'
import { dt } from './course.mjs'
import { still } from './player.mjs'
import { xyz, clamp, len } from './parts.mjs'
import { sightIssue } from './fit.mjs'
import { supportTip } from './support.mjs'
import { face, idle } from './instinct.mjs'
import { notice } from './brain.mjs'
import { encounter, dwell } from './field-school.mjs'
import { plate, stations, centerX, wheelZ, axle, padRadius } from './pier.mjs'

const range = (p, q) => len(p.x - q.x, p.z - q.z)
const speed = body => {
  const v = body.linvel()
  return len(v.x, v.z)
}
export function startPair(lit = 0) {
  return {
    lit,
    auto: false,
    launched: false,
    charge: 0,
    moved: 0,
    pace: null,
    open: stations.map((_, i) => +(i < lit)),
    owner: false,
    pet: false,
  }
}
function paceCue(m) {
  return notice({ moving: true, near: range(m.pet.rb.translation(), m.walker.body.translation()) < 2.9 })
}
export function echoSample(m) {
  const a = m.lane
  return {
    lit: a.lit,
    auto: a.auto,
    open: [...a.open],
    launched: a.launched,
    charge: a.charge / dwell,
    // Show exactly the cue that determined the gait, even at the last pad.
    pace: a.launched || a.lit === stations.length ? a.pace : paceCue(m),
    owner: a.owner,
    pet: a.pet,
    age: a.finish == null ? 0 : Math.max(0, m.brain.age - a.finish),
  }
}
// Tap the gold pad to walk there using the normal builder motor. Keyboard and
// stick input always take priority. An activated shutter cannot be skipped.
export function walkTogether(m) {
  const d = m.lane
  const cmd = m.input
  if (m.pet.sleep) return still()
  if (d.lit === stations.length) {
    // Face the companion for the shared finish. The normal pivot planner
    // still has to lift and replace each boot, even at zero travel speed.
    return { ...still(), lookAt: m.pet.rb.translation() }
  }
  if (len(cmd.x, cmd.z) > 0.04) d.auto = false
  if (d.lit > 0 && d.open[d.lit - 1] < 0.76) return still()
  const p = m.walker.body.translation()
  if (!d.auto) return { ...cmd, up: false }
  const aim = plate(m.id, d.lit, true)
  const gap = range(p, aim)
  if (gap < 0.094) {
    d.auto = false
    return still()
  }
  const k = Math.min(0.6 / gap, 0.84)
  return { ...still(), x: (aim.x - p.x) * k, z: (aim.z - p.z) * k }
}
export function laneProblem(m) {
  if (!m.pet.a.legs.length) return 'Fit a Mini leg under the body so it can follow you.'
  if (m.pet.support?.unstable) return supportTip(m.pet.support)
  return sightIssue(m.pet.a)
}
function alert(m, text) {
  m.brain.reason = text
  m.brain.encounter = null
  m.lane.auto = false
  return idle(m.pet, m.walker.body.translation())
}
function advance(w, m) {
  const b = m.brain,
    d = m.lane
  d.lit++
  b.blocked = 0
  b.settle = 0
  b.encounter = null
  d.charge = 0
  d.owner = d.pet = d.launched = d.auto = false
  d.moved = 0
  if (d.lit === stations.length) {
    d.finish = b.age
    b.phase = 'In step!'
    m.reward = w.t
    w.profiles.get(m.id).inStep = true
    w.recordWin(m, 'echo')
    w.revision++
  } else b.phase = 'Ready for the next pair'
  w.tell('pair', m.id, d.lit)
}
export function echoStep(w, m) {
  const { pet: a, brain: b, lane: d, id } = m
  b.age += dt
  if (a.sleep) return still()
  const owner = m.walker.body.translation()
  const p = a.rb.translation()
  const n = d.lit
  if (n === stations.length) return idle(a, owner)
  if (!d.checked) {
    d.checked = true
    b.reason = laneProblem(m)
  }
  if (b.reason) return idle(a, owner)
  const home = plate(id, n - 1, true)
  const gold = plate(id, n, true),
    aqua = plate(id, n)
  const stillOwner = speed(m.walker.body) < 0.3 && Math.abs(owner.y - 0.87) < 0.065
  d.owner = range(owner, gold) < padRadius && stillOwner
  d.pet = range(p, aqua) < padRadius && a.onFloor && speed(a.rb) < 0.37
  const moving = speed(m.walker.body) > 0.44
  d.moved = moving ? 0.48 : Math.max(0, d.moved - dt)
  const near = range(p, owner) < 2.9
  if (!d.launched) {
    b.phase = n ? 'Watching for your next step' : 'Watching you'
    if (!d.begun && ((n && d.open[n - 1] < 0.76) || owner.z > home.z - 0.22 || !d.moved)) return idle(a, owner)
    d.begun = true
    if (w.offer(m, paceCue(m))) return idle(a, owner)
    d.begun = false
    d.launched = true
    d.pace = paceCue(m)
    b.path = plan(m.personality, 'pair', d.pace).path
    const pad = n > 0 && range(p, plate(id, n - 1)) < padRadius && a.onFloor
    const mask = notice({ near, pad, moving: true })
    encounter(m, 'pace', 'go' + n, mask)
  }
  if (d.owner && d.pet) {
    const mask = notice({ near, pad: true })
    encounter(m, 'rest', 'pause' + n, mask)
    b.phase = 'Holding together'
    d.charge += dt
    b.settle = d.charge
    if (d.charge >= dwell) advance(w, m)
    return idle(a, owner)
  }
  b.settle = d.charge = 0
  if (d.pet) {
    b.blocked = 0
    b.phase = 'Waiting for you on gold'
    return idle(a, owner)
  }
  // A successful choice only makes the scout aim past the wheel. Actual
  // geometry can still catch a broad body on the moving teeth.
  if (range(p, b.last) > 0.105) {
    b.blocked = 0
    b.last = { ...p }
  }
  const lead = clamp(home.z - owner.z, 0, home.z - gold.z)
  const leading = b.path === 'lead'
  const wantZ = leading ? gold.z : home.z - lead
  const around = n === 2 && p.z < wheelZ + 2.28 && p.z > wheelZ - 1.55
  if (around && !d.wheel && range(p, axle(id)) < 2.49) {
    d.wheel = true
    encounter(m, 'wheel', 'teeth', notice({ gear: true, near, moving: !!d.moved }))
  }
  let dest
  if (d.wheel && p.z > wheelZ - 1.62) {
    const entry = p.z > wheelZ + 1.39
    dest = xyz(centerX(id) + 0.68, 0, entry ? wheelZ + 1.29 : wheelZ - 1.84)
    b.phase = 'Dodging the wheel'
  } else {
    // Mirror progress rather than pathfinding to the plate ahead of the
    // builder. Stop in sync on partial steps and close the last few cm.
    // A slow (or retreating) builder can still be next to the teeth.
    // Once through, wait on the safe side instead of crossing them again.
    const safeZ = d.wheel ? Math.min(wantZ, wheelZ - 1.9) : wantZ
    dest = xyz(aqua.x, 0, range(owner, gold) < padRadius ? gold.z : safeZ)
    b.phase = range(p, dest) < 0.24 ? 'Watching your step' : leading ? 'Taking the lead' : 'Keeping up'
  }
  if (range(p, dest) > 0.38) {
    b.blocked += dt
    if (b.blocked > 3.4)
      return alert(
        m,
        around
          ? 'The teeth caught my body. Try a narrower scout.'
          : 'I’m caught on the rim. Try a shorter, slimmer body.',
      )
  } else b.blocked = 0
  return face(a, dest, 0.038, 1)
}
