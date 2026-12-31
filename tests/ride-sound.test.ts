// What a ride on a worm sounds like, with a stand-in for the browser's sound that works out how loud each thing is at any moment.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test, type TestContext } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { CRUISE } from '../src/core/worm-body.ts'
import { FLIGHT, type Perch } from '../src/core/rider.ts'

let now = 0
/** A level that is on its way to another, as the browser moves it. */
class Param {
  private from = 0
  private to = 0
  private since = 0
  private pace = 0
  get value() {
    return this.pace ? this.to + (this.from - this.to) * Math.exp(-(now - this.since) / this.pace) : this.to
  }
  set value(v: number) {
    this.to = v
    this.pace = 0
  }
  setTargetAtTime(v: number, _: number, pace: number) {
    this.from = this.value
    this.to = v
    this.since = now
    this.pace = pace
  }
  setValueAtTime(v: number) {
    this.value = v
  }
  exponentialRampToValueAtTime() {}
}
class Node {
  readonly kind: string
  to?: Node
  gain = new Param()
  frequency = new Param()
  pan = new Param()
  Q = new Param()
  playbackRate = new Param()
  buffer: { file?: string; duration?: number } | null = null
  loop = false
  loopStart = 0
  loopEnd = 0
  begins = Infinity
  ends = Infinity
  constructor(kind: string) {
    this.kind = kind
  }
  connect(n: Node) {
    this.to = n
    return n
  }
  disconnect() {
    this.to = undefined
  }
  start(at = 0) {
    this.begins = Math.max(now, at)
  }
  stop(at = 0) {
    this.ends = Math.max(now, at)
  }
}
let made: Node[] = []
class Context {
  sampleRate = 8000
  state = 'running'
  destination = new Node('speakers')
  get currentTime() {
    return now
  }
  resume = () => Promise.resolve()
  suspend = () => Promise.resolve()
  createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) })
  decodeAudioData = (b: ArrayBuffer) => Promise.resolve({ file: new TextDecoder().decode(b), duration: 0.4 })
}
for (const kind of ['Gain', 'BiquadFilter', 'BufferSource', 'Oscillator', 'DynamicsCompressor', 'StereoPanner'])
  Object.assign(Context.prototype, {
    [`create${kind}`]() {
      const n = new Node(kind)
      made.push(n)
      return n
    },
  })
const page = { hidden: false, addEventListener() {} },
  fetched: string[] = []
Object.assign(globalThis, {
  __RECORDED__: ['harpoon-thud.mp3', 'worm-rumble-ride.mp3'],
  AudioContext: Context,
  document: page,
  fetch: (url: string) => {
    const file = url.split('/').pop()!
    fetched.push(file)
    return Promise.resolve({
      ok: true,
      headers: new Headers(),
      arrayBuffer: () => Promise.resolve(new TextEncoder().encode(file).buffer),
    })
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
const { Sound } = await import('../src/audio.ts'),
  { RUMBLE, RUMBLE_LEVEL, rumbleLevel, THUD } = await import('../src/audio/ride.ts'),
  { follow, OVER } = await import('./following.ts')

const thuds = () => made.filter(n => n.buffer?.file === THUD),
  rolls = () => made.filter(n => n.buffer?.file === RUMBLE),
  /** How loud the rumble is now: every one that has not been stopped, together. */
  rumble = () => rolls().reduce((sum, s) => sum + (now < s.ends ? s.to!.gain.value : 0), 0)
const on = (since: number, speed = CRUISE, riding = true) => ({ since, riding, worm: { speed } }) as unknown as Perch

/** The game's sound, with its recordings here, on an island with worms. */
async function listener(t: TestContext) {
  made = []
  page.hidden = false
  t.after(() => (page.hidden = false))
  const sound = new Sound()
  sound.start()
  /** So many seconds of the same, in frames. */
  const go = (perch: Perch | null, seconds: number, playing = true) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      now += 1 / 60
      if (perch?.riding) perch.since += 1 / 60
      sound.ride(perch, playing)
    }
  }
  go(null, 0.1)
  await new Promise(r => setTimeout(r, 20))
  return { sound, go }
}

test('its recordings are fetched once somebody plays with the sound on, and not before', async () => {
  fetched.length = 0
  const sound = new Sound()
  sound.ride(null, true)
  sound.start()
  sound.ride(null, false)
  sound.muted = true
  sound.ride(on(1), true)
  assert.deepEqual(fetched, [])
  sound.muted = false
  sound.ride(null, true)
  sound.ride(null, true)
  await new Promise(r => setTimeout(r, 20))
  assert.deepEqual(fetched.toSorted(), [THUD, RUMBLE])
})

test('each harpoon is heard once as it bites, the left one first', async t => {
  const { go } = await listener(t),
    ride = on(0)
  go(ride, FLIGHT - 0.05)
  assert.equal(thuds().length, 0, 'not while they fly')
  go(ride, 0.1)
  const [left, right] = thuds()
  assert.equal(thuds().length, 2)
  assert.ok(right.begins > left.begins + 0.05 && right.begins < left.begins + 0.15)
  assert.ok(left.to!.to!.pan.value < 0 && right.to!.to!.pan.value > 0)
  assert.ok(right.to!.gain.value < left.to!.gain.value)
  go(ride, 5)
  assert.equal(thuds().length, 2, 'and never again on that ride')
  go(on(0, CRUISE, false), 0.2)
  go(on(0), 1)
  assert.equal(thuds().length, 4, 'the next ride has its own')
})

test('harpoons that do not bite are not heard to', async t => {
  const { sound, go } = await listener(t)
  go(on(0), 0.2)
  go(null, 1)
  assert.equal(thuds().length, 0, 'jumped off while they flew')
  go(on(0, CRUISE, false), 1)
  assert.equal(thuds().length, 0, 'only standing on it')
  sound.muted = true
  go(on(0), 1)
  sound.muted = false
  go(on(1), 1)
  assert.equal(thuds().length, 0, 'the sound came on when they had long bitten')
})

test('the rumble rises with the speed of the worm, never above its ceiling, and is nothing when it lies still', () => {
  for (let t = 0; t < 120; t += 0.7) {
    assert.equal(rumbleLevel(0, t), 0)
    let last = 0
    for (let v = 1; v <= CRUISE; v++) {
      const level = rumbleLevel(v, t)
      assert.ok(level > last && level <= RUMBLE_LEVEL)
      last = level
    }
    assert.ok(last > RUMBLE_LEVEL * 0.65, 'it only swells a little')
    assert.ok(rumbleLevel(CRUISE * 9, t) <= RUMBLE_LEVEL)
  }
})

test('the rumble comes in over a second and follows the worm', async t => {
  const { go } = await listener(t),
    ride = on(0)
  go(on(0, CRUISE, false), 2)
  assert.equal(rolls().length, 0, 'nothing for only standing on it')
  go(on(5, 0), 2)
  assert.equal(rolls().length, 0, 'nor on one that lies still')
  go(ride, 0.1)
  assert.ok(rumble() > 0 && rumble() < RUMBLE_LEVEL * 0.35, 'softly at first')
  go(ride, 1)
  assert.ok(rumble() > RUMBLE_LEVEL * 0.6)
  const [s] = rolls()
  assert.ok(s.loop && s.loopStart > 0.05 && s.loopEnd > s.loopStart + 7, 'around and around, clear of the padding')
  assert.equal(s.playbackRate.value, 1, 'never at another pitch')
  let before = rumble()
  for (let i = 0; i < 600; i++) {
    go(ride, 1 / 60)
    assert.ok(rumble() <= RUMBLE_LEVEL && Math.abs(rumble() - before) < 0.02)
    before = rumble()
  }
  ;(ride.worm as { speed: number }).speed = 0
  go(ride, 3)
  assert.ok(rumble() < 0.001, 'silent when it stops')
  ;(ride.worm as { speed: number }).speed = CRUISE
  go(ride, 2)
  assert.ok(rumble() > RUMBLE_LEVEL * 0.6, 'and back when it goes on')
  assert.equal(rolls().length, 1)
})

test('however a ride ends, half a second later there is nothing left of it', async t => {
  const { sound, go } = await listener(t)
  const ends: Record<string, () => void> = {
    'letting go of the ropes': () => go(on(0, CRUISE, false), 0.5),
    'jumping or falling off': () => go(null, 0.5),
    'the menu': () => go(on(9), 0.5, false),
    'the sound turned off': () => {
      sound.mute(true)
      go(on(9), 0.5)
      sound.mute(false)
    },
    'the tab hidden': () => {
      page.hidden = true
      go(on(9), 0.5)
      page.hidden = false
    },
    'one frame and then no more': () => {
      go(null, 1 / 60)
      now += 0.5
    },
  }
  for (const [how, end] of Object.entries(ends)) {
    go(on(1), 2)
    assert.ok(rumble() > RUMBLE_LEVEL * 0.6, `heard before ${how}`)
    end()
    assert.equal(rumble(), 0, how)
  }
  assert.equal(rolls().length, Object.keys(ends).length)
  assert.equal(thuds().length, 0)
})

test('a ride in the game: off a real worm, two harpoons and a rumble, and nothing for the giant eagle', async t => {
  const { sound, go } = await listener(t)
  const play = (f: ReturnType<typeof follow>, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      f.frame(1 / 60)
      now += 1 / 60
      sound.ride(f.c.perch, true)
    }
  }
  const f = follow(OVER.worm())
  for (let i = 0; i < 20 && !f.c.perch; i++) play(f, 0.5)
  assert.ok(f.c.perch)
  assert.deepEqual([thuds().length, rolls().length], [0, 0], 'landing on it is no ride')
  assert.ok(f.sim.worms.mount(f.c))
  play(f, 2)
  assert.deepEqual([thuds().length, rolls().length], [2, 1])
  assert.ok(rumble() > 0 && rumble() <= RUMBLE_LEVEL)
  f.sim.worms.release(f.c)
  play(f, 0.5)
  assert.equal(rumble(), 0)
  go(null, 0.1)

  const e = follow(OVER.eagle())
  for (let i = 0; i < 20 && !e.c.roost; i++) play(e, 0.5)
  assert.ok(e.c.roost && e.sim.eagles.mount(e.c))
  play(e, 2)
  assert.deepEqual([thuds().length, rolls().length], [2, 1])
})

test('the drum call swells on the correct side, breaks once, then clears without a ride', async t => {
  const { sound, go } = await listener(t),
    rise = { event: 'rise', level: 0.77, pan: 0.8 } as const
  sound.ride(null, false, rise)
  sound.ride(null, true, { ...rise, level: 0 })
  assert.equal(rolls().length, 0)
  sound.ride(null, true, rise)
  go(null, 0.9)
  const [s] = rolls()
  assert.ok(s && !s.loop && s.playbackRate.value < 1)
  assert.ok(s.to!.to!.pan.value > 0)
  sound.ride(null, true, { ...rise, event: 'break', pan: -0.6 })
  go(null, 4)
  assert.equal(rolls().length, 1)
  assert.equal(thuds().length, 1)
  assert.ok(thuds()[0].to!.to!.pan.value < 0)
  assert.ok(made.some(n => n.kind === 'Oscillator' && n.frequency.value < 125))
})
test('releasing between the two hits cancels the second', async t => {
  const { go } = await listener(t)
  go(on(0), FLIGHT + 0.02)
  const right = thuds()[1]
  assert.ok(right.begins > now)
  go(null, 0.02)
  assert.ok(right.ends < right.begins)
})
