// Test inputs, outside the server allowlist. No templates ship with the route.
import { point, UNIT, anatomy } from '../sim/parts.mjs'
import { starter, leverage, flight, limits } from '../sim/trials.mjs'
import { FixedHeart as Expedition, preset } from './fixed-heart.mjs'
import R from '@dimforge/rapier3d-compat'
import assert from 'node:assert/strict'
await R.init()
export function creature({
  scale = 0,
  legs = 2,
  eye = true,
  jaw = true,
  n,
  weight = 0,
  tail = 0,
  wing = 0,
  seat = 0,
  coil = false,
  chin = -1,
} = {}) {
  const d = starter(),
    add = (...args) => d.cells.push(point(...args))
  d.unit = UNIT[scale]
  if (eye) add(0, 1, 0, 'eye')
  if (jaw) add(0, 0, chin, 'jaw')
  const length = n ?? (scale === 0 ? 1.25 : 2.65)
  if (legs === 1) add(0, -1, 0, 'leg', length)
  for (const x of [-1, 1])
    if (legs >= 2) {
      add(x, 0, 0)
      add(x, -1, 0, 'leg', length)
      if (legs >= 4) {
        add(x, 0, 1)
        add(x, -1, 1, 'leg', length)
      }
    }
  if (legs === 3) {
    add(0, 0, 1)
    add(0, -1, 1, 'leg', length)
  }
  for (let i = 0; i < tail + (weight ? 1 : 0); i++) add(0, 0, i + 1, i === tail ? 'ballast' : 'brick')
  if (wing) for (const x of [-2, 2]) add(x, 0, 0, 'wing', wing)
  if (coil) add(0, 1, 1, 'coil')
  if (seat) add(1, 1, 0, 'seat')
  if (seat > 1) add(-1, 1, 0, 'seat')
  return d
}
export { R }
// Simulated builder for unrelated physics regressions. First try the left
// gate, then use the right one if Pip returned. Never read the neural output.
export function choosePath(w) {
  const q = w.locks
  if (q?.phase !== 'ready') return
  assert.equal(w.action(q.id, { type: 'path', side: q.miss ? 2 : 1, epoch: w.epoch, turn: q.turn }), '')
}
export function helpFork(w, m) {
  const b = m.brain
  if (b.waiting !== 'passage') return
  preset(w, m.id, { mask: 17, trait: 1, goal: 0, rev: m.personality.rev })
  b.waiting = null
  b.fork = { age: 0, flips: 0, steady: 0 }
  return [17, 1, 0]
}
// The bridge has no action answer. Model a player who trains by observing
// actual misses, and tries a different strategy if this body is too slow.
export function helpSpan(w, m) {
  const c = m.brain.cross
  if (c?.phase !== 'lesson') return
  const lesson = c.miss === 'early' ? [12, 0, 0] : c.miss === 'late' ? [9, 0, 1] : [24, 3, 1]
  const [mask, trait, goal] = lesson
  preset(w, m.id, { mask, trait, goal, rev: m.personality.rev })
  assert.equal(w.action(m.id, { type: 'attempt', id: c.id, rev: m.personality.rev }), '')
  return lesson
}
export function run(stage, d, opts = {}) {
  const debug = !!opts.debug
  const w = new Expedition(
    R,
    e => {
      if (debug) console.log(e.type, e.id, e.detail)
    },
    { progress: stage, charged: opts.charged },
  )
  assert.equal(limits(d, stage), '')
  w.register(0, { name: 'P', seed: 123, design: d, personality: opts.personality, story: opts.story })
  for (let i = 0; i < (opts.idle ?? 0) * 120; i++) w.step()
  if (opts.ride) assert.equal(w.action(0, { type: 'ride' }), '')
  const m = w.members.get(0)
  assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
  const a = anatomy(d)
  let last = '',
    next = 0,
    low = 100,
    high = -100,
    delay = 0
  if (debug) console.log('mass', a.mass, 'torque', leverage(a), 'lift', flight(a, opts.ride ? 1 : 0))
  const corrections = []
  const routes = new Set(),
    habits = []
  let elapsed = w.t
  // A tiny glider may make two real falls before calling the keeper and
  // walking the full length of the locked span. Budget for all three tries.
  const budget = opts.seconds ?? (stage === 2 ? 96 : stage === 4 && opts.charged ? 108 : 55)
  for (let i = 0; i < 120 * budget; i++) {
    w.step()
    // The titan opens a new world whose clock starts at zero.
    elapsed += 1 / 120
    const here = m.brain.encounter
    if (here?.stopped) corrections.push(here.where)
    if (m.brain.path) routes.add(m.brain.path)
    if (m.brain.cross?.path) routes.add(m.brain.cross.path)
    opts.observe?.(w, m)
    if (m.brain.waiting === 'passage') {
      if (opts.coach === false || opts.habits === false || habits.length >= 4) break
      habits.push(helpFork(w, m))
    }
    if (m.brain.cross?.phase === 'lesson') {
      if (opts.coach === false || opts.habits === false || habits.length >= 4) break
      habits.push(helpSpan(w, m))
    }
    choosePath(w)
    if (w.titan) break
    const b = m.brain,
      p = m.pet.rb.translation()
    low = Math.min(low, p.z)
    high = Math.max(high, p.y)
    if (debug && (b.phase !== last || w.t > next)) {
      const pp = o => [o.x, o.y, o.z].map(v => v.toFixed(2)).join(' ')
      console.log(
        w.t.toFixed(2),
        pp(p),
        'yaw',
        m.pet.heading.toFixed(1),
        b.phase,
        b.reason,
        b.blocked.toFixed(1),
        w.key ? pp(w.key.body.translation()) : '',
      )
      next = w.t + (opts.step || 1)
    }
    last = b.phase
    if (w.cleared || (stage === 4 && (!opts.charged ? w.charged : w.titan))) break
    if (b.reason && delay++ > 5) break
  }
  const result = {
    corrections,
    t: +elapsed.toFixed(2),
    low: +low.toFixed(1),
    high: +high.toFixed(1),
    mode: m.brain.mode,
    reason: m.brain.cross?.miss || m.brain.reason || m.brain.phase,
    routes: [...routes],
    habits,
    ok: !!(w.cleared || (stage === 4 && (!opts.charged ? w.charged : w.titan))),
  }
  w.close()
  return result
}
