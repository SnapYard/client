// Builds that nobody could have made, sent by a stranger to be put down: they do the world no harm. Each run sends the same: another with
//   FUZZ_SEED=7 node --test tests/act-builds-fuzz.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { def, PARTS } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { arrive, near, ROUNDS, SEED } from './asking.ts'
import { dice, pick, sane, shown } from './fuzz.ts'

await RAPIER.init()

test('a wheel that hangs from no axle is not let in', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    who = arrive(sim, new Vector3(0, sim.terrain.heightAt(0, 0), 0)),
    piece = (id: string, y: number) => ({ def: id, color: 0, pos: [0, y, 0], quat: [0, 0, 0, 1] }),
    kit = {
      parts: [piece('jack', 0), piece('seat', 0.42), piece(PARTS.find(p => p.wheel)!.id, 2)],
      edges: [
        [0, 0, 1, 0, 4, 'stud'],
        [1, 0, 2, 0, 1, 'pin'],
      ],
    }
  const done = act(sim, who, { do: 'stamp', kit, turns: 0, at: [0, sim.terrain.heightAt(0, 0), 0] } as unknown as Act)
  assert.notEqual(done.why, '')
  assert.equal(sim.build.parts.size, 0)
})

test('a build that somebody joined up as nobody could does not fling the world apart', t => {
  const r = dice(SEED * 77),
    movers = PARTS.filter(p => !p.game && (p.joint || p.axle || p.wheel || p.lift || p.hover || p.thrust || p.seat)),
    plain = PARTS.filter(p => !p.game && !p.jack)
  const sim = new Sim(RAPIER, new Terrain('island')),
    who = arrive(sim, new Vector3(0, sim.terrain.heightAt(0, 0), 0)),
    half = (id: string) => Math.floor(r() * def(id).links)
  let stood = 0,
    slowest = 0
  for (let n = 0; n < 240 * ROUNDS; n++) {
    sim.build.clear()
    const wide = pick(r, [1, 6, 60, 400]),
      parts = [{ def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1], up: false }]
    for (let i = 0; i < 2 + r() * 12; i++) {
      const q = [near(r, 1), near(r, 1), near(r, 1), near(r, 1)],
        l = Math.hypot(...q)
      parts.push({
        def: pick(r, r() < 0.7 ? movers : plain).id,
        color: 1,
        pos: [near(r, wide), 1 + r() * wide, near(r, wide)],
        quat: r() < 0.5 ? [0, 0, 0, 1] : q.map(v => v / l),
        up: r() < 0.5,
      })
    }
    const edges: unknown[] = []
    for (let i = 1; i < parts.length; i++)
      for (let k = 0; k < 1 + r() * 2; k++) {
        const a = Math.floor(r() * i)
        edges.push([
          a,
          half(parts[a].def),
          i,
          half(parts[i].def),
          1 + Math.floor(r() * 999),
          r() < 0.05 ? 'pin' : pick(r, ['stud', 'clip']),
        ])
      }
    const kit = { parts, edges },
      done = act(sim, who, { do: 'stamp', kit, turns: n & 3, at: [0, sim.terrain.heightAt(0, 0), 0] } as unknown as Act)
    if (done.why) continue
    stood++
    const why = () => shown(kit)
    sane(sim, why)
    act(sim, who, { do: 'release', at: [done.parts![0].id, 0] })
    act(sim, who, { do: 'release', at: [done.parts!.at(-1)!.id, 0] })
    for (let i = 0; i < 90; i++) {
      const began = performance.now()
      sim.step()
      slowest = Math.max(slowest, performance.now() - began)
      sane(sim, why)
    }
  }
  t.diagnostic(`${stood} stood, and the slowest step took ${slowest.toFixed(0)} ms`)
  assert.ok(stood > 5)
})
