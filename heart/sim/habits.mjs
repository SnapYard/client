import { notice, fetchIt, follow, wait, dodge, fly } from './brain.mjs'
import { outlook, recent } from './personality.mjs'
import { sees } from './fit.mjs'
import { gears } from './course.mjs'
import { len, clamp } from './parts.mjs'

// Actual hazards outrank a passing attraction. The personality decides
// focus and pace. A physical body still needs working parts to act.
export function reflex(mood, anatomy) {
  const { mask, visit, attention, values } = mood
  if (mask & 4) return dodge
  if (mask & 8) return values[0] > 0.64 && anatomy?.lift > 1.05 ? fly : dodge
  if (mask & 64) return wait
  if (visit || attention === 'owner') return follow
  if (mask & 16 && values[3] < 0.33 && attention === 'all') return wait
  if (mask & 1) return fetchIt
  if (mask & 32) return follow
  return wait
}

const range = (p, q) => len(q.x - p.x, q.z - p.z)
export function perceive(w, m) {
  const p = m.pet.rb.translation(),
    owner = m.walker.body.translation(),
    vel = m.walker.body.linvel()
  const sight = m.brain.canSee
  const loose = w.key && !w.key.delivered && w.key.holder == null ? w.key.body.translation() : null
  // Roam notices the gold objective beacon beyond the gears. Only at
  // pickup must a clear sight line reach the physical prize itself.
  const key = sight && loose && range(p, loose) < 18 && sees(m.pet, loose) ? loose : null
  const gear = !w.titan && w.stage === 0 && gears.find(v => range(p, v) < 1.96 && sees(m.pet, v))
  const edge = w.titan
    ? Math.abs(p.x) > 33 || Math.abs(p.z) > 54
    : (w.stage === 2 || w.stage === 3) && p.z < -62.65 && p.z > -109
  const pal = [...w.members.values()].find(
    o => o !== m && range(p, o.pet.rb.translation()) < 4.7 && sees(m.pet, o.pet.rb.translation()),
  )
  const mask = notice({
    prize: !!key,
    near: range(p, owner) < 2.9,
    gear: sight && gear,
    edge: sight && edge,
    pal: sight && pal,
    moving: sight && len(vel.x, vel.z) > 0.45 && sees(m.pet, owner),
  })
  return { mask, owner, p, key, gear, edge, pal }
}
// Idle choices use the same weights as the focused decisions on an errand.
export function habit(w, m) {
  const b = m.brain
  if (b.age < 0.88 || !b.canSee || !m.pet.a.legs.length || m.pet.sleep) return null
  if (b.decision && b.age < b.decision.until) return b.decision
  if (b.age < (b.nextChoice || 0)) return null
  b.nextChoice = b.age + 4.25
  b.decision = null
  const { mask: raw, p, key: observed, owner, gear, edge, pal } = perceive(w, m)
  if (!raw) return null
  const scene = raw | (m.startledUntil > w.t ? recent : 0)
  const mood = outlook(m.personality, scene)
  const mask = mood?.mask ?? raw
  const key = mask & 1 ? observed : null
  const mate = pal?.pet.rb.translation()
  const k = reflex(mood, m.pet.a)
  const focus = k === fetchIt ? key : k === follow ? (mood?.visit && mate ? mate : owner) : gear || mate || owner
  let aim = focus
  if (k === dodge) {
    // A cliff runs across the canyon. On deck the safe direction may
    // instead point inwards from a side rail or a corner.
    const dx = edge ? (w.titan && Math.abs(p.x) > 33 ? -Math.sign(p.x) : 0) : p.x - focus.x
    const dz = edge ? (w.titan && Math.abs(p.z) <= 54 ? 0 : p.z < 0 ? 1 : -1) : p.z - focus.z
    const dist = Math.max(0.05, len(dx, dz)),
      limit = w.titan ? 37 : 15
    aim = { x: clamp(p.x + (dx / dist) * 1.4, -limit, limit), y: p.y, z: p.z + (dz / dist) * 1.4 }
  }
  const attempt =
    k === fetchIt &&
    key &&
    !w.titan &&
    (!!b.free || range(p, key) < 1.55) &&
    ![...w.members.values()].some(o => o !== m && o.brain.mode === 'task')
  b.decision = {
    choice: k,
    mask,
    mood,
    begin: b.age,
    pal: mood?.visit ? pal?.id : null,
    until: b.age + (mood?.linger || 0) + (k === wait ? 1.75 : 2.18),
    aim,
    attempt: !!attempt,
    label:
      k === fetchIt
        ? key
          ? 'Spotted the ' + w.target
          : 'Looking for treasure'
        : k === follow
          ? mood?.visit
            ? 'Saying hello'
            : 'Coming over'
          : k === fly
            ? 'Trying to fly'
            : k === wait
              ? 'Looking around'
              : 'Stepping aside',
  }
  return b.decision
}
