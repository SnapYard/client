// The game's sound with a stand-in for the browser's: what is joined to what, near the temple and far from it, with the
// recordings and without.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'

class Param {
  value = 0
  setTargetAtTime(v: number) {
    this.value = v
  }
  setValueAtTime(v: number) {
    this.value = v
  }
  exponentialRampToValueAtTime() {}
}
class Node {
  kind: string
  to = new Set<Node>()
  gain = new Param()
  frequency = new Param()
  pan = new Param()
  Q = new Param()
  playbackRate = new Param()
  buffer: unknown = null
  loop = false
  playing = false
  context?: unknown
  constructor(kind: string) {
    this.kind = kind
  }
  connect(n: Node) {
    this.to.add(n)
    return n
  }
  disconnect() {
    this.to.clear()
  }
  start() {
    this.playing = true
  }
  stop() {
    this.playing = false
  }
}
let made: Node[] = []
class Context {
  sampleRate = 8000
  currentTime = 0
  state = 'running'
  destination = new Node('speakers')
  resume = () => Promise.resolve()
  createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n), copyToChannel() {} })
  decodeAudioData = () => Promise.resolve({})
}
for (const kind of [
  'Gain',
  'BiquadFilter',
  'Convolver',
  'BufferSource',
  'Oscillator',
  'DynamicsCompressor',
  'StereoPanner',
])
  Object.assign(Context.prototype, {
    [`create${kind}`]() {
      const n = new Node(kind)
      n.context = this
      made.push(n)
      return n
    },
  })
const fetched: string[] = []
Object.assign(globalThis, {
  AudioContext: Context,
  document: { hidden: false, addEventListener() {} },
  fetch: (url: string) => {
    fetched.push(url.split('/').pop()!)
    return Promise.resolve({ ok: true, headers: new Headers(), arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) })
  },
})
// Only Vite knows where the page lies.
registerHooks({
  load(url, c, next) {
    const got = next(url, c)
    if (!url.endsWith('/src/asset.ts')) return got
    return { ...got, source: String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'") }
  },
})
await RAPIER.init()

const { Sim } = await import('../src/core/sim.ts'),
  { Terrain } = await import('../src/core/terrain.ts'),
  { entranceOf } = await import('../src/core/terrain/rooms.ts')
const quiet = { rpm: 0, load: 0, running: false, slip: 0, road: 0, jet: false, sea: 0, air: 0 },
  still = { entry: false, dip: 0 }

/** The whole of the sound, at a place given in meters in from the front door. */
async function listener() {
  Object.assign(globalThis, { __RECORDED__: [] })
  const { Sound } = await import('../src/audio.ts')
  made = []
  const sound = new Sound(),
    c = sound.start() as unknown as Context,
    sim = new Sim(RAPIER, new Terrain('desert')),
    o = sim.terrain.offshore[0]
  const go = (meters: number, x = 4.2) => {
    c.currentTime += 0.05
    sim.character.pos.set(o.x + x, 16.24, o.z + meters - 1.6)
    sound.tides!.frame(sim, null, still)
    sound.frame({ ...quiet, shelter: sound.tides!.shelter })
  }
  return { sound, sim, go }
}
const kinds = (kind: string) => made.filter(n => n.kind === kind)

test('far from any temple nothing is made for it, and nothing is changed', async () => {
  const { sound, go } = await listener(),
    before = made.length
  for (let i = 0; i < 5; i++) go(-300 - i)
  assert.equal(made.length, before)
  assert.equal(sound.tides!.echo, undefined)
  assert.equal(sound.tides!.shelter.wind, 1)
})

test('a footstep rings in the hall and not outside, a button never does, and all of it goes when you leave', async () => {
  const { sound, go } = await listener()
  const rings = (f: () => void) => {
    const n = made.length
    f()
    return made.slice(n).some(m => m.to.has(sound.tides!.echo as unknown as Node))
  }
  go(-20)
  assert.equal(kinds('Convolver').length, 1)
  assert.equal((sound.tides!.echo as unknown as Node).gain.value, 0, 'nothing is sent there outside')
  for (const m of [-2, 1, 4, 8, 12]) go(m)
  assert.ok((sound.tides!.echo as unknown as Node).gain.value > 0.2)
  assert.ok(rings(() => sound.step()))
  assert.ok(!rings(() => sound.tick()) && !rings(() => sound.deny()))
  assert.equal(sound.tides!.shelter.music, 0)
  const wall = made.find(n => n.kind === 'BiquadFilter' && n.frequency.value < 1000 && n.to.size && n.Q.value === -3)
  assert.ok(wall, 'the wind is behind a wall')
  for (const m of [4, 1, -2, -30, -69, -75]) go(m)
  assert.equal(sound.tides!.echo, undefined)
  assert.equal(sound.tides!.shelter.wind, 1)
  assert.ok(!rings(() => sound.step()))
  assert.ok(kinds('Convolver').every(n => !n.to.size))
})

test('with no recordings the temple is silent, and nothing goes wrong', async () => {
  const { go } = await listener(),
    before = kinds('BufferSource').length
  for (let m = -20; m < 24; m++) go(m)
  assert.equal(kinds('BufferSource').length, before)
  assert.ok(!fetched.some(f => f.startsWith('stone')))
})

test('with them the hall plays its air and its fires and, once, the moment of coming in', async t => {
  const { Recordings } = await import('../src/audio/recordings.ts'),
    { RoomAudio } = await import('../src/audio/rooms.ts')
  const c = new Context(),
    from = new Recordings(c as unknown as AudioContext, c.destination as unknown as AudioNode),
    sim = new Sim(RAPIER, new Terrain('desert')),
    o = sim.terrain.offshore[0],
    room = new RoomAudio(from)
  t.mock.method(from, 'load', () => {})
  t.mock.method(from, 'get', () => ({}))
  made = []
  const go = (meters: number, x = 4.2) => {
      c.currentTime += 0.05
      sim.character.pos.set(o.x + x, 16.24, o.z + meters - 1.6)
      room.frame(sim, false)
    },
    playing = (loop: boolean) => kinds('BufferSource').filter(n => n.playing && n.loop === loop).length
  for (const m of [-60, -56, -52]) go(m)
  assert.equal(playing(true), 0, 'too far to hear')
  for (const m of [-15, -10, -5, -1]) go(m)
  assert.equal(playing(true), 1 + 4, 'the air, two fires by the porch and the first two inside')
  assert.equal(playing(false), 0)
  for (const m of [1, 4, 8, 4, 1, -1, 1, 4]) go(m)
  assert.equal(playing(false), 1)
  const [entry] = kinds('BufferSource').filter(n => !n.loop),
    [gain] = entry.to
  assert.ok(gain.gain.value > 0.8 && ![...gain.to].includes(from.echo as unknown as Node), 'it has its own room')
  sim.terrain.solve(['sunstone-temple/sun-wall'], true)
  for (const m of [8, 12, 16, 20, 24]) go(m, -2.1)
  for (const m of [27, 30, 27, 24, 27]) go(m, -2.1)
  assert.equal(playing(false), 2, 'and the vault has one')
  // What has faded away is let go of at the next look.
  go(27, -2.1)
  const inside = playing(true)
  // The air, and each fire that can be heard from there by itself, some to the left and some to the right.
  assert.ok(inside >= 1 + 2 && inside <= 1 + 8, `${inside}`)
  const sides = kinds('StereoPanner').map(n => n.pan.value)
  assert.ok(Math.min(...sides) < 0 && Math.max(...sides) > 0)
  room.stop()
  assert.equal(playing(true), 0)
  go(27, -2.1)
  assert.equal(playing(true), inside, 'after a pause it goes on')
  assert.equal(playing(false), 2)
  const stops = t.mock.method(entry, 'stop')
  go(-300)
  assert.equal(playing(true) + playing(false), 0)
  // Told to end once. Told again at every look, each time a little later, it would never get there.
  for (let i = 0; i < 5; i++) go(-300)
  assert.equal(stops.mock.callCount(), 1)
})

test('a vault whose treasure has been taken is silent: no moment of coming in, and no sound of its own', async t => {
  const { Recordings } = await import('../src/audio/recordings.ts'),
    { RoomAudio } = await import('../src/audio/rooms.ts')
  /** Walks through the hall into the vault and stands there for a minute: what was begun at first, in all, and what goes on. */
  const visit = (emptied?: ReadonlySet<string>) => {
    const c = new Context(),
      from = new Recordings(c as unknown as AudioContext, c.destination as unknown as AudioNode),
      sim = new Sim(RAPIER, new Terrain('desert')),
      o = sim.terrain.offshore[0],
      room = new RoomAudio(from, () => 0.5)
    t.mock.method(from, 'load', () => {})
    t.mock.method(from, 'get', () => ({}))
    made = []
    sim.terrain.solve(['sunstone-temple/sun-wall'], true)
    const go = (meters: number, x = 4.2) => {
      c.currentTime += 0.05
      sim.character.pos.set(o.x + x, 16.24, o.z + meters - 1.6)
      room.frame(sim, false, 0, false, emptied)
    }
    for (const m of [-15, -10, -5, -1, 1, 4, 8]) go(m)
    for (const m of [8, 12, 16, 20, 24]) go(m, -2.1)
    for (const m of [27, 30, 27, 24, 27, 27]) go(m, -2.1)
    const singles = () => kinds('BufferSource').filter(n => !n.loop),
      once = singles().length,
      end = () => singles().forEach(n => (n as unknown as { onended?: () => void }).onended?.())
    end()
    for (let i = 0; i < 1200; i++) {
      go(27, -2.1)
      end()
    }
    return { once, later: singles().length - once, on: kinds('BufferSource').filter(n => n.loop && n.playing).length }
  }
  const full = visit(),
    bare = visit(new Set(['sunstone-temple/vault'])),
    other = visit(new Set(['sunstone-temple/hall']))
  assert.equal(full.once, 2, 'the hall and the vault each have their moment')
  assert.equal(bare.once, 1, 'only the hall has')
  assert.ok(full.later >= 2 && full.later <= 6, `glass is touched now and then: ${full.later}`)
  assert.equal(bare.later, 0, 'and what the treasure sounded like is gone')
  assert.equal(bare.on, full.on, 'the air and the fires are the room’s own, and stay')
  // The hall is no treasure: it sounds the same whatever has been taken from it.
  assert.deepEqual(other, full)
})

test('the dock has her moment while the ship lies there. Once she is taken it is a cave with the sea in it, and nothing more', async t => {
  const { Recordings } = await import('../src/audio/recordings.ts'),
    { RoomAudio } = await import('../src/audio/rooms.ts'),
    { DOCK } = await import('../src/audio/forge-cuts.ts')
  const visit = (emptied?: ReadonlySet<string>) => {
    const c = new Context(),
      from = new Recordings(c as unknown as AudioContext, c.destination as unknown as AudioNode),
      sim = new Sim(RAPIER, new Terrain('island')),
      o = sim.terrain.offshore.find(l => l.spec.id === 'volcano-island')!,
      room = new RoomAudio(from, () => 0.5),
      begun: { cue: readonly [number, number]; loop: boolean }[] = [],
      play = from.play.bind(from)
    t.mock.method(from, 'load', () => {})
    t.mock.method(from, 'get', () => ({}))
    t.mock.method(from, 'play', (...a: Parameters<typeof play>) => {
      begun.push({ cue: a[1], loop: !!a[4] })
      return play(...a)
    })
    made = []
    sim.terrain.solve(['volcano-island/casting-floor'], true)
    const go = (x: number) => {
      c.currentTime += 0.05
      sim.character.pos.set(o.x + x, 1.6, o.z - 6)
      room.frame(sim, false, 0, false, emptied)
      for (const n of kinds('BufferSource')) if (!n.loop) (n as unknown as { onended?: () => void }).onended?.()
    }
    for (let x = 95; x > 50; x -= 1) go(x)
    for (let i = 0; i < 6000; i++) go(50)
    return (cue: readonly [number, number]) => begun.filter(b => b.cue === cue).length
  }
  const there = visit(),
    taken = visit(new Set(['volcano-island/forge-dock']))
  assert.equal(there(DOCK.reveal), 1, 'once a visit')
  assert.ok(there(DOCK.creak1) + there(DOCK.creak2) >= 1)
  assert.deepEqual([DOCK.reveal, DOCK.creak1, DOCK.creak2].map(taken), [0, 0, 0])
  assert.ok(taken(DOCK.drip1) + taken(DOCK.drip2) + taken(DOCK.drip3) >= 2, 'it still drips')
  assert.ok(taken(DOCK.cave) === 1 && taken(DOCK.hull) === 2, 'and has its air and its water')
})

test('the whale cannot ring the medal chime from an older sea recording', async t => {
  Object.assign(globalThis, { __RECORDED__: [] })
  const { Recordings } = await import('../src/audio/recordings.ts')
  const { Sound } = await import('../src/audio.ts')
  const { humpback } = await import('../src/core/terrain/sites.ts')
  const sea = { duration: 60.82 }
  t.mock.method(Recordings.prototype, 'get', (file: string) =>
    file === 'tides.mp3' ? (sea as AudioBuffer) : undefined,
  )
  const sound = new Sound()
  sound.start()
  const sim = new Sim(RAPIER, new Terrain('island'))
  const whale = humpback(...sim.terrain.crossing!, 13)
  sim.character.pos.set(whale.x, 1, whale.z)
  const frame = (time: number, yaw = 0) => {
    sim.time = time
    sound.tides!.frame(sim, null, still, yaw)
  }
  frame(12.9)
  assert.equal(sound.tides!.effect('breach'), false, 'the short file has a prize at the splash offset')
  sea.duration = 65.47
  const calls = t.mock.method(sound.tides!, 'effect')
  frame(13)
  frame(13.22)
  frame(13.36)
  assert.deepEqual(
    calls.mock.calls.map(c => c.arguments[0]),
    ['breach'],
    'one splash at head entry',
  )
  calls.mock.resetCalls()
  sea.duration = 77.75
  for (let i = 0; i <= 210; i++) frame(72 + i / 10)
  assert.deepEqual(
    calls.mock.calls.map(c => c.arguments[0]),
    ['spout', 'surge', 'dive', 'flukes'],
  )
  calls.mock.resetCalls()
  const spout = humpback(...sim.terrain.crossing!, 3.76)
  sim.character.pos.set(spout.x - 20, 1, spout.z)
  frame(147.7)
  frame(147.8)
  const side = calls.mock.calls[0].arguments[3]
  assert.ok(side && side.pan.value > 0.5, 'spout on the right')
  frame(147.9, Math.PI)
  assert.ok(side.pan.value < -0.5, 'the same breath moves to the left as the camera turns')
  calls.mock.resetCalls()
  sim.character.pos.set(0, 2, 0)
  for (let i = 0; i <= 210; i++) frame(216 + i / 10)
  assert.equal(calls.mock.callCount(), 0, 'quiet out of earshot')
})

test('the inland meadow has no sea or gulls, the shore fades in by distance and the forge shuts both out', async t => {
  Object.assign(globalThis, { __RECORDED__: [] })
  const { Recordings } = await import('../src/audio/recordings.ts')
  const { Sound } = await import('../src/audio.ts')
  const { TIDES } = await import('../src/audio/tide-cuts.ts')
  const coastal = {} as AudioBuffer,
    marine = {} as AudioBuffer
  const asked = new Set<string>()
  let loaded = false
  t.mock.method(Recordings.prototype, 'load', (file: string) => {
    asked.add(file)
  })
  t.mock.method(Recordings.prototype, 'get', (file: string) =>
    file === 'sunny-shore.m4a' && loaded ? coastal : file === 'tides.mp3' ? marine : undefined,
  )
  made = []
  const sound = new Sound(),
    c = sound.start() as unknown as Context,
    sim = new Sim(RAPIER, new Terrain('island')),
    o = sim.terrain.offshore.find(l => l.spec.id === 'volcano-island')!
  const walk = (x: number, z: number, air = 0) => {
    sim.character.pos.set(x, 1.6, z)
    for (let i = 0; i < 3; i++) {
      c.currentTime += 0.05
      sound.tides!.frame(sim, null, still)
      sound.frame({ ...quiet, air, shelter: sound.tides!.shelter })
    }
  }
  const tracks = () => kinds('BufferSource').filter(n => n.playing && n.loop)
  const bed = () => tracks().filter(n => n.buffer === coastal)
  const surf = () =>
    tracks().find(n => n.buffer === marine && (n as unknown as AudioBufferSourceNode).loopStart === TIDES.surf[0])
  const wind = kinds('BiquadFilter').find(n => n.frequency.value === 420)!
  const gain = () => [...wind.to][0].gain.value
  // Walk a line to the east shore. The old wind and waves are fallbacks
  // for a copy without the optional recording.
  let edge = 150
  while (edge < 265 && sim.terrain.offshoreAt(edge, 0) < 0) edge++
  walk(edge, 0)
  assert.ok(asked.has('sunny-shore.m4a'))
  assert.ok(surf() && gain() > 0)
  loaded = true
  const calls = () => kinds('BufferSource').filter(n => n.buffer === coastal && !n.loop && n.playing)
  c.currentTime += 80
  walk(0, 0)
  assert.equal(calls().length, 0, 'a gull cannot start in the yard')
  assert.equal(surf(), undefined)
  assert.equal(gain(), 0)
  const breeze = bed()[0]
  assert.equal(bed().length, 1)
  walk(edge - 51, 0)
  assert.deepEqual(bed(), [breeze], 'no surf more than 50 meters inland')
  walk(edge - 39, 0)
  assert.equal(bed().length, 2, 'a distant swell, but no splashing yet')
  const swell = bed().find(n => n !== breeze)!
  const amount = () => [...swell.to][0].gain.value
  const quietSwell = amount()
  assert.ok(quietSwell > 0)
  walk(edge, 0)
  assert.ok(amount() > quietSwell * 3)
  assert.equal(bed().length, 3, 'the ripples join the swell at the beach')
  assert.equal(calls().length, 1)
  walk(0, 0)
  assert.deepEqual(bed(), [breeze])
  assert.equal([...calls()[0].to][0].gain.value, 0, 'a call in progress fades out inland')
  walk(0, 0, 20)
  assert.ok(gain() > 0, 'speed still raises the wind')
  walk(o.x + 70, o.z - 6)
  assert.equal(bed().length, 0, 'a closed room shuts out the meadow and the sea')
  walk(0, 0)
  sound.tides!.frame(null, null, still)
  assert.equal(bed().length, 0, 'leaving the island stops the recording')
})

test('the sea and the falls outside are shut out of the forge', async t => {
  const { Recordings } = await import('../src/audio/recordings.ts'),
    { TideAudio } = await import('../src/audio/tides.ts'),
    { TIDES } = await import('../src/audio/tide-cuts.ts')
  t.mock.method(Recordings.prototype, 'load', () => {})
  t.mock.method(Recordings.prototype, 'get', (file: string) => (file === 'sunny-shore.m4a' ? undefined : {}))
  const heard = (x: number, z: number) => {
    const c = new Context(),
      tides = new TideAudio(c as unknown as AudioContext, c.destination as unknown as AudioNode),
      sim = new Sim(RAPIER, new Terrain('island')),
      o = sim.terrain.offshore.find(l => l.spec.id === 'volcano-island')!
    made = []
    sim.character.pos.set(o.x + x, 1.6, o.z + z)
    for (let i = 0; i < 3; i++) {
      c.currentTime += 0.05
      tides.frame(sim, null, still)
    }
    return (['surf', 'falls', 'crater'] as const).filter(name =>
      kinds('BufferSource').some(
        n => n.playing && (n as unknown as { loopStart?: number }).loopStart === TIDES[name][0],
      ),
    )
  }
  assert.ok(heard(94, 1.5).includes('surf'), 'before the arch')
  assert.deepEqual(heard(70, -6), [], 'on the casting floor')
})

test('her moment sinks under a voice, and nobody calls while it is heard', async t => {
  const { Recordings } = await import('../src/audio/recordings.ts'),
    { RoomAudio } = await import('../src/audio/rooms.ts'),
    c = new Context(),
    from = new Recordings(c as unknown as AudioContext, c.destination as unknown as AudioNode),
    sim = new Sim(RAPIER, new Terrain('island')),
    o = sim.terrain.offshore.find(l => l.spec.id === 'volcano-island')!,
    room = new RoomAudio(from, () => 0.5)
  t.mock.method(from, 'load', () => {})
  t.mock.method(from, 'get', () => ({}))
  made = []
  sim.terrain.solve(['volcano-island/casting-floor'], true)
  const go = (x: number, speaking = false) => {
      c.currentTime += 0.05
      sim.character.pos.set(o.x + x, 1.6, o.z - 6)
      room.frame(sim, speaking)
    },
    level = () =>
      [
        ...kinds('BufferSource')
          .filter(n => !n.loop)
          .at(-1)!.to,
      ][0].gain.value
  for (let x = 95; x > 64; x -= 1) go(x)
  assert.ok(!room.grand, 'the hall may be spoken in')
  for (let x = 64; x > 50; x -= 1) go(x)
  assert.ok(room.grand)
  const full = level()
  go(50, true)
  assert.ok(level() < full * 0.35)
  go(50)
  assert.equal(level(), full)
  for (const n of kinds('BufferSource')) if (!n.loop) (n as unknown as { onended?: () => void }).onended?.()
  assert.ok(!room.grand)
})

test('at the main menu nothing of the island is heard, and a button still is', async () => {
  Object.assign(globalThis, { __RECORDED__: [] })
  const { Sound } = await import('../src/audio.ts')
  made = []
  const sound = new Sound()
  sound.start()
  // Two ways lead to the speakers: one for the island, and one for buttons.
  const squash = kinds('DynamicsCompressor')[0],
    [world, buttons] = made.filter(n => n.kind === 'Gain' && n.to.has(squash))
  assert.ok(world && buttons)
  const into = (f: () => void) => {
    const n = made.length
    f()
    const fresh = made.slice(n)
    return { world: fresh.some(m => m.to.has(world)), buttons: fresh.some(m => m.to.has(buttons)) }
  }
  // Every page begins at the main menu.
  assert.deepEqual([world.gain.value, buttons.gain.value], [0, 0.55])
  assert.deepEqual(
    into(() => sound.tick()),
    { world: false, buttons: true },
  )
  sound.away(false)
  assert.deepEqual([world.gain.value, buttons.gain.value], [0.55, 0.55])
  assert.deepEqual(
    into(() => sound.pull()),
    { world: true, buttons: false },
  )
  sound.away(true)
  assert.deepEqual([world.gain.value, buttons.gain.value], [0, 0.55])
  // Sound switched off and on again at the menu does not let the island back in.
  sound.mute(true)
  assert.deepEqual([world.gain.value, buttons.gain.value], [0, 0])
  sound.mute(false)
  assert.deepEqual([world.gain.value, buttons.gain.value], [0, 0.55])
  sound.away(false)
  assert.equal(world.gain.value, 0.55)
})

test('the recordings of a destination are let go of once it is far behind, and come again with it', async t => {
  const { RoomAudio } = await import('../src/audio/rooms.ts'),
    { Recordings } = await import('../src/audio/recordings.ts')
  Object.assign(globalThis, { __RECORDED__: ['forge-hall.mp3', 'forge-dock.mp3', 'hangar-hall.mp3', 'star-dome.mp3'] })
  t.after(() => Object.assign(globalThis, { __RECORDED__: [] }))
  const c = new Context(),
    from = new Recordings(c as unknown as AudioContext, c.destination as unknown as AudioNode),
    sim = new Sim(RAPIER, new Terrain('island')),
    room = new RoomAudio(from),
    { rooms } = sim.terrain,
    [forge, rock] = ['volcano-island', 'kestrel-rock'].map(place => entranceOf(rooms.find(r => r.place === place)!)),
    apart = Math.hypot(forge.x - rock.x, forge.z - rock.z)
  /** So many meters from the forge, on the side away from the rock. */
  const stand = async (meters: number, at = forge, away = rock) => {
      const k = meters / apart
      sim.character.pos.set(at.x + (at.x - away.x) * k, 1.6, at.z + (at.z - away.z) * k)
      c.currentTime += 0.05
      room.frame(sim, false)
      await new Promise(done => setTimeout(done, 20))
    },
    kept = () => ['forge-hall.mp3', 'forge-dock.mp3', 'hangar-hall.mp3', 'star-dome.mp3'].map(f => !!from.get(f))
  await stand(200)
  assert.deepEqual(kept(), [true, true, false, false], 'those of the forge, and none of the rock')
  await stand(300)
  assert.deepEqual(kept(), [true, true, false, false], 'a little further off they stay')
  await stand(420)
  assert.deepEqual(kept(), [false, false, false, false])
  await stand(200, rock, forge)
  assert.deepEqual(kept(), [false, false, true, true])
  await stand(200)
  assert.deepEqual(kept(), [true, true, false, false], 'and back again')
  // Gone before it had come: it is not kept either.
  await stand(420)
  void stand(200)
  await stand(420)
  assert.deepEqual(kept(), [false, false, false, false])
})
