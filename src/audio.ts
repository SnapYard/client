import { Arena, ARENA_FILE, type ArenaCue } from './audio/arena.ts'
import type { Field } from './core/football/field.ts'
import type { Perch } from './core/rider.ts'
import { StadiumAudio, type ReviewSound } from './audio/stadium.ts'
import { TideAudio } from './audio/tides.ts'
import * as effects from './audio/effects.ts'
import { EmoteAudio } from './audio/emotes.ts'
import { Forts } from './audio/forts.ts'
import type { Music } from './audio/music.ts'
import { recording } from './audio/recordings.ts'
import { type Emergence, RideAudio } from './audio/ride.ts'
import { COME, GO, HomewardAudio } from './audio/homeward.ts'
import { OUTDOORS, type Shelter } from './audio/room-levels.ts'

export { Music, songsOf } from './audio/music.ts'

/** The recordings that are here. They are kept apart from the source, so a copy of it may have none: see CREDITS.md. */
const RECORDED = new Set(__RECORDED__)
const ENGINE_GAIN = 10 ** (-3 / 20) // −3 dB for the motor alone

/** How loud everything is let out. */
const LOUD = 0.55

/** Workshop and arena recordings are optional. Vehicle sounds follow their revs in real time. */
export class Sound {
  emotes?: EmoteAudio
  tides?: TideAudio
  private stadium?: StadiumAudio
  private riding?: RideAudio
  private home?: HomewardAudio
  private ctx: AudioContext | null = null
  private early: AudioContext | null = null
  private out!: GainNode
  /** Buttons are heard at the main menu too, where nothing of the island is. */
  private ui!: GainNode
  /** At the main menu, which is where every page begins. */
  private gone = true
  private noise!: AudioBuffer
  private engine: {
    a: OscillatorNode
    b: OscillatorNode
    sub: OscillatorNode
    filter: BiquadFilterNode
    gain: GainNode
  } | null = null
  private loops: Record<string, { gain: GainNode; filter: BiquadFilterNode }> = {}
  private last = 0
  private placed: AudioBuffer | null = null
  muted = false
  /** Recorded places that play around and around, each as loud as `frame` says. */
  private readonly places: Record<string, GainNode> = {}
  private readonly loopsAt: string[]
  readonly forts: Forts | null
  private readonly arena: Arena | null
  /** `places` are the recordings of places that this island has. */
  constructor(places: string[] = [], contest = false, arena = false) {
    this.arena = arena && RECORDED.has(ARENA_FILE) ? new Arena() : null
    this.forts = contest ? new Forts() : null
    this.loopsAt = places.filter(p => RECORDED.has(`${p}.m4a`))
    document.addEventListener('visibilitychange', () => {
      if (this.ctx) void (document.hidden ? this.ctx.suspend() : this.ctx.resume())
    })
  }

  /** The first connection to the speakers holds everything up for a tenth of a second. Best made while loading; it stays silent until `start`. */
  prepare() {
    if (this.ctx || this.early) return
    try {
      this.early = new AudioContext()
    } catch (e) {
      console.warn('No sound yet', e)
    }
  }
  /** Null where the browser has no sound to give. The game goes on without. */
  start() {
    if (this.ctx) {
      // Refused while a phone call goes on. The next touch asks again.
      void this.ctx.resume().catch(() => {})
      return this.ctx
    }
    this.prepare()
    if (!this.early) return null
    const c = (this.ctx = this.early)
    void c.resume()
    const squash = c.createDynamicsCompressor()
    squash.connect(c.destination)
    this.out = c.createGain()
    this.out.gain.value = this.muted || this.gone ? 0 : LOUD
    this.out.connect(squash)
    this.ui = c.createGain()
    this.ui.gain.value = this.muted ? 0 : LOUD
    this.ui.connect(squash)
    this.emotes = new EmoteAudio(c, this.out)
    this.tides = new TideAudio(c, this.out)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    for (const [name, type, f, q] of [
      ['skid', 'bandpass', 1150, 3],
      ['roll', 'lowpass', 260, 0.6],
      ['wind', 'bandpass', 420, 0.5],
      ['jet', 'lowpass', 900, 0.8],
      ['sea', 'lowpass', 380, 0.3],
    ] as const) {
      const s = c.createBufferSource()
      s.buffer = this.noise
      s.loop = true
      s.playbackRate.value = 0.8 + Math.random() * 0.4
      const filter = c.createBiquadFilter()
      filter.type = type
      filter.frequency.value = f
      filter.Q.value = q
      const gain = c.createGain()
      gain.gain.value = 0
      s.connect(filter).connect(gain).connect(this.out)
      s.start()
      this.loops[name] = { gain, filter }
    }
    this.forts?.start(c, this.out, this.noise, RECORDED.has('forts.wav') ? 'forts.wav' : undefined)
    this.arena?.start(c, this.out, f => RECORDED.has(f))
    if (RECORDED.has('place.wav'))
      recording(c, 'place.wav')
        .then(b => {
          this.placed = b
        })
        .catch(e => console.warn('No placing sound', e))
    for (const name of this.loopsAt)
      recording(c, `${name}.m4a`)
        .then(b => {
          // audio/master.py makes 28 seconds that repeat, with a little more on the end.
          const s = c.createBufferSource(),
            g = (this.places[name] = c.createGain())
          s.buffer = b
          s.loop = true
          s.loopStart = 0.4
          s.loopEnd = 28.4
          g.gain.value = 0
          s.connect(g).connect((name === 'dunes' && this.wall) || this.out)
          s.start(0, 0.4)
        })
        .catch(e => console.warn('No sound of this place', e))
    const osc = (type: OscillatorType) => {
      const o = c.createOscillator()
      o.type = type
      o.start()
      return o
    }
    const a = osc('sawtooth'),
      b = osc('square'),
      sub = osc('triangle'),
      filter = c.createBiquadFilter(),
      gain = c.createGain()
    filter.type = 'lowpass'
    filter.Q.value = 1.2
    gain.gain.value = 0
    a.connect(filter)
    b.connect(filter)
    sub.connect(filter)
    filter.connect(gain).connect(this.out)
    this.engine = { a, b, sub, filter, gain }
    return c
  }
  /** Plays a recording made for the fights against the horde. False where there is none, for a plainer sound instead. */
  own(cue: ArenaCue, gain = 1) {
    return !!this.arena?.play(cue, gain)
  }
  football(s: Field | null, me = 0, tour = false, drives = 2, shot?: ReviewSound) {
    if (!this.live || this.muted || !s) return this.stadium?.frame(null, me, tour)
    this.stadium ??= new StadiumAudio(
      this.live,
      this.out,
      this.noise,
      RECORDED.has('football-stadium.mp3') ? 'football-stadium.mp3' : undefined,
    )
    this.stadium.frame(s, me, tour, drives, shot)
  }
  /** Where there are worms: where the player is on one, if anywhere, and whether they are playing. Its recordings are fetched once they are. */
  ride(perch: Perch | null, playing: boolean, event?: Emergence) {
    const c = playing && !this.muted ? this.live : null
    if (c) this.riding ??= new RideAudio(c, this.out, this)
    this.riding?.frame(c && perch, event, !!c)
  }
  /** Fetches the sounds of going back to the start, once somebody plays where that can be done. */
  prepareHomeward() {
    if (this.live && !this.muted) this.home ??= new HomewardAudio(this.live, this.out)
  }
  /** Somebody goes back to the start, or comes down there. `share` is how much of it is heard here. */
  homeward(what: 'go' | 'come', share: number) {
    if (this.live && !this.muted) this.home?.play(what === 'go' ? GO : COME, share)
  }
  mute(on: boolean) {
    this.muted = on
    if (!this.ctx) return
    this.ui.gain.setTargetAtTime(on ? 0 : LOUD, this.ctx.currentTime, 0.05)
    this.out.gain.setTargetAtTime(on || this.gone ? 0 : LOUD, this.ctx.currentTime, 0.05)
  }
  /** Leaving an island for the main menu, everything that sounds on it fades out: engines, steam, the sea. Back on it they are heard again. */
  away(on: boolean) {
    this.gone = on
    if (this.ctx) this.out.gain.setTargetAtTime(on || this.muted ? 0 : LOUD, this.ctx.currentTime, on ? 0.12 : 0.15)
  }
  private readonly heard = new Map<string, number>()
  /** Many of a kind in one moment would only be louder, so the first one speaks for them. */
  may(kind: string, gap: number) {
    const now = performance.now()
    if (now - (this.heard.get(kind) ?? -gap) < gap) return false
    this.heard.set(kind, now)
    return true
  }
  /** Where sounds go. Nowhere while the page is hidden, or the browser waits for a click: they would wait and all play at once after it. */
  callCompanion(fn: (context: AudioContext, output: GainNode) => void) {
    const c = this.live
    if (c && !this.muted && !this.gone) fn(c, this.out)
  }
  private get live() {
    return document.hidden || this.ctx?.state !== 'running' ? null : this.ctx
  }
  /**
   * A rush of air, or a knock if it is short: noise around `freq` hertz, the narrower the higher `q`, or all that is lower
   * (`lowpass`) or higher (`highpass`). It begins as loud as `volume`, at most 1, and dies away in `length` seconds. `delay` is how
   * many seconds from now it begins.
   */
  hit(freq: number, q: number, length: number, volume: number, type: BiquadFilterType = 'bandpass', delay = 0) {
    const c = this.live
    if (!c) return
    const t = c.currentTime + delay,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    s.buffer = this.noise
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    g.gain.setValueAtTime(volume, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    s.connect(f).connect(g)
    this.hear(g)
    s.start(t, Math.random())
    s.stop(t + length)
  }
  /** A tone that slides `from` one pitch `to` another, in hertz and never 0, and dies away as a `hit` does. */
  tone(from: number, to: number, length: number, volume: number, type: OscillatorType = 'sine', delay = 0) {
    const c = this.live
    if (!c) return
    const t = c.currentTime + delay,
      o = c.createOscillator(),
      g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(from, t)
    o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(volume, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g)
    this.hear(g)
    o.start(t)
    o.stop(t + length)
  }
  /** Buttons are not in the room with you, so they do not ring in it. */
  private button = false
  /** To the speakers, and to the room around you where there is a great one. */
  private hear(g: GainNode) {
    g.connect(this.button ? this.ui : this.out)
    const echo = this.button ? undefined : this.tides?.echo
    if (echo) g.connect(echo)
  }
  /** A piece snapping on: one gentle tick, a touch lower for bigger pieces and never twice at quite the same pitch. */
  snap(size: number, volume = 1, kind = 'snap') {
    const c = this.live,
      b = this.placed
    if (!c || !this.may(kind, 45)) return
    if (!b) {
      this.hit(1500, 1.2, 0.03, 0.12 * volume)
      return
    }
    const s = c.createBufferSource(),
      g = c.createGain()
    s.buffer = b
    s.playbackRate.value = 1.05 - Math.min(0.15, size * 0.005) + (Math.random() - 0.5) * 0.06
    g.gain.value = volume
    s.connect(g)
    this.hear(g)
    s.start()
  }

  // The sounds made in code are in audio/effects.ts, which says what each is like. A recording of the same thing comes first.
  deny() {
    if (this.forts) return this.forts.play('wait')
    if (this.own('deny')) return
    this.button = true
    effects.deny(this)
    this.button = false
  }
  tick() {
    if (!this.live || this.muted || this.stadium?.select() || this.own('tick')) return
    this.button = true
    effects.tick(this)
    this.button = false
  }
  flap() {
    if (!this.own('cloth')) effects.flap(this)
  }
  step() {
    if (this.forts) return this.forts.play('step')
    if (!this.own('step')) effects.step(this)
  }
  impact(impulse: number) {
    const now = performance.now()
    if (now - this.last < 55) return
    this.last = now
    if (this.forts) return this.forts.play('land', Math.min(1, impulse / 620))
    if (!this.own('land', Math.min(1, impulse / 700))) effects.impact(this, Math.min(1, impulse / 5000))
  }
  pull() {
    effects.pull(this)
  }
  pop() {
    effects.pop(this)
  }
  crack() {
    effects.crack(this)
  }
  hiss() {
    effects.hiss(this)
  }
  hum(on: boolean) {
    effects.hum(this, on)
  }
  drum(v: number) {
    effects.drum(this, v)
  }
  harpoons() {
    effects.harpoons(this)
  }
  bell(n: number, later?: number) {
    effects.bell(this, n, later)
  }
  swing(heavy?: boolean, v?: number) {
    effects.swing(this, heavy, v)
  }
  thud(big: number, v?: number) {
    effects.thud(this, big, v)
  }
  clang(v?: number) {
    effects.clang(this, v)
  }
  twang(v?: number) {
    effects.twang(this, v)
  }
  bolt(v?: number) {
    effects.bolt(this, v)
  }
  boom(size: number, v?: number) {
    effects.boom(this, size, v)
  }
  roar(v?: number) {
    effects.roar(this, v)
  }
  scatter(v?: number) {
    effects.scatter(this, v)
  }
  chord(up: boolean) {
    effects.chord(this, up)
  }
  horn() {
    effects.horn(this)
  }
  frame(s: {
    rpm: number
    load: number
    running: boolean
    slip: number
    road: number
    jet: boolean
    sea: number
    air: number
    oasis?: number
    shelter?: Shelter
  }) {
    const c = this.ctx,
      e = this.engine
    if (!c || !e) return
    const t = c.currentTime,
      set = (p: AudioParam, v: number, k = 0.04) => p.setTargetAtTime(v, t, k),
      f = s.rpm / 60,
      { wind, muffle } = s.shelter ?? OUTDOORS
    this.muffle(muffle)
    set(e.a.frequency, f)
    set(e.b.frequency, f * 1.503)
    set(e.sub.frequency, f * 0.5)
    set(e.filter.frequency, 170 + s.rpm * 0.12 + s.load * 900)
    set(e.gain.gain, s.running ? ENGINE_GAIN * (0.05 + s.load * 0.075) : 0, s.running ? 0.08 : 0.025)
    if (this.places.dunes)
      set(
        this.places.dunes.gain,
        (0.9 + 0.3 * Math.sin(t * 0.23) + 0.18 * Math.sin(t * 0.61)) * (1 - (s.oasis ?? 0) * 0.6) * wind,
        wind < 1 ? 0.3 : 0.8,
      )
    if (this.places.oasis) set(this.places.oasis.gain, (s.oasis ?? 0) * 1.1, 0.8)
    set(this.loops.skid.gain.gain, Math.min(0.3, Math.max(0, s.slip - 1.4) * 0.07))
    set(this.loops.roll.gain.gain, Math.min(0.3, s.road * 0.012))
    const aired = this.arena?.breathe(0.22 + Math.min(0.3, s.air * 0.02), s.sea * 0.4),
      ambient = aired ? 0 : this.forts ? 0.24 : 1
    // The coastal recording replaces the steady hiss. Keep the rush of moving through the air.
    const idle = this.tides?.coastal ? 0 : ambient
    set(this.loops.wind.gain.gain, wind * (idle * 0.008 + ambient * Math.min(0.2, s.air ** 2 * 0.00016)))
    set(this.loops.jet.gain.gain, s.jet ? 0.6 : 0)
    set(this.loops.sea.gain.gain, idle * s.sea * (0.05 + 0.02 * Math.sin(t * 0.7)), 0.4)
  }
  private wall?: BiquadFilterNode
  /** Puts a wall between you and the wind, which shuts out all above this pitch. There is none until you are first indoors. */
  private muffle(hertz: number) {
    const c = this.ctx!,
      open = hertz >= OUTDOORS.muffle
    if (!this.wall && open) return
    if (!this.wall) {
      this.wall = c.createBiquadFilter()
      this.wall.type = 'lowpass'
      this.wall.Q.value = -3
      this.wall.frequency.value = c.sampleRate / 2
      this.wall.connect(this.out)
      for (const g of [this.loops.wind.gain, this.places.dunes]) {
        g?.disconnect()
        g?.connect(this.wall)
      }
    }
    // At half the sample rate it lets everything through unchanged.
    this.wall.frequency.setTargetAtTime(Math.min(hertz, c.sampleRate / 2), c.currentTime, 0.2)
  }
}

/** A phone only lets a page make a sound once a finger has been lifted, and may take it back for a call. So every touch asks again. */
export function askForSound(sound: Sound, music: Music | null) {
  for (const e of ['pointerdown', 'keydown', 'pointerup', 'touchend'])
    addEventListener(
      e,
      () => {
        const context = sound.start()
        music?.start(context)
      },
      { capture: true },
    )
}
