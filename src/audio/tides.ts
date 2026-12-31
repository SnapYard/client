import { CROWD } from './stands.ts'
import { WorkshopAudio, beach, type WorkshopSound } from './works.ts'
import type { Run } from '../core/engineering/test-rig.ts'
import type { Sim } from '../core/sim.ts'
import type { Machine } from '../core/vehicle.ts'
import { harborTurn, propDepth } from '../core/vehicle/marine.ts'
import { shoreFade } from '../core/terrain/shore.ts'
import { humpback, WHALE } from '../core/terrain/sites.ts'
import { Recordings, type Track } from './recordings.ts'
import { aside } from './room-levels.ts'
import { RoomAudio } from './rooms.ts'
import { SteamAudio } from './steam.ts'
import { TempleAudio } from './temple.ts'
import { TIDES } from './tide-cuts.ts'
import { Voices, type Line } from './voices.ts'

const stands = 'football-stadium.mp3'
type Loop = 'surf' | 'falls' | 'crater' | 'wake' | 'idle' | 'power'
type Shot = Exclude<keyof typeof TIDES, Loop>
type Stroke = { entry: boolean; dip: number }
const full = (v: number) => Math.min(1, Math.max(0, v))
const sea = 'tides.mp3'
const endOf = (name: Shot) => TIDES[name][0] + TIDES[name][1]
const shore = 'sunny-shore.m4a'
// audio/master.py leaves a second after each loop so it wraps clear of the cut.
const coast = { ripples: [0.4, 28], breeze: [29.4, 27], swell: [57.4, 26], gull: [84, 3.96] } as const
type Bed = Loop | Exclude<keyof typeof coast, 'gull'>
/** What each hand sounds like in the water: three for each, so that no stroke is the one before it. */
const HANDS = [
  ['paddle', 'paddle2', 'paddle3'],
  ['scoop', 'scoop2', 'scoop3'],
] as const
/** Which of a hand's three comes after the one it had last: one of the other two. */
export const nextStroke = (last: number, random = Math.random) =>
  (last + 1 + Math.floor(random() * 2)) % HANDS[0].length
export const STROKES: readonly (readonly Shot[])[] = HANDS
/** How loud the waves are, `offshore` meters out from the coast and `y` up: a little more where they break, and nothing far inland or high up. */
export const surfLevel = (offshore: number, y: number) =>
  full(1 - Math.max(0, y - 2) / 18) * shoreFade(offshore) * (0.145 + 0.03 * full(1 - Math.abs(offshore - 10) / 40))

/** What is heard at the destinations, from optional recordings: the sea and its engines, the people who live there,
 * the doors of a temple and what it is like indoors. Keep the dry engine, water and voice channels separate so they follow immersion, revs
 * and the player's location independently. */
export class TideAudio {
  private readonly ctx: AudioContext
  private readonly out: GainNode
  private readonly from: Recordings
  private readonly voices: Voices
  private readonly temple: TempleAudio
  private readonly rooms: RoomAudio
  private readonly steam: SteamAudio
  readonly workshop: WorkshopAudio
  /** The rooms whose every find this player has taken, by key: the sound of a treasure goes with it. */
  emptied: ReadonlySet<string> = new Set()
  private readonly loops = new Map<Bed, Track>()
  private shore?: AudioBuffer
  private gull?: Track
  private callAt = 0
  private whaleSide?: StereoPannerNode
  private last = -1
  private playing = false
  private engine = -1
  private lastStroke = -1
  private readonly hands = [0, 0]
  private wall = 0
  private won = false

  constructor(c: AudioContext, output: AudioNode) {
    this.ctx = c
    this.from = new Recordings(c, output)
    this.out = this.from.out
    this.voices = new Voices(this.from)
    this.temple = new TempleAudio(this.from)
    this.rooms = new RoomAudio(this.from)
    this.steam = new SteamAudio(this.from)
    this.workshop = new WorkshopAudio(this.from)
  }
  get speaking() {
    return this.voices.speaking
  }
  /** Whether this is no moment for anybody to call. */
  get listening() {
    return this.speaking || this.rooms.grand
  }
  /** Where the game's own short sounds are sent as well, near a great room. */
  get echo() {
    return this.from.echo
  }
  /** What the wind and the island's music are turned to here. */
  get shelter() {
    return this.rooms.shelter
  }

  private get sounds() {
    return this.from.get(sea)
  }

  /** Only turn off the plain wind once its replacement has decoded. */
  get coastal() {
    return !!this.shore
  }

  private mix(name: Bed, level: number, rate = 1, attack = 0.1) {
    let track = this.loops.get(name)
    if (!track) {
      if (level < 0.001) return
      const local = name === 'breeze' || name === 'ripples' || name === 'swell'
      const clip = local ? this.shore : this.sounds
      if (!clip) return
      track = this.from.play(clip, local ? coast[name] : TIDES[name], 0, rate, true)
      this.loops.set(name, track)
    }
    if (level < 0.001 && track.g.gain.value < 0.0004) {
      track.s.stop()
      this.loops.delete(name)
      return
    }
    const now = this.ctx.currentTime
    track.g.gain.setTargetAtTime(level * (this.speaking ? 0.43 : 1), now, attack)
    track.s.playbackRate.setTargetAtTime(rate, now, 0.14)
  }
  effect(name: Shot, level = 1, rate = 1, side?: StereoPannerNode) {
    const bank = this.sounds
    // Before the extra swim strokes, the medal chime occupied the breach slot.
    // Keep the loops, but never play a shot from a file with the wrong offsets.
    if (!this.playing || !bank || bank.duration < Math.max(endOf('medal'), endOf(name))) return false
    const shot = this.from.play(bank, TIDES[name], level, rate)
    if (side) {
      shot.g.disconnect(this.out)
      shot.g.connect(side)
    }
    return true
  }
  hush() {
    this.voices.hush()
  }
  /** Silent for anybody who has no recorded voice. */
  say(voice: string | undefined, line: Line, from?: { x: number; y: number; z: number }) {
    if (this.playing) this.voices.say(voice, line, from)
    else this.hush()
  }
  /** A puzzle there has been solved. False where a plainer sound is needed. */
  whole(sim: Sim, at: { x: number; y: number; z: number }) {
    return this.playing && this.temple.whole(sim, at)
  }
  /** The horn of a steamship. False where a plainer sound is needed. */
  horn() {
    return this.playing && this.steam.horn()
  }
  private motor(sim: Sim, ridden: Machine | null, boat?: Run | null) {
    const m = this.steam.frame(sim, ridden, this.speaking) ? null : ridden
    const depth = boat ? 1 : m?.marine.length ? propDepth(sim.vehicles, m, sim.time) : 0
    const id = boat ? -2 : (m?.frameLink.part.id ?? -1)
    if (depth > 0.08 && id !== this.engine && this.effect('ignition', 0.86)) this.engine = id
    if (!m && !boat) this.engine = -1
    const rpm = boat ? full(Math.abs(boat.speed) / 14) : m ? full(Math.abs(m.speed) / 22) : 0
    const load = boat
      ? boat.load
      : m
        ? Math.max(Math.abs(m.controls.throttle), 0.53 * harborTurn(m, m.controls), m.controls.brake ? rpm : 0)
        : 0
    const power = full(0.64 * load + 0.46 * rpm)
    this.mix('idle', depth * (1 - power) * 0.47, 0.97 + power * 0.21)
    this.mix('power', depth * power * 0.53, 0.72 + 0.37 * rpm + 0.16 * load)
    this.mix(
      'wake',
      boat || (m?.marine.length && sim.character.pos.y < 2.4) ? full(rpm * 1.27) * 0.38 : 0,
      0.77 + rpm * 0.47,
      0.18,
    )
  }
  /** The grandstand, outboard and inlet gates follow the test actually being watched. */
  private derby(a?: WorkshopSound) {
    const derby = a?.job === 'derby'
    if (derby) this.from.load(stands)
    const run = derby ? a.run : null
    const wall = run?.stage ?? 0
    const won = !!run?.pass
    const clip = this.from.get(stands)
    if (clip && (wall > this.wall || (won && !this.won))) {
      const c = won ? CROWD.break : wall === 1 ? CROWD.claps : wall === 2 ? CROWD.gain : CROWD.chains
      this.from.play(clip, [c.start, c.length], won ? 0.42 : 0.21 + wall * 0.041, 0.96 + wall * 0.024)
    }
    this.wall = wall
    this.won = won
  }
  private seaside(sim: Sim) {
    const outside = this.shelter.wind,
      { x, y, z } = sim.character.pos,
      offshore = sim.terrain.offshoreAt(x, z),
      waves = sim.engineering ? 0.052 * beach(x, y, z) : surfLevel(offshore, y)
    this.mix('surf', this.shore ? 0 : outside * waves, 1, sim.engineering ? 0.17 : 0.45)
    if (!this.shore) return
    // The meadow is dry. Swell fades in over the last 50 meters, with
    // small waves lapping at the beach only in the last 18.
    const air = outside * full(1 - Math.max(0, y - 10) / 38)
    const beachAir = air * shoreFade(offshore)
    this.mix('breeze', air * 0.15, 1, 0.5)
    this.mix('swell', beachAir * 0.068, 1, 0.6)
    this.mix('ripples', outside * waves * 0.5 * full(1 + offshore / 18), 1, 0.45)
    // Keep calls at the beach, even if one is due while the player is inland.
    const now = this.ctx.currentTime
    if (now >= this.callAt && beachAir > 0.7 && !this.listening) {
      this.gull = this.from.play(this.shore, coast.gull, beachAir * 0.055, 0.93 + Math.random() * 0.1)
      const call = this.gull
      call.s.onended = () => {
        if (this.gull === call) this.gull = undefined
      }
      this.callAt = now + 90 + Math.random() * 68
    }
    this.gull?.g.gain.setTargetAtTime(beachAir * (this.speaking ? 0.015 : 0.055), now, 0.18)
  }
  private places(sim: Sim, yaw: number, inlet = 0) {
    const { x, y, z } = sim.character.pos,
      t = sim.time,
      // Indoors the sea and the falls outside are shut out as the wind is.
      outside = this.shelter.wind,
      lands = sim.terrain.offshore
    // The loudest waterfall and the loudest crater are the ones heard.
    const loud = (all: { x: number; y?: number; z: number }[], r: number) =>
      Math.max(0, ...all.map(p => full(1 - Math.hypot(x - p.x, z - p.z, y - (p.y ?? 4)) / r)))
    this.mix(
      'falls',
      inlet ||
        loud(
          lands.flatMap(v => v.falls),
          59,
        ) **
          1.4 *
          0.6 *
          outside,
      1,
      0.36,
    )
    this.mix(
      'crater',
      loud(
        lands.flatMap(v => v.peaks),
        114,
      ) **
        2 *
        0.77 *
        outside,
      1,
      0.42,
    )

    const way = sim.terrain.crossing,
      whale = way && humpback(...way, t)
    if (whale && whale.u < 19 && t - this.last < 0.45 && t >= this.last) {
      const near = full(1 - Math.hypot(whale.x - x, whale.z - z, y) / 117)
      if (near > 0.02) {
        // The breath tells a sailor which way to turn before the breach.
        // Use one stereo path so a camera turn also moves a sound already playing.
        if (!this.whaleSide) {
          this.whaleSide = this.ctx.createStereoPanner()
          this.whaleSide.channelCountMode = 'explicit'
          this.whaleSide.connect(this.out)
        }
        const side = this.whaleSide
        side.pan.setTargetAtTime(
          aside({ x: whale.x, y: 0, z: whale.z }, sim.character.pos, yaw),
          this.ctx.currentTime,
          0.045,
        )
        const prev = this.last % WHALE.period
        // Copies with the earlier swim update still have a breath and a splash.
        const fullDive = (this.sounds?.duration ?? 0) >= endOf('flukes')
        if (prev < WHALE.blow && whale.u >= WHALE.blow) this.effect(fullDive ? 'spout' : 'blow', near * 0.9, 1, side)
        if (fullDive && prev < WHALE.surge && whale.u >= WHALE.surge) this.effect('surge', near * 0.69, 1, side)
        if (prev < WHALE.entry && whale.u >= WHALE.entry)
          this.effect(fullDive ? 'dive' : 'breach', near * 1.22, 0.95, side)
        if (fullDive && prev < WHALE.runoff && whale.u >= WHALE.runoff) this.effect('flukes', near * 0.38, 1, side)
      }
    }
    this.last = t
  }
  /** `yaw` is where the camera looks. Returns true when real surf and motor recordings can take over from synthesis. */
  frame(sim: Sim | null, m: Machine | null, stroke: Stroke, yaw = 0, workshop?: WorkshopSound) {
    const now = this.ctx.currentTime
    // Somewhere dry has no piers, and none of the sea's sounds.
    const wet = !!(sim?.terrain.piers.length || sim?.engineering || sim?.terrain.island.sound.shore),
      active = (wet || sim?.terrain.offshore.length) && !document.hidden && this.ctx.state === 'running'
    if (!active || !sim) {
      if (this.playing) {
        this.hush()
        this.temple.stop()
        this.rooms.stop()
        this.steam.stop()
        this.workshop.stop()
        this.last = -1
        this.out.gain.setTargetAtTime(0, now, 0.022)
        for (const track of this.loops.values()) track.s.stop(now + 0.14)
        this.loops.clear()
        this.gull?.s.stop(now + 0.14)
        this.gull = undefined
      }
      this.playing = false
      return !!this.sounds
    }
    if (!this.playing) {
      this.out.gain.setTargetAtTime(1, now, 0.04)
      this.playing = true
      if (wet) this.from.load(sea)
      if (wet && sim.terrain.island.sound.shore) {
        this.from.load(shore)
        this.callAt = now + 45 + Math.random() * 22
      }
    }
    this.voices.frame(sim.terrain.offshore, sim.character.pos, yaw)
    this.temple.frame(sim, this.speaking)
    this.rooms.frame(sim, this.speaking, yaw, this.temple.busy || this.steam.blowing, this.emptied)
    if (sim.engineering) {
      this.workshop.frame(workshop)
      this.derby(workshop)
    }
    if (!wet) return false
    if (sim.terrain.island.sound.shore) this.shore = this.from.get(shore)
    this.seaside(sim)
    if (!this.sounds) return false
    const watching = workshop?.run?.done ? null : workshop?.run
    this.motor(sim, m, workshop?.job === 'rescue' ? watching : null)
    this.places(
      sim,
      yaw,
      workshop?.job === 'flood' && watching
        ? 0.18 * Math.max(0, Math.min(1, (watching.t - 0.68) * 1.5, (1 - watching.progress) * 10))
        : 0,
    )
    if (stroke.entry) this.effect('plunge', 0.7)
    if (stroke.dip && now - this.lastStroke > 0.21) {
      const hand = Number(stroke.dip > 0),
        n = (this.hands[hand] = nextStroke(this.hands[hand]))
      this.effect(HANDS[hand][n], 0.45, 0.95 + Math.random() * 0.1)
      this.lastStroke = now
    }
    return true
  }
}
