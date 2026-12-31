// What is seen and heard as a mold is poured.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { MOLDS, WHOLE } from '../src/audio/forge-cuts.ts'
import type { Cue, Recordings } from '../src/audio/recordings.ts'
import { TempleAudio } from '../src/audio/temple.ts'
import { notesOf } from '../src/audio/wall.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { moldsOf } from '../src/core/puzzles/molds.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { flare, pourLight, SPREAD, turnOf } from '../src/render/world/molds/timing.ts'
import { at, spec } from './molds.ts'

await RAPIER.init()

test('the light of a mold spreads from its crucible, is brightest as it is poured, and each flares once when all are', () => {
  // Nothing before the metal gets there, and the far corner half a second after the crucible.
  assert.equal(pourLight(0, 0), 0)
  assert.equal(pourLight(SPREAD - 0.01, 1), 0)
  assert.ok(pourLight(SPREAD + 0.2, 1) > 1)
  let most = 0
  for (let t = 0; t < 6; t += 0.01) {
    const now = pourLight(t, 0)
    // No step in it anywhere: it never jumps, either way.
    assert.ok(Math.abs(now - pourLight(t + 0.01, 0)) < 0.1)
    most = Math.max(most, now)
  }
  assert.ok(most > 1.4 && most < 2, `brightest at ${most}`)
  assert.ok(Math.abs(pourLight(6, 0) - 1) < 0.01, 'and then steady')
  // Solved: one after another, each once, and all have done before the gate moves.
  const turns = Array.from({ length: 9 }, (_, k) => turnOf(k, 9))
  assert.ok(turns.every((t, k) => !k || t > turns[k - 1] + 0.2) && turns[0] > 0.2 && turns[8] + 0.7 < BURST)
  for (let k = 0; k < 9; k++) {
    assert.ok(flare(turns[k] + 0.35, k, 9) > 0.9, 'brightest in the middle of its turn')
    for (let t = 0; t < 8; t += 0.01) {
      const now = flare(t, k, 9)
      assert.ok(Math.abs(flare(t + 0.01, k, 9) - now) < 0.05, 'no flash')
      // Before its turn and after it there is only what stays for good.
      if (t < turns[k] || t > turns[k] + 0.7) assert.ok(now <= 0.2 + 1e-9, `mold ${k} flares once`)
    }
  }
  assert.equal(flare(-1, 0, 9), 0)
  assert.ok(Math.abs(flare(1e9, 3, 9) - 0.2) < 1e-9, 'one that was found solved only glows')
})

test('a mold that is poured is heard: a note of its own, struck as the metal gets to its far corner', () => {
  // The larger the mold, the lower its note. Two of one color have notes of their own.
  const notes = notesOf(
    spec,
    moldsOf(spec).map((m, n) => ({ n, color: colorIndex(m.color), count: m.cells })),
  )
  assert.deepEqual(notes, [0, 5, 2, 3, 6, 1, 4, 8, 7])

  // Somebody beside the floor, and recordings that only say what was asked of them.
  const sim = new Sim(RAPIER, new Terrain('island')),
    floor = sim.puzzles.list.find(p => p.spec === spec)!,
    played: { cue: Cue; at: number }[] = [],
    ctx = { currentTime: 0 },
    gain = { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} },
    from = {
      ctx,
      load() {},
      get: (file: string) => ({ file }),
      play(_: unknown, cue: Cue, _gain: number, _rate = 1, _loop = false, wait = 0) {
        played.push({ cue, at: sim.time + wait })
        return { s: { stop() {}, onended: null }, g: { gain } }
      },
    } as unknown as Recordings,
    audio = new TempleAudio(from),
    go = (seconds: number) => {
      for (let t = 0; t < seconds - 1e-6; t += 0.05) {
        sim.time += 0.05
        ctx.currentTime += 0.05
        audio.frame(sim, false)
      }
    },
    ends = (cue: readonly [number, number]) =>
      played.filter(p => Math.abs(p.cue[0] + p.cue[1] - cue[0] - cue[1]) < 1e-6)
  sim.character.pos.copy(floor.at).setY(floor.at.y + 1.5)
  audio.frame(sim, false)
  const [, , , , , , , h] = floor.pairs,
    began = sim.time
  h.way = [at(4, 3), at(5, 3)]
  h.since = began
  for (const f of sim.puzzles.listeners) f({ type: 'linked', wall: floor, pair: h })
  go(2)
  assert.equal(ends(MOLDS.pour[notes[7]]).length, 1, 'it swells in')
  const struck = ends(MOLDS.note[notes[7]])
  assert.ok(
    struck.length === 1 && Math.abs(struck[0].at - began - SPREAD) < 0.011,
    'and is struck when the mold is full',
  )
  // The whole floor: the metal runs together and the chord opens, timed to when the gate begins to move.
  sim.terrain.solve([floor.key])
  floor.solvedAt = sim.time
  for (const f of sim.puzzles.listeners) f({ type: 'solved', wall: floor })
  go(BURST + 0.5)
  assert.equal(ends(WHOLE.run).length + ends(WHOLE.whole).length, 2)
})
