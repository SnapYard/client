// Strangers join each other’s games, and a stranger’s page can send anything at all. Whatever a guest asks for, the world of
// its host goes on; and whatever a host says, the page of its guest does. Each run sends the same nonsense: another with
//   FUZZ_SEED=7 node --test tests/act-asks-fuzz.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, type Act } from '../src/core/act.ts'
import type { Sim } from '../src/core/sim.ts'
import { PLACES } from './asking-places.ts'
import { type Place, ROUNDS, SEED } from './asking.ts'
import { dice, everywhere, HUGE, sane, shown, spoil, untouched } from './fuzz.ts'

/** Everything in a world that somebody could have changed. */
function state(sim: Sim) {
  const { build, terrain, match, battle, engineering, football } = sim,
    out: unknown[] = [[...build.parts.keys()].length, terrain.marks, sim.emotes.revision, sim.character.seat?.id]
  // Who is on their way to the start, and where everybody stands: nobody can send anybody else.
  out.push([...sim.homeward.trips.keys()], sim.character.pos, ...[...sim.others.values()].map(o => o.pos))
  for (const p of build.parts.values()) {
    const { pos, group } = p.links[0]
    out.push([
      p.id,
      p.color,
      p.by,
      p.ground,
      p.up,
      p.channel,
      p.keys,
      !!p.loose,
      p.edges.length,
      pos.x,
      pos.y,
      pos.z,
      group.id,
    ])
  }
  for (const g of build.groups) out.push([g.id, g.fixed, g.body.translation()])
  if (match)
    out.push(
      match.phase,
      match.places.map(p => [p.id, p.ready, p.points, p.wins, p.out]),
    )
  if (battle)
    out.push(
      battle.phase,
      battle.names,
      battle.heroes.map(h => [h.player, h.coins, h.health]),
      battle.sites.map(s => s.level),
    )
  if (engineering) out.push(engineering.freight.snapshot(), engineering.snapshot())
  if (football) out.push(football.field)
  return JSON.stringify(out)
}
/** Asks for one thing, and looks at everything that has to hold after it. */
function ask({ sim, who }: Place, a: unknown, step: boolean) {
  const before = state(sim),
    why = () => shown(a)
  let done: ReturnType<typeof act>
  try {
    done = act(sim, who, a as Act)
  } catch (e) {
    throw new Error(`act threw at ${why()}`, { cause: e })
  }
  if (!done || typeof done.why !== 'string' || (done.parts && !Array.isArray(done.parts)))
    assert.fail(`no answer to ${why()}`)
  if (done.why && state(sim) !== before) assert.fail(`refused with “${done.why}”, and done all the same: ${why()}`)
  if (sim.build.actor !== 0) assert.fail(`the world is left in their name by ${why()}`)
  untouched(why)
  if (step || !done.why) {
    try {
      sim.step()
    } catch (e) {
      throw new Error(`the world stopped after ${why()}`, { cause: e })
    }
    sane(sim, why)
  }
  return done.why
}

for (const [name, make] of Object.entries(PLACES))
  test(`whatever a guest asks for ${name}, the world goes on (seed ${SEED})`, t => {
    const r = dice(SEED * 1000 + name.length)
    let place = make(r),
      did = 0,
      asked = 0
    for (let i = 0; i < 400 * ROUNDS; i++) {
      if (place.sim.build.parts.size > 500) place = make(r)
      for (const sound of place.asks(r)) {
        let a = sound
        for (let n = Math.floor(r() * 3); n > 0; n--) a = spoil(r, a)
        asked++
        if (!ask(place, a, r() < 0.05)) did++
      }
    }
    t.diagnostic(`${did} of ${asked} were done`)
    assert.ok(did > 20, 'some of it makes sense')
  })

test('what is only too big is told so at once', t => {
  const r = dice(SEED)
  let slowest = [0, '']
  const enormous = HUGE.map(h => h())
  for (const [name, make] of Object.entries(PLACES)) {
    const place = make(r),
      seen = new Set<string>()
    for (const sound of place.asks(r)) {
      const what = JSON.stringify([(sound as Act).do, (sound as { request?: Act }).request?.do])
      if (seen.has(what)) continue
      seen.add(what)
      for (const huge of enormous)
        for (const a of everywhere(sound, () => huge, 2)) {
          const began = performance.now()
          try {
            act(place.sim, place.who, a as Act)
          } catch (e) {
            throw new Error(`act threw ${name} at ${shown(a)}`, { cause: e })
          }
          const took = performance.now() - began
          if (took > Number(slowest[0])) slowest = [took, shown(a).slice(0, 200)]
          assert.ok(took < 700, `${took.toFixed(0)} ms ${name} for ${shown(a)}`)
        }
    }
    place.sim.step()
    sane(place.sim, () => 'much too much')
  }
  t.diagnostic(`the slowest: ${slowest.join(' ms for ')}`)
})
