import { len, clamp, xyz, mix, ease, wrap, forward } from './parts.mjs'
import { dt, gear, gears } from './course.mjs'
import { still } from './player.mjs'
import { dir } from './math.mjs'
import { socket } from './creature.mjs'
import { sidelong, crouchRange, sees } from './fit.mjs'
import { orAsk } from './friend-gate.mjs'

import { perceive } from './habits.mjs'
import { outlook, recent } from './personality.mjs'

import { encounter, situation } from './field-school.mjs'
import { hasSight } from './trials.mjs'
export function mind(m, mode = 'roam', point = null) {
  m.brain = {
    mode,
    point,
    age: 0,
    phase: '',
    wait: 0,
    blocked: 0,
    stuck: 0,
    hold: 0,
    attention: 0,
    canSee: hasSight(m.pet.design),
    last: { ...m.pet.rb.translation() },
    reason: '',
    tries: 0,
  }
}
const dist = (a, b) => len(a.x - b.x, a.z - b.z)
const look = (p, to) => Math.atan2(p.x - to.x, p.z - to.z)
export function face(an, to, goal = 0, pace = 1, angle = null) {
  const p = an.rb.translation(),
    delta = dist(p, to),
    heading = an.heading
  const side = angle == null ? sidelong(an.a) : 0
  const yaw = angle ?? (delta > 0.045 ? look(p, to) + side : heading)
  const f = clamp((delta - goal) * 4, 0, pace * (side ? 0.78 : 1))
  const aim = dir(((to.x - p.x) / Math.max(0.015, delta)) * f, ((to.z - p.z) / Math.max(0.015, delta)) * f, -yaw)
  return { yaw, x: aim.x, z: aim.z, up: false, down: false, aim: to }
}
export function idle(an, to) {
  return { ...still(), yaw: to ? look(an.rb.translation(), to) + sidelong(an.a) : an.heading }
}
function think(m, text) {
  m.brain.phase = text
}
function notify(w, m, reason, offer) {
  const { path, crawling } = m.brain
  if (crawling) reason = 'I can hardly move this body. Take off some pieces or lengthen my joints.' + orAsk(m)
  if (w.key?.holder === m.id) w.clearLoad(m, true)
  mind(m, 'wait')
  if (offer && path && !crawling) m.brain.offer = path
  m.startledUntil = w.t + 18
  m.brain.reason = reason
  m.pet.awake = 1.3
  w.tell('puzzled', m.id, reason)
  return idle(m.pet, m.walker.body.translation())
}
/** Pip gives up if this many seconds of trying take it no farther than this, even if it keeps moving. */
const patience = 12,
  far = 2.4
/** Whoever slips to and fro in one place stays nearer than this. Whoever is farther away does move on, but at a crawl. */
const place = 1.7
/** Pip presses on but gets nowhere. */
function stopped(m, p) {
  const b = m.brain
  const moved = b.around ? Math.hypot(p.x - b.around.x, p.y - b.around.y, p.z - b.around.z) : Infinity
  if (moved > far) b.around = { x: p.x, y: p.y, z: p.z, time: 0 }
  b.around.time += dt
  // Whoever sees no way on looks left and right. A large body sways with that, but it goes nowhere.
  if (!b.nav?.misses && (dist(p, b.last) > 0.16 || Math.abs(p.y - b.last.y) > 0.18)) {
    b.blocked = 0
    b.last = { ...p }
  } else b.blocked += dt
  if (b.blocked > 2.5) return true
  if (b.around.time <= patience) return false
  b.crawling = moved > place
  return true
}
// Intersect the swept gear discs with the drain at a point just ahead.
// Keep the center of the chassis in the clear lane, looking forward so a
// long tail doesn't swing sideways into the teeth when the gap changes.
function lane(z) {
  let left = -1.26,
    right = 1.26
  const r = gear.arm + gear.tooth * 0.5
  for (const wheel of gears) {
    const dz = Math.abs(z - wheel.z)
    if (dz > r + 0.55) continue
    const rim = Math.sqrt(Math.max(0, r * r - Math.min(dz, r * 0.84) ** 2))
    const edge = mix(1.26, Math.abs(wheel.x) - rim, 1 - ease(0.42, r + 0.56, dz))
    if (wheel.x > 0) right = Math.min(right, edge)
    else left = Math.max(left, -edge)
  }
  return (left + right) * 0.5
}
function drain(m, back, clear) {
  const a = m.pet,
    p = a.rb.translation(),
    b = m.brain
  const s = back ? 1 : -1,
    side = sidelong(a.a),
    yaw = (back ? Math.PI : 0) + side
  // Align with the drain before crossing the lip. The fillets let an offset
  // Heart drive a symmetric body even when the player built it to one side.
  const near = p.z > 5.18
  if (!back && near && Math.abs(p.x) > 0.15) return face(a, xyz(0, 0, 5.13), 0, 0.96, 0)
  if (back && p.z < -3.74 && Math.abs(wrap(a.heading - yaw)) > 0.34) return { ...still(), yaw }
  const x = (clear ? 0 : lane(p.z + s * 0.16)) - b.offset * s
  const vx = (x - p.x) * 5.35
  const f = clamp(1 - Math.abs(vx) * 0.98, 0.26, 1)
  const walk = dir(clamp(-s * vx, -0.94, 0.94), -f, -side)
  const speed = side ? 0.78 : 1
  return { x: walk.x * speed, z: walk.z * speed, yaw, up: false, down: false }
}
export function aimMouth(an, pickup) {
  const p = an.rb.translation(),
    j = an.a.jaw
  if (!j) return face(an, pickup, 0.22)
  const yaw = look(p, pickup)
  const f = forward(j)
  const dx = (j.x + 0.85 * f.x) * an.a.u,
    dz = (j.z + 0.85 * f.z) * an.a.u
  // Approach along a stable bearing as the mouth closes, then align the
  // actual jaw socket, including an off-center mouth.
  const locked = dist(p, pickup) < Math.abs(dz) + Math.abs(dx) + 0.7
  if (!locked && sidelong(an.a)) return face(an, pickup)
  const approach = j.r ? yaw - Math.atan2(-dx, -dz) : yaw
  const heading = locked ? (an.pickHeading ??= approach) : approach
  const v = dir(dx, dz, heading)
  const cmd = face(an, xyz(pickup.x - v.x, 0, pickup.z - v.z), 0, 0.95, heading)
  if (locked && an.onFloor) {
    const tip = socket(p, an.rb.rotation(), an.a)
    const gap = Math.max(0, tip.y - pickup.y + an.crouch - 0.46 * an.a.u)
    cmd.crouch = Math.min(crouchRange(an.a), gap) * ease(4.5 * an.a.u, 1.3 * an.a.u, dist(tip, pickup))
  }
  return cmd
}
// The route supplies its goal. Company, movement and distractions are
// observations, sampled once for the memory of this decision.
// Retain the task cue even if the Heart is distracted by a nearby trainer.
function decideAt(w, m, where, site = where) {
  const b = m.brain
  if (b.encounter?.site === site) return
  const raw = situation[where].mask
  const { mask: seen, p, owner } = perceive(w, m)
  const nearby = m.mounted == null && !!(seen & 2)
  const social = (seen & 16) | (nearby && (dist(p, owner) < 1.4 || sees(m.pet, owner)) ? seen & 34 : 0)
  const scene = raw | social | (m.startledUntil > w.t ? recent : 0)
  const mood = outlook(m.personality, scene, raw)
  encounter(m, where, site, mood.mask)
  const c = b.encounter
  c.scene = scene
  c.temperRev = m.personality.rev
  c.attention = mood.attention
}

export { dist, look, think, notify, stopped, lane, drain, decideAt }
