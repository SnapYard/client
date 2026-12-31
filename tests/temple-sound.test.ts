// What is heard in the temple: which line Sahra says at each turn, and when the door is heard. Not the sound itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Cue, Recordings } from '../src/audio/recordings.ts'
import { DoorWatch, nearness } from '../src/audio/temple.ts'
import { SAHRA, TEMPLE } from '../src/audio/temple-cuts.ts'
import { FINN } from '../src/audio/tide-cuts.ts'
import { Calling, lineOf, Voices, voicesNear } from '../src/audio/voices.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Resident } from '../src/core/people.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { OPENING } from '../src/core/terrain/doors.ts'
import { run } from './help.ts'

await RAPIER.init()
const KEY = 'sunstone-temple/sun-wall',
  FILE = 'priestess-sahra.mp3',
  sahra = DESTINATIONS.find(d => d.id === 'sunstone-temple')!.people![0]

test('Sahra is heard at each turn, and Finn keeps his lines', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    [o] = sim.terrain.offshore,
    { quest, spec } = new Resident(o, sahra, undefined, k => sim.puzzles.of(k)),
    now = () => lineOf(spec.voice, quest!.state)
  sim.step()
  assert.deepEqual(now(), { file: FILE, cue: SAHRA.offer })
  assert.ok(quest!.accept())
  for (const line of ['taken', 'stuck', 'call'] as const)
    assert.deepEqual(lineOf(spec.voice, line), { file: FILE, cue: SAHRA[line] })
  assert.deepEqual(now(), { file: FILE, cue: SAHRA.helping })
  sim.terrain.solve([KEY])
  sim.step()
  assert.deepEqual(now(), { file: FILE, cue: SAHRA.ready })
  assert.ok(quest!.collect())
  assert.deepEqual(now(), { file: FILE, cue: SAHRA.greet })

  const finn = (['offer', 'taken', 'helping', 'ready', 'done'] as const).map(l => lineOf('captain-finn', l)!.cue)
  assert.deepEqual(finn, [FINN.ahoy, FINN.castOff, FINN.reminder, FINN.thanks, FINN.greet])
  for (const nobody of [undefined, 'somebody', 'constructor']) assert.equal(lineOf(nobody, 'offer'), undefined)
  // Fetched on the way there, not at home.
  assert.deepEqual(voicesNear([o], { x: o.x + 150, z: o.z }), [FILE])
  assert.deepEqual(voicesNear([o], { x: 0, z: 0 }), [])
})

test('whoever solved the wall is called back once, when the bloom is over, and nobody in a world that was solved already', () => {
  const pairs = [{}] as never,
    /** Seconds after it is solved that the call comes, or nothing. */
    call = (wall: { solved: boolean; solvedAt: number; pairs: never }, wanted = (_: number) => true, busy = wanted) => {
      const c = new Calling(),
        at: number[] = []
      assert.equal(c.now(100, true, false), false, 'nothing was solved')
      c.solved(wall)
      for (let t = 0; t < 60; t += 0.1) if (c.now(100 + t, wanted(t), busy !== wanted && busy(t))) at.push(t)
      return at
    }
  const wall = { solved: true, solvedAt: 100, pairs },
    [at, ...more] = call(wall)
  assert.equal(more.length, 0)
  assert.ok(at > BURST + OPENING + 2 && at < 12, 'the door is down')
  assert.ok(call({ ...wall, pairs: [] as never })[0] < 4, 'a plain wall has no bloom')
  // Its time is long ago in a world that was loaded, or that a guest came into.
  assert.deepEqual(call({ ...wall, solvedAt: -1e9 }), [])
  assert.deepEqual(call({ ...wall, solved: false }), [])
  assert.deepEqual(
    call(wall, t => t < 5),
    [],
    'thanked already, or gone',
  )
  // Another line is let finish, and one that never ends is not waited for.
  const after = call(
    wall,
    () => true,
    t => t < 13,
  )
  assert.equal(after.length, 1)
  assert.ok(after[0] >= 13)
  assert.deepEqual(
    call(
      wall,
      () => true,
      () => true,
    ),
    [],
  )
})

test('she calls from where she stands, and says the rest to your face', () => {
  const played: { cue: Cue; gain: { value: number }; to: unknown[] }[] = [],
    param = (value: number) => ({
      value,
      setTargetAtTime(v: number) {
        this.value = v
      },
    }),
    side = { pan: param(0), connect() {} },
    out = {},
    echo = {},
    from = {
      out,
      echo,
      ctx: { currentTime: 0, createStereoPanner: () => side },
      get: () => ({}),
      load() {},
      play(_: unknown, cue: Cue, g: number) {
        const p = { cue, gain: param(g), to: [out, echo] as unknown[] }
        played.push(p)
        const node = {
          gain: p.gain,
          disconnect: () => (p.to = []),
          connect: (n: unknown) => (p.to.push(n), n),
        }
        return { s: { stop() {} }, g: node }
      },
    } as unknown as Recordings,
    voices = new Voices(from),
    hear = (x: number, yaw: number) => {
      voices.frame([], { x: 0, y: 0, z: 0 }, yaw)
      return [played.at(-1)!.gain.value, side.pan.value * Math.sign(x)]
    }
  voices.say('priestess-sahra', 'ready')
  assert.deepEqual([played[0].gain.value, played[0].to], [1.6, [out, echo]])
  voices.say('priestess-sahra', 'call', { x: 10, y: 0, z: 0 })
  assert.equal(played[1].cue, SAHRA.call)
  assert.deepEqual(played[1].to, [side, echo])
  const [level, right] = hear(10, 0)
  assert.ok(level > 1 && level < 1.6 && right > 0.6)
  assert.ok(hear(10, Math.PI)[1] < -0.6, 'on the other side once you turn round')
})

test('the door is heard once, as it begins to sink, and not when it was open already', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    { terrain } = sim,
    watch = new DoorWatch()
  let heard: number[] = []
  const listen = (s: number) => run(sim, s, () => heard.push(...watch.begun(terrain.doors).map(d => d.open)))
  listen(0.5)
  assert.deepEqual(heard, [])
  terrain.solve([KEY])
  listen(BURST + OPENING + 1)
  assert.equal(heard.length, 1)
  assert.ok(heard[0] < 0.01, 'from its first movement')
  assert.equal(terrain.doors[0].open, 1)

  // As a save is loaded, or as somebody joins later.
  heard = []
  terrain.solve([], true)
  listen(0.1)
  terrain.solve([KEY], true)
  listen(1)
  assert.deepEqual(heard, [])
  assert.deepEqual(new DoorWatch().begun(terrain.doors), [])

  // Shut again by starting over, it can be heard again. After a pause half way it is picked up from there.
  terrain.solve([], true)
  listen(0.1)
  terrain.solve([KEY])
  listen(BURST + OPENING / 2)
  watch.forget()
  listen(OPENING)
  assert.equal(heard.length, 2)
  assert.ok(Math.abs(heard[1] - 0.5) < 0.02)
})

test('a door that shuts is not heard as one that sinks, and one that turns back is', () => {
  const watch = new DoorWatch(),
    look = (open: number) => watch.begun([{ key: 'a', open }]).length,
    falling = (open: number) => watch.falling({ key: 'a', open })
  assert.deepEqual([1, 0.9, 0.5].map(look), [0, 0, 0])
  assert.ok(!falling(0.5))
  // A step is not taken for every picture.
  assert.deepEqual([0.6, 0.6, 0.7].map(look), [1, 0, 0])
  assert.ok(falling(0.7))
  assert.equal(look(0.65), 0)
  assert.ok(!falling(0.65))
  assert.deepEqual([0.8, 1, 1].map(look), [1, 0, 0])
  assert.ok(falling(1), 'its last thud is let ring')
})

test('the door is quieter with distance, and its sound outlasts it', () => {
  const at = (x: number) => nearness({ x, y: 0, z: 0 }, { x: 0, y: 0, z: 0 })
  assert.equal(at(0), 1)
  assert.ok(at(5) > at(20) && at(20) > at(50) && at(50) > 0)
  assert.equal(at(60), 0)
  assert.equal(at(300), 0)
  assert.ok(TEMPLE.door[1] > OPENING && TEMPLE.door[1] < OPENING + 2)
})
