import { creature, R } from './builders.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { shape, freshPersonality } from '../sim/personality.mjs'
import { clearance, escapeRoute } from '../sim/steer.mjs'
import { palm, pearl } from '../sim/garden.mjs'
import { pathToFileURL } from 'node:url'
import { writeFileSync } from 'node:fs'
export function outing(trial, verbose = false) {
  const seed = 103 + trial
  let v = 9428 + trial * 10007
  const rand = () => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296
  const friend = trial % 2 === 0
  const design = creature({ legs: 4 })
  const net = shape(freshPersonality(seed), 19, friend ? 3 : 1, 1, seed).next
  const w = new Expedition(R, () => {}, { progress: 2 })
  try {
    w.register(0, { seed, design, personality: net })
    w.action(0, { type: 'yard' })
    const m = w.members.get(0)
    const b = w.garden.beds
    const limit = 5 + Math.floor(rand() * 15)
    for (let i = 0; i < 70 && b.length < limit; i++) {
      const x = 2 * (Math.floor(11 * rand()) - 5),
        z = 2 * (Math.floor(8 * rand()) - 5)
      if (b.some(([a, c]) => a === x && c === z)) continue
      w.action(0, { type: 'planter', x, z })
    }
    const pos = m.pet.rb.translation()
    const goal = friend ? { x: palm.x, z: palm.z + 1.23 + 0.39 * m.pet.a.length } : pearl
    const pad = clearance(m.pet)
    const walls = w.course.boxes
      .filter(b => b.type !== 'meadow')
      .map(b => ({ ...b, u: b.w / 2 + pad, v: b.d / 2 + pad }))
    const visible = escapeRoute(pos, goal, walls, 0.083)
    const turns = [],
      trace = []
    const want = friend ? 'yardPal' : 'yardBall'
    let cart = 0,
      pots = 0,
      total = 0,
      help = 0,
      passes = 0,
      waits = 0,
      using,
      covered = 0,
      prior = pos,
      path
    w.t = rand() * 8
    const start = w.t
    for (let i = 0; i < 120 * 80; i++) {
      w.step()
      const nav = m.brain.nav
      const p = m.pet.rb.translation()
      if (i % 24 === 0) {
        covered += Math.hypot(p.x - prior.x, p.z - prior.z)
        prior = p
      }
      if (nav) {
        if (nav !== using) {
          turns.push(nav)
          using = nav
        }
      }
      if (m.brain.yard) path = m.brain.yard.path
      w.world.contactPairsWith(w.course.cart, collider => {
        if (collider.parent()?.handle !== m.pet.rb.handle) return
        w.world.contactPair(w.course.cart, collider, manifold => {
          if (manifold.numSolverContacts() > 0) cart++
        })
      })
      if (i % 6 === 0)
        for (const [x, z] of b) {
          if (Math.abs(p.x - x) < 0.962 && Math.abs(p.z - z) < 0.962) pots++
        }
      if (verbose && i % 30 === 0)
        trace.push([
          +(w.t - start).toFixed(1),
          +p.x.toFixed(2),
          +p.z.toFixed(2),
          m.brain.yard?.beat,
          nav?.inferences,
          nav?.misses,
          nav?.route?.length,
          cart,
        ])
      if (m.brain.reason || w.profiles.get(0).story.events.includes(want)) break
    }
    for (const a of turns) {
      total += a.inferences
      help += a.recoveries
      passes += a.passes || 0
      waits += a.waits || 0
    }
    return {
      trial,
      path,
      arrived: w.profiles.get(0).story.events.includes(want),
      geometric: !!visible,
      pots,
      cart,
      passes,
      wait: Math.round(waits / 12) / 10,
      calls: total,
      recoveries: help,
      time: +(w.t - start).toFixed(2),
      distance: +covered.toFixed(2),
      reason: m.brain.reason,
      beds: b,
      ...(verbose ? { trace } : {}),
    }
  } finally {
    w.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const evidence = []
  for (let i = 0; i < +(process.argv[2] || 48); i++) evidence.push(outing(i))
  const count = f => evidence.filter(f).length
  console.log({
    n: evidence.length,
    pass: count(r => r.arrived),
    accessible: count(r => r.geometric),
    contacts: count(r => r.cart > 0),
    clipped: count(r => r.pots > 0),
    missed: evidence.filter(r => r.geometric && !r.arrived).map(r => r.trial),
    unexplained: count(r => !r.arrived && !r.reason),
    help: count(r => r.recoveries > 0),
    crossed: count(r => r.passes > 0),
    paused: count(r => r.wait > 0),
  })
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(evidence, null, 1))
}
