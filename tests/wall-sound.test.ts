// What a wall of pairs sounds like: which note each pair has, when each sound comes against the light, and when there is none.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Cue, Recordings } from '../src/audio/recordings.ts'
import { LANDS, PAIRS, SOLVED, TEMPLE } from '../src/audio/temple-cuts.ts'
import { TempleAudio } from '../src/audio/temple.ts'
import { notesOf } from '../src/audio/wall.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { stock } from '../src/core/pit.ts'
import { wallOf, type PairsSpec } from '../src/core/puzzles.ts'
import { fittedOf, middleOf } from '../src/core/puzzles/pairs.ts'
import { quarters } from '../src/core/puzzles/wall.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BURST, CALM, runTime } from '../src/render/world/pairs/timing.ts'

await RAPIER.init()

/** One sound that was begun, and when in the world's time it is first heard. */
interface Played {
  cue: Cue
  at: number
  loop: boolean
  rate: number
  gain: number
  stopped: boolean
}
/** The hall with somebody in it, so many meters in front of the wall. `there` says whether there are recordings. */
function hall(meters = 4, there = true) {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    played: Played[] = [],
    asked = new Set<string>(),
    ctx = { currentTime: 0 },
    from = {
      ctx,
      load: (f: string) => asked.add(f),
      get: (f: string) => (there ? { f } : undefined),
      play(_: unknown, cue: Cue, gain: number, rate = 1, loop = false, wait = 0) {
        const p: Played = { cue, at: sim.time + wait, loop, rate, gain, stopped: false }
        played.push(p)
        const param = {
          get value() {
            return p.gain
          },
          setTargetAtTime: (v: number) => (p.gain = v),
          cancelScheduledValues() {},
        }
        return { s: { stop: () => (p.stopped = true), onended: null }, g: { gain: param } }
      },
    } as unknown as Recordings,
    audio = new TempleAudio(from),
    wall = sim.puzzles.list[0],
    { out } = wallOf(wall.spec as PairsSpec),
    stand = (m: number) => sim.character.pos.copy(wall.at).addScaledVector(out, m)
  stand(meters)
  /** The world goes on for so long, without its bricks. */
  const go = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-6; t += 0.05) {
      sim.time += 0.05
      ctx.currentTime += 0.05
      audio.frame(sim, false)
    }
  }
  const tell = (n: number, joined: boolean) => {
    const pair = wall.pairs[n]
    pair.way = joined ? Array.from({ length: 6 + n }, (_, i) => i) : null
    pair.since = sim.time
    for (const f of sim.puzzles.listeners) f({ type: joined ? 'linked' : 'unlinked', wall, pair })
  }
  audio.frame(sim, false)
  const notes = notesOf(wall.spec as PairsSpec, wall.pairs),
    once = () => played.filter(p => !p.loop),
    of = (kind: 'rise' | 'note' | 'sigh', n: number) => {
      const [start, length] = PAIRS[kind][notes[n]]
      return once().filter(p => Math.abs(p.cue[0] + p.cue[1] - start - length) < 1e-6)
    }
  return { sim, audio, wall, played, asked, go, tell, stand, notes, once, of }
}
const near = (a: number, b: number, off = 0.011) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`)

test('each pair has a note of its own, the longest path the lowest, and all are overtones of one', () => {
  const { wall, notes } = hall(),
    cells = (wall.spec as PairsSpec).solution.join(''),
    long = Object.keys((wall.spec as PairsSpec).key).map(k => cells.split(k).length)
  assert.deepEqual([...notes].sort(), [0, 1, 2, 3, 4, 5, 6])
  assert.equal(long[notes.indexOf(0)], Math.max(...long))
  assert.equal(long[notes.indexOf(6)], Math.min(...long))
  for (const kind of ['rise', 'note', 'sigh'] as const) assert.equal(PAIRS[kind].length, 7)
  // More pairs than notes begin again from the lowest.
  const many = Array.from({ length: 9 }, (_, n) => ({ n, color: colorIndex('Orange') }))
  assert.ok(notesOf(wall.spec as PairsSpec, many).every(n => n >= 0 && n < 7))
})

test('the rise ends and the note is struck just as the light gets there, however long the path', () => {
  for (const n of [0, 3, 6]) {
    const { sim, go, tell, of } = hall(),
      t = sim.time,
      arrives = t + runTime(6 + n)
    tell(n, true)
    go(3)
    assert.equal(of('rise', n).length, 1)
    assert.equal(of('note', n).length, 1)
    near(of('note', n)[0].at, arrives)
    // It is on time at its end, wherever in it a frame let it begin.
    const [{ cue, at }] = of('rise', n)
    near(at + cue[1] - (PAIRS.rise[0][1] - LANDS.rise), arrives)
  }
})

test('a path broken before its light arrives is not struck, and has no note to let go', () => {
  const { go, tell, of } = hall()
  tell(2, true)
  go(0.4)
  tell(2, false)
  go(3)
  assert.ok(of('rise', 2)[0].stopped)
  assert.ok(of('note', 2).every(p => p.stopped))
  assert.equal(of('sigh', 2).length, 0)
  // One that was lit sighs, once.
  tell(2, true)
  go(3)
  tell(2, false)
  go(2)
  assert.equal(of('sigh', 2).length, 1)
})

test('a whole wall swept bare sighs a little, not seven times over', () => {
  const { go, tell, once } = hall()
  for (let n = 0; n < 7; n++) tell(n, true)
  go(4)
  const before = once().length
  for (let n = 0; n < 7; n++) tell(n, false)
  go(2)
  assert.equal(once().length - before, 3)
})

test('a note rings and dies away, and a lit wall is then silent, for as long as anybody stands there', () => {
  const { go, tell, played, once } = hall()
  tell(0, true)
  tell(4, true)
  go(12)
  const lasts = Math.max(...PAIRS.note.map(([, length]) => length)),
    heard = played.length
  assert.ok(lasts < 7)
  assert.ok(once().every(p => p.at + p.cue[1] < 1.5 + lasts))
  go(120)
  assert.equal(played.length, heard, 'nothing more')
  assert.ok(
    played.every(p => !p.loop),
    'and nothing that goes on',
  )
})

test('a whole wall gathers and blooms with the light, in place of the chime, and the door sinks under it', () => {
  const { sim, audio, wall, go, once, tell, played } = hall(4)
  for (let n = 0; n < 7; n++) tell(n, true)
  go(4)
  const t = sim.time,
    from = played.length,
    find = (cue: Cue) =>
      once()
        .slice(-20)
        .filter(p => Math.abs(p.cue[0] + p.cue[1] - cue[0] - cue[1]) < 1e-6)
  sim.terrain.solve([wall.key])
  wall.solvedAt = t
  for (const f of sim.puzzles.listeners) f({ type: 'solved', wall })
  assert.ok(audio.whole(sim, wall.at))
  assert.equal(played.length, from, 'no chime')
  go(5)
  for (const [cue, lands] of [
    [SOLVED.gather, LANDS.gather],
    [SOLVED.bloom, LANDS.bloom],
  ] as const) {
    const [p, ...more] = find(cue)
    assert.equal(more.length, 0)
    near(p.at + p.cue[1] - (cue[1] - lands), t + BURST)
  }
  go(CALM + 10)
  const over = played.length
  assert.ok(
    once().every(p => p.at + p.cue[1] < sim.time),
    'all of it is over',
  )
  go(60)
  assert.equal(played.length, over, 'and nothing follows')
  assert.ok(played.every(p => !p.loop))
  // Long after, another puzzle's chime is a chime.
  audio.whole(sim, wall.at)
  assert.deepEqual(played.at(-1)!.cue, TEMPLE.whole)
})

test('after a pause the finale goes on from where the light is, and one missed is not made up for', () => {
  const { sim, audio, wall, go, once } = hall()
  const solve = () => {
    sim.terrain.solve([wall.key], true)
    wall.solvedAt = sim.time
    for (const f of sim.puzzles.listeners) f({ type: 'solved', wall })
  }
  solve()
  go(5)
  audio.stop()
  const before = once().length
  go(0.1)
  assert.equal(once().length, before + 1)
  near(once().at(-1)!.cue[0], SOLVED.bloom[0] + LANDS.bloom + 5.05 - BURST, 0.06)
  // Sound is off all through, and on again at the end.
  audio.stop()
  go(30)
  const quiet = once().length
  solve()
  sim.time += 6
  go(3)
  assert.equal(once().length, quiet)
})

test('without recordings, far away and for what was there already, there is nothing', () => {
  const none = hall(4, false)
  none.tell(1, true)
  none.go(3)
  assert.equal(none.played.length, 0)
  none.wall.solvedAt = none.sim.time
  none.sim.terrain.solve([none.wall.key], true)
  assert.equal(none.audio.whole(none.sim, none.wall.at), false, 'so that the game plays its plain chord')

  const far = hall(400)
  far.go(1)
  assert.equal(far.asked.size, 0)

  const late = hall()
  late.wall.pairs[3].way = [1, 2, 3]
  late.sim.terrain.solve([late.wall.key], true)
  late.go(3)
  assert.equal(late.played.length, 0)
})

test('built for real, the wall is heard once for each pair and once for the whole, and never on a load', () => {
  const { sim, audio, wall, once } = hall(),
    spec = wall.spec as PairsSpec,
    put = wallOf(spec, ...(sim.terrain.offshore.map(o => [o.x, o.z])[0] as [number, number])),
    stones = spec.stones.join('')
  stock(sim)
  sim.step()
  audio.frame(sim, false)
  assert.equal(once().length, 0)
  let events = 0
  sim.puzzles.listeners.push(() => events++)
  const fitted = fittedOf(spec)
  ;[...spec.solution.join('')].forEach((letter, n) => {
    if (stones[n] !== '.') return
    const pos = new Vector3().copy(put.spot(...(middleOf(spec, n).slice(0, 2) as [number, number]), 0.14)),
      { id, turn } = fitted.get(n)!
    assert.ok(
      sim.build.place(id, colorIndex(spec.key[letter]), { pos, quat: put.quat.clone().multiply(quarters(turn)) }, null),
    )
    sim.step()
    audio.frame(sim, false)
  })
  assert.equal(events, 8)
  assert.ok(wall.solved)
  for (let i = 0; i < 100; i++) {
    sim.time += 0.05
    audio.frame(sim, false)
  }
  const heard = (c: Cue) => once().filter(p => Math.abs(p.cue[0] + p.cue[1] - c[0] - c[1]) < 1e-6).length
  for (const cue of [...PAIRS.rise, ...PAIRS.note, SOLVED.gather, SOLVED.bloom]) assert.equal(heard(cue), 1)
  for (const cue of PAIRS.sigh) assert.equal(heard(cue), 0)
})
