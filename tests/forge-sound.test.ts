// What is heard in the Cinder Forge: its rooms, its gate, Forgemaster Odell and the engine of a steamship. Not the sound itself:
// `node audio/measure.mjs --cuts forge` measures that, where the recordings are.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { DOCK, ENGINE, FULL, GATE, HALL, MOLDS, ODELL, SINKS, STEAM, WHOLE } from '../src/audio/forge-cuts.ts'
import type { Cue, Recordings } from '../src/audio/recordings.ts'
import { Breathing, SteamAudio, steamLevels, steams } from '../src/audio/steam.ts'
import { doorSound, TempleAudio } from '../src/audio/temple.ts'
import { Calling, lineOf } from '../src/audio/voices.ts'
import { WANTED } from '../src/audio/wanted.ts'
import { PARTS } from '../src/core/catalog.ts'
import { checkDestination, DESTINATIONS } from '../src/core/destination.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { SPREAD } from '../src/render/world/molds/timing.ts'
import { linesOf, RECORDED, unknownSounds } from './sounds.ts'

await RAPIER.init()
const volcano = DESTINATIONS.find(d => d.id === 'volcano-island')!

/** Recordings that only say what was asked of them. */
function listener(there = true) {
  const played: { cue: Cue; rate: number; loop: boolean; level: () => number; to: unknown[] }[] = [],
    param = (value: number) => ({
      value,
      setTargetAtTime(v: number) {
        this.value = v
      },
    }),
    ctx = { currentTime: 100 },
    out = {},
    from = {
      ctx,
      out,
      load() {},
      get: () => (there ? {} : undefined),
      play(_: unknown, cue: Cue, gain: number, rate = 1, loop = false) {
        const g = param(gain),
          p = { cue, rate, loop, level: () => g.value, to: [out, 'echo'] as unknown[] }
        played.push(p)
        return {
          s: { stop() {}, onended: null, playbackRate: param(rate) },
          g: { gain: g, disconnect: () => (p.to = []), connect: (n: unknown) => p.to.push(n) },
        }
      },
    } as unknown as Recordings
  return { played, ctx, out, from }
}

test('what somebody says is what is written', () => {
  for (const [land, who, file] of [
    ['volcano-island', 'forgemaster-odell', 'record_forge.py'],
    ['sunstone-temple', 'priestess-sahra', 'record_temple.py'],
  ]) {
    const person = DESTINATIONS.find(d => d.id === land)!.people!.find(p => p.voice === who)!,
      { offer, helping, stuck, ready, finished } = person.quest!,
      said = linesOf(file)
    assert.deepEqual(
      [said.offer, said.stuck, said.ready, said.greet],
      [offer, stuck, ready, person.greeting],
      `${who}: record these lines again, or take them out of VOICES`,
    )
    // What is left to do is a number that changes, so it is only written.
    assert.equal(said.helping, helping.replace(/ [^.]*\{left\}\.$/, ''), who)
    assert.ok(said.call.startsWith(finished), who)
    for (const line of ['offer', 'taken', 'helping', 'stuck', 'call', 'ready', 'done'] as const)
      assert.ok(lineOf(who, line), `${who} ${line}`)
  }
  assert.equal(Object.keys(ODELL).length, 7)
})

test('the cuts lie one after another, and each is where the game expects it', () => {
  for (const cuts of [ODELL, HALL, DOCK, WHOLE, GATE, STEAM, [...MOLDS.pour, ...MOLDS.note, ...MOLDS.cold]]) {
    let end = 0
    for (const [start, length] of Object.values(cuts) as Cue[]) {
      assert.ok(start >= end + 0.1 && length > 1)
      end = start + length
    }
  }
  // As long as coming into the temple, or longer: it is the same kind of moment.
  for (const [, length] of [HALL.enter, DOCK.reveal, WHOLE.whole]) assert.ok(length >= 12 && length < 15)
  for (const kind of [MOLDS.pour, MOLDS.note, MOLDS.cold]) assert.equal(kind.length, 9)
  assert.equal(FULL.pour, SPREAD, 'the metal is heard to arrive when it is seen to')
  assert.ok(FULL.run < BURST && FULL.whole < BURST)
})

test('every door and everything that goes on in a room has a recording, or is on the list of those that are wanted', () => {
  for (const d of DESTINATIONS) {
    assert.deepEqual(unknownSounds(d), [])
    // One that names no sound has that of stone on stone.
    for (const door of new Terrain(d.world).doors)
      assert.ok(
        RECORDED.door.includes(door.sound) || WANTED.some(w => w.for === 'door' && w.name === door.sound),
        door.key,
      )
  }
  for (const nobody of ['cave', 'constructor']) assert.equal(doorSound(nobody), undefined)
})

test('the gate takes as long as it sounds, and is not called over', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    [gate] = sim.terrain.doors,
    { played, from } = listener(),
    audio = new TempleAudio(from)
  assert.deepEqual([gate.sound, gate.seconds], ['iron-gate', SINKS])
  assert.ok(GATE.sinks[1] > SINKS + 1 && GATE.sinks[1] < SINKS + 4, 'and the water closes over it')
  sim.character.pos.set(gate.x + 8, 2, gate.z)
  audio.frame(sim, false)
  gate.open = 0.001
  audio.frame(sim, false)
  assert.equal(played.length, 1)
  assert.ok(Math.abs(played[0].cue[0] - GATE.sinks[0]) < 0.02 && played[0].rate === 1)
  // One that takes twice as long has the same sound, slower.
  audio.stop()
  gate.open = 0
  audio.frame(sim, false)
  gate.seconds = SINKS * 2
  gate.open = 0.5
  audio.frame(sim, false)
  assert.ok(Math.abs(played[1].cue[0] - GATE.sinks[0] - SINKS / 2) < 0.02 && played[1].rate === 0.5)

  const calls = (seconds?: number) => {
    const c = new Calling()
    c.solved({ solved: true, solvedAt: 0, pairs: [{}] as never }, seconds)
    for (let t = 0; t < 40; t += 0.1) if (c.now(t, true, false)) return t
    return Infinity
  }
  assert.ok(calls(SINKS) > BURST + SINKS + 0.9 && calls(SINKS) < BURST + SINKS + 1.2, 'as it has come to rest')
  assert.equal(calls(2), calls(), 'never sooner than for a stone door')
})

test('only an ironclad has an engine of steam, and nobody else hears a difference', () => {
  const hulls = PARTS.filter(d => steams([{ def: d }]))
  assert.ok(hulls.length >= 3 && hulls.every(d => d.id.startsWith('ironclad')), hulls.map(d => d.id).join())
  const sim = new Sim(RAPIER, new Terrain('island')),
    { played, from, ctx } = listener(),
    steam = new SteamAudio(from),
    craft = (marine: string) =>
      ({
        marine: [{ id: 7, def: { marine }, links: [{ group: { fixed: true } }] }],
        speed: 6,
        frameLink: { part: { id: 1 } },
      }) as never
  for (const m of [null, craft('motor'), craft('float')]) assert.equal(steam.frame(sim, m, false), false)
  assert.equal(played.length, 0)
  assert.equal(steam.frame(sim, craft('hull'), false), true)
  assert.deepEqual(
    played.map(p => [p.cue, p.loop]),
    [[STEAM.wash, true]],
    'out of the water her screws are silent',
  )
  // Once somebody else takes the wheel of something plain, she is let go of.
  steam.frame(sim, craft('motor'), false)
  assert.equal(played[0].level(), 0)
  // With no recordings she has the motor that every boat has, and the plain chord.
  const bare = new SteamAudio(listener(false).from)
  assert.deepEqual([bare.frame(sim, craft('hull'), false), bare.horn()], [false, false])
  // The horn is heard once, by itself, and with no echo but its own.
  assert.equal(steam.horn(), true)
  assert.equal(played.at(-1)!.cue, STEAM.horn)
  assert.deepEqual(played.at(-1)!.to, [from.out])
  assert.ok(steam.blowing)
  ctx.currentTime += 12
  assert.ok(!steam.blowing)
})

test('she breathes seldom at rest and quicker under way, without a jump', () => {
  const rest = steamLevels(0, 0, 1),
    half = steamLevels(0.5, 5, 1),
    whole = steamLevels(1, 11, 1)
  assert.equal(rest.wash, 0)
  assert.ok(rest.pace <= 0.25 && rest.pace < half.pace && half.pace < whole.pace && whole.pace < 0.8)
  assert.ok(whole.wash > half.wash)
  // Her engine is in the background: under way it is the sea at her bow that is heard.
  assert.ok(
    rest.breath < 0.3 && whole.breath < 0.35 && whole.wash > whole.breath * 1.5 && half.wash > half.breath * 0.7,
  )
  const dry = steamLevels(1, 0, 0)
  assert.deepEqual([dry.breath, dry.wash], [0, 0])
  let before = rest
  for (let k = 0.01; k <= 1; k += 0.01) {
    const now = steamLevels(k, k * 11, 1)
    for (const part of ['pace', 'breath', 'wash'] as const) assert.ok(Math.abs(now[part] - before[part]) < 0.05, part)
    before = now
  }
})

test('no two breaths of her engine that follow each other are the same, and none is late or in step', () => {
  assert.ok(ENGINE.breath.length >= 12)
  assert.ok(new Set(ENGINE.breath.map(([, length]) => length)).size >= 10, 'of many lengths')
  let seed = 5
  const engine = new Breathing(ENGINE.breath.length, () => (seed = (seed * 48271) % 2147483647) / 2147483647),
    sail = (from: number, seconds: number, pace: number) => {
      const all = []
      for (let t = from; t < from + seconds; t += 1 / 60) {
        const b = engine.next(t, pace)
        if (!b) continue
        assert.ok(b.at >= t && b.at < t + 0.3)
        all.push(b)
      }
      return all
    }
  let t = 10
  for (const pace of [0.25, 0.5, 0.75]) {
    const all = sail(t, 300, pace),
      gaps = all.slice(1).map((b, i) => b.at - all[i].at)
    assert.ok(Math.abs(all.length / 300 - pace) < 0.05, 'as many as the screws ask for')
    all.forEach((b, i) => assert.ok(!all.slice(Math.max(0, i - 6), i).some(o => o.n === b.n)))
    assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.05 / pace, 'uneven')
    assert.ok(all.every(b => b.gain > 0.65 && b.gain < 1.2 && b.rate > 0.94 && b.rate < 1.06))
    assert.equal(new Set(all.map(b => b.n)).size, ENGINE.breath.length, 'all of them are used')
    t += 300
  }
  // At rest the next is a long way off: opening up does not wait for it. A pause does not bring them all at once.
  sail(t, 5, 0.42)
  assert.ok(sail(t + 5, 1.2, 1.55)[0].at < t + 6.1)
  assert.ok(sail(t + 500, 1, 1.55).length <= 3)
})

test('the checker says when something is put outside its room, and how long a door may take', () => {
  const wrong = (f: (d: typeof volcano) => void) => {
    const d = structuredClone(volcano)
    f(d)
    return checkDestination(d).join('\n')
  }
  assert.equal(
    wrong(() => {}),
    '',
  )
  assert.match(
    wrong(d => (d.rooms![0].sources![0].at[0] = 40)),
    /the lava-fall at 40, 2, 9\.5 is not in the room forge-hall/,
  )
  assert.match(
    wrong(d => (d.doors![0].seconds = 0)),
    /doors\[0\]\.seconds/,
  )
})
