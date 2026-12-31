import type { Sim } from '../core/sim.ts'
import { entranceOf, roomAt, type Room } from '../core/terrain/rooms.ts'
import { Echo } from './echo.ts'
import type { Cue, Recordings, Track } from './recordings.ts'
import {
  ambience,
  aside,
  Arrivals,
  CAVE_PACE,
  clear,
  crackle,
  DOORWAY,
  follows,
  HALL_PACE,
  OUTDOORS,
  type Pace,
  RINGS,
  Seldom,
  shelter,
  type Shelter,
  VAULT_PACE,
} from './room-levels.ts'
import { DOCK, HALL as FORGE } from './forge-cuts.ts'
import { DOME, HALL as HANGAR } from './skyworks-cuts.ts'
import { FILE } from './works.ts'
import { WORKS } from './works-cuts.ts'
import { HALL, VAULT } from './temple-cuts.ts'
import { openFile, openFor } from './open.ts'
import { soundOf } from './wanted.ts'

/** How loud a cut is played. `treasure` marks the sound of what lies there to be found, and not of the room: once that has been taken it is never heard again.
 * `under` is how much is left of one that nobody should talk over, while somebody does: and nobody begins to while it is heard. */
type Part = { cue: Cue; gain: number; treasure?: true; under?: number }
/** What goes on in one place, and is heard from there: landmarks of this kind in the destination's `sites`, and what its rooms have among their `sources`. */
type Local = Part & { kind: string; size?: number; file?: string }
interface RoomSound {
  file: string
  /** Heard on coming in, once a visit. */
  enter?: Part
  /** What goes on in there. A room further in has the air of the one before it. */
  beds: Part[]
  /** What burns, pours or laps in there, as it is from close by. */
  local: Local[]
  /** Single things heard now and then, never two at once and never in a rhythm. */
  now: Part[]
  pace: Pace
}
/** The recorded rooms there are. A destination's file names one for each of its rooms. */
const SOUNDS: Record<string, RoomSound> = {
  foundry: {
    file: FILE,
    enter: { cue: WORKS.latch, gain: 0.31 },
    beds: [{ cue: WORKS.escapement, gain: 0.18 }],
    // The two hearths built into the hall: `hallRoom` says where they are.
    local: [{ cue: WORKS.hearth, gain: 0.26, kind: 'works-hearth' }],
    pace: { first: [4, 4], gaps: [9, 10], rest: 1.1, back: 2 },
    now: [WORKS.anvil, WORKS.socket, WORKS.windup].map(cue => ({ cue, gain: 0.16 })),
  },
  'stone-hall': {
    file: 'stone-hall.mp3',
    enter: { cue: HALL.swell, gain: 1.25 },
    // Air and nothing else: a note that is held for as long as you are here is a hum, however soft.
    beds: [{ cue: HALL.hush, gain: 0.6 }],
    local: [{ cue: HALL.fire, gain: 0.9, kind: 'brazier' }],
    pace: HALL_PACE,
    now: [
      { cue: HALL.bowl1, gain: 2 },
      { cue: HALL.bowl2, gain: 2 },
      { cue: HALL.sand1, gain: 0.9 },
      { cue: HALL.sand2, gain: 0.9 },
      { cue: HALL.breath1, gain: 0.8 },
      { cue: HALL.breath2, gain: 0.8 },
      { cue: HALL.stone1, gain: 1.5 },
      { cue: HALL.stone2, gain: 1.5 },
    ],
  },
  'stone-vault': {
    file: 'stone-vault.mp3',
    enter: { cue: VAULT.jewel, gain: 1.15, treasure: true },
    beds: [],
    local: [],
    pace: VAULT_PACE,
    now: [VAULT.gleam1, VAULT.gleam2, VAULT.gleam3, VAULT.gleam4].map(cue => ({ cue, gain: 1, treasure: true })),
  },
  'forge-hall': {
    file: 'forge-hall.mp3',
    enter: { cue: FORGE.enter, gain: 1.25 },
    beds: [{ cue: FORGE.air, gain: 0.5 }],
    local: [
      { cue: FORGE.lava, gain: 0.8, kind: 'lava-fall', size: 5 },
      { cue: FORGE.hearth, gain: 0.8, kind: 'hearth' },
      { cue: FORGE.lap, gain: 1, kind: 'water', size: 4 },
    ],
    pace: HALL_PACE,
    now: [
      { cue: FORGE.hammer1, gain: 1.4 },
      { cue: FORGE.hammer2, gain: 1.4 },
      { cue: FORGE.chain1, gain: 1.2 },
      { cue: FORGE.chain2, gain: 1.3 },
      { cue: FORGE.steam1, gain: 1 },
      { cue: FORGE.steam2, gain: 1 },
      { cue: FORGE.tick1, gain: 1.4 },
      { cue: FORGE.tick2, gain: 1.4 },
    ],
  },
  'forge-dock': {
    file: 'forge-dock.mp3',
    enter: { cue: DOCK.reveal, gain: 1.35, treasure: true, under: 0.3 },
    beds: [{ cue: DOCK.cave, gain: 0.6 }],
    local: [
      { cue: DOCK.hull, gain: 1, kind: 'mooring', size: 5 },
      { cue: FORGE.hearth, gain: 0.8, kind: 'hearth', file: 'forge-hall.mp3' },
    ],
    pace: CAVE_PACE,
    now: [
      { cue: DOCK.drip1, gain: 1 },
      { cue: DOCK.drip2, gain: 1 },
      { cue: DOCK.drip3, gain: 1.1 },
      { cue: DOCK.swell, gain: 1.2 },
      { cue: DOCK.creak1, gain: 1, treasure: true },
      { cue: DOCK.creak2, gain: 1, treasure: true },
    ],
  },
  'hangar-hall': {
    file: 'hangar-hall.mp3',
    enter: { cue: HANGAR.enter, gain: 1.2 },
    // Wind that comes and goes, and nothing with a note in it: an engine ticking over or a chain that rings is a hum after a minute.
    beds: [{ cue: HANGAR.air, gain: 0.7 }],
    local: [
      { cue: HANGAR.wind, gain: 1, kind: 'mouth-wind', size: 6 },
      { cue: HANGAR.canvas, gain: 1.3, kind: 'canvas-stir', size: 3 },
      { cue: HANGAR.rigging, gain: 0.8, kind: 'rigging-creak' },
    ],
    pace: HALL_PACE,
    now: [
      { cue: HANGAR.gull1, gain: 1 },
      { cue: HANGAR.creak1, gain: 1 },
      { cue: HANGAR.tap1, gain: 1.2 },
      { cue: HANGAR.gust, gain: 1 },
      { cue: HANGAR.clink1, gain: 1.4 },
      { cue: HANGAR.gull2, gain: 1 },
      { cue: HANGAR.creak2, gain: 1 },
      { cue: HANGAR.tap2, gain: 1.2 },
      { cue: HANGAR.wave, gain: 1.2 },
      { cue: HANGAR.clink2, gain: 1.3 },
    ],
  },
  'star-dome': {
    file: 'star-dome.mp3',
    enter: { cue: DOME.reveal, gain: 1.3, treasure: true, under: 0.3 },
    // Behind the shutter the wind is gone. What is heard is the stillness, and now and then something small in it.
    beds: [],
    local: [],
    pace: CAVE_PACE,
    now: [
      { cue: DOME.tick1, gain: 1.4 },
      { cue: DOME.chime1, gain: 1 },
      { cue: DOME.draft, gain: 1 },
      { cue: DOME.tick2, gain: 1.4 },
      { cue: DOME.chime2, gain: 1 },
    ],
  },
}
for (const { name, loop, enter, now = [], gain = 1 } of openFor('room'))
  SOUNDS[name] ??= {
    file: openFile(name),
    enter: enter && { cue: enter, gain },
    beds: [{ cue: loop, gain }],
    local: [],
    pace: HALL_PACE,
    now: now.map(cue => ({ cue, gain })),
  }
/** Everything that can burn, pour or lap in a room, whichever room it was recorded for. */
const SOURCES: Record<string, Local> = {}
for (const { file, local } of Object.values(SOUNDS)) for (const l of local) SOURCES[l.kind] ??= { file, ...l }
for (const { name, loop, meters, gain = 1 } of openFor('source'))
  SOURCES[name] ??= { file: openFile(name), cue: loop, gain, kind: name, size: meters }
export const recordedRooms = Object.keys(SOUNDS),
  recordedSources = Object.keys(SOURCES)
/** Nothing for a name that has no recordings, and nothing to play in the meantime. */
export const roomSound = (name: string) => soundOf(SOUNDS, 'room', name)
export const sourceSound = (kind: string) => soundOf(SOURCES, 'source', kind)
/** What goes on in a room: what belongs to its own sound, and whatever else its file puts there. */
function localsOf(r: Room): Local[] {
  const own = roomSound(r.sound)?.local ?? [],
    more = new Set(r.sources.map(s => s.kind).filter(kind => !own.some(l => l.kind === kind)))
  return [
    ...own,
    ...[...more].flatMap(kind => {
      const sound = sourceSound(kind)
      return sound ? { ...sound, kind } : []
    }),
  ]
}

/** Meters from an entrance at which recordings are fetched, at which they are let go of again, and within which there is anything to work out. */
const FETCH = 260,
  BEHIND = 350,
  NEAR = 70,
  NOWHERE: ReadonlySet<string> = new Set()

/** What it is like indoors: the sound of each room, the grand moment of coming in, and the echo. */
export class RoomAudio {
  private readonly from: Recordings
  private readonly arrivals = new Arrivals()
  private readonly random?: () => number
  private readonly seldom = new Map<string, Seldom>()
  private readonly loops = new Map<string, Track>()
  private readonly sides = new Map<string, StereoPannerNode>()
  private readonly entries = new Set<{ room: Room; part: Part; track: Track }>()
  /** Takes the top off the rooms when they are heard from outside. */
  private veil?: BiquadFilterNode
  private echo?: Echo
  /** The files that rooms have asked for. */
  private readonly held = new Set<string>()
  private readonly places = new Map<string, { x: number; y: number; z: number }[]>()
  private readonly locals = new Map<string, Local[]>()
  /** What the weather and the music are turned to here. */
  shelter: Shelter = OUTDOORS
  constructor(from: Recordings, random?: () => number) {
    this.from = from
    this.random = random
  }
  /**
   * `yaw` is where the camera looks, and `busy` says that something is heard already that wants to be listened to.
   * `emptied` has the keys of the rooms whose every find has been taken by whoever listens.
   */
  frame(sim: Sim, speaking: boolean, yaw = 0, busy = false, emptied: ReadonlySet<string> = NOWHERE) {
    const { rooms, doors } = sim.terrain
    if (!rooms.length) return
    const p = sim.character.pos,
      now = this.from.ctx.currentTime,
      far = Math.min(...rooms.map(r => Math.hypot(entranceOf(r).x - p.x, entranceOf(r).z - p.z)))
    this.fetch(rooms, p)
    const entered = this.arrivals.entered(rooms, p, now)
    if (far > NEAR && !roomAt(rooms, p)) {
      this.leave()
      return
    }
    this.shelter = shelter(rooms, p)
    this.build()
    const at = roomAt(rooms, p),
      depth = at?.depth ?? 0,
      quieter = speaking ? 0.55 : 1,
      open = (key: string) => doors.find(d => d.key === key)?.open ?? 1,
      gone = (r: Room, part: Part) => !!part.treasure && emptied.has(r.key)
    this.echo!.level(RINGS * depth)
    this.veil!.frequency.setTargetAtTime(Math.min(clear(depth), this.from.ctx.sampleRate / 2), now, 0.2)
    for (const r of rooms) {
      const sound = roomSound(r.sound),
        k = ambience(rooms, r, p, open) * quieter
      sound?.beds.forEach((bed, n) => this.mix(`${r.key} ${n}`, sound.file, bed.cue, k * bed.gain, this.veil!))
      for (const local of this.localOf(r))
        this.where(sim, r, local.kind).forEach((f, n) => {
          const name = `${r.key} ${local.kind} ${n}`,
            level = crackle(rooms, f, p, open, local.size) * local.gain * quieter
          // Each is somewhere else in the round, and a little quicker or slower, so that no two are alike.
          const file = local.file ?? sound?.file
          if (file) this.mix(name, file, local.cue, level < 0.012 ? 0 : level, this.from.out, n)
          const side = this.sides.get(name)
          if (side) side.pan.setTargetAtTime(aside(f, p, yaw), now, 0.1)
        })
    }
    const first = entered && roomSound(entered.sound)?.enter
    if (entered && first && !gone(entered, first)) this.enter(entered)
    if (at) {
      const left = roomSound(at.room.sound)?.now.filter(part => !gone(at.room, part)) ?? []
      this.single(at.room, left, now, speaking || busy || this.entries.size > 0)
    }
    // It follows whoever turns back at the door, so that it does not ring on over the dunes.
    for (const { room, part, track } of this.entries)
      track.g.gain.setTargetAtTime(
        gone(room, part)
          ? 0
          : part.gain * follows(ambience(rooms, room, p, open)) * (speaking ? (part.under ?? quieter) : 1),
        now,
        0.3,
      )
  }
  /** Whether something is heard that nobody should talk over. */
  get grand() {
    return [...this.entries].some(e => e.part.under !== undefined)
  }
  /** Where all of one kind are. A landmark is counted to every room that has recordings for it, and burns a meter over its foot. */
  private where(sim: Sim, r: Room, kind: string) {
    const name = `${r.key} ${kind}`
    let all = this.places.get(name)
    if (!all) {
      const sites = sim.terrain.coast.filter(s => s.key === kind).map(({ x, y, z }) => ({ x, y: y + 1, z }))
      this.places.set(name, (all = [...sites, ...r.sources.filter(s => s.kind === kind)]))
    }
    return all
  }
  private localOf(r: Room) {
    let all = this.locals.get(r.key)
    if (!all) this.locals.set(r.key, (all = localsOf(r)))
    return all
  }
  private filesOf(r: Room) {
    return [roomSound(r.sound)?.file, ...this.localOf(r).map(l => l.file)].filter(file => file !== undefined)
  }
  /** Loads what is heard at a destination that is near, and lets go of it once that is far behind: together they are more than a phone has room for. */
  private fetch(rooms: readonly Room[], p: { x: number; z: number }) {
    const meters = (r: Room) =>
        Math.min(
          ...rooms
            .filter(o => o.place === r.place)
            .map(o => {
              const e = entranceOf(o)
              return Math.hypot(e.x - p.x, e.z - p.z)
            }),
        ),
      within = (most: number) => new Set(rooms.filter(r => meters(r) < most).flatMap(r => this.filesOf(r)))
    for (const file of within(FETCH)) {
      this.from.load(file)
      this.held.add(file)
    }
    if (!this.held.size) return
    const near = within(BEHIND)
    for (const file of this.held)
      if (!near.has(file)) {
        this.from.drop(file)
        this.held.delete(file)
      }
  }
  private build() {
    const { ctx, out } = this.from
    if (!this.veil) {
      this.veil = ctx.createBiquadFilter()
      this.veil.type = 'lowpass'
      this.veil.frequency.value = clear(0)
      this.veil.Q.value = -3
      this.veil.connect(out)
    }
    if (this.echo) return
    this.echo = new Echo(ctx, out)
    this.from.echo = this.echo.send
  }
  private enter(room: Room) {
    const sound = roomSound(room.sound),
      part = sound?.enter,
      clip = sound && this.from.get(sound.file)
    if (!clip || !part) {
      this.arrivals.missed(room)
      return
    }
    const entry = { room, part, track: this.from.play(clip, part.cue, part.gain * follows(DOORWAY)) }
    this.to(entry.track, this.from.out)
    this.entries.add(entry)
    entry.track.s.onended = () => this.entries.delete(entry)
  }
  /** Now and then one of these is heard. */
  private single(room: Room, parts: readonly Part[], now: number, busy: boolean) {
    const sound = roomSound(room.sound),
      clip = sound && this.from.get(sound.file)
    if (!sound || !clip) return
    // Fewer of them once a treasure is gone, so they are dealt out afresh.
    const name = `${room.key} ${parts.length}`
    let seldom = this.seldom.get(name)
    if (!seldom) this.seldom.set(name, (seldom = new Seldom(sound.pace, this.random)))
    const n = seldom.next(parts.length, now, busy)
    if (n === null) return
    const part = parts[n],
      entry = { room, part, track: this.from.play(clip, part.cue, part.gain) }
    this.to(entry.track, this.from.out)
    this.entries.add(entry)
    entry.track.s.onended = () => this.entries.delete(entry)
  }
  /** These were recorded in a great room, so they are not sent to it again. */
  private to(t: Track, out: AudioNode) {
    t.g.disconnect()
    t.g.connect(out)
  }
  private mix(name: string, file: string, cue: Cue, level: number, out: AudioNode, fire?: number) {
    let track = this.loops.get(name)
    if (!track) {
      const clip = this.from.get(file)
      if (level < 0.001 || !clip) return
      if (fire === undefined) {
        track = this.from.play(clip, cue, 0, 1, true)
        this.to(track, out)
      } else {
        track = this.from.play(clip, cue, 0, 0.94 + 0.03 * (fire % 5), true, 0, (fire * 7.3) % cue[1])
        const side = this.from.ctx.createStereoPanner()
        side.connect(out)
        this.to(track, side)
        this.sides.set(name, side)
      }
      this.loops.set(name, track)
    }
    if (level < 0.001 && track.g.gain.value < 0.0004) {
      track.s.stop()
      this.loops.delete(name)
      this.sides.delete(name)
      return
    }
    track.g.gain.setTargetAtTime(level, this.from.ctx.currentTime, 0.35)
  }
  /** Nothing of a room is left running once it is out of earshot. */
  private leave() {
    this.shelter = OUTDOORS
    this.silence()
    // Once, or each frame would put off the end of a sound that is to stop.
    for (const { track } of this.entries) track.s.stop(this.from.ctx.currentTime + 0.14)
    this.entries.clear()
    this.echo?.drop()
    this.veil?.disconnect()
    this.echo = this.veil = this.from.echo = undefined
  }
  private silence() {
    const t = this.from.ctx.currentTime
    for (const { s } of this.loops.values()) s.stop(t + 0.14)
    this.loops.clear()
    this.sides.clear()
  }
  /** For a pause. The moment of coming in is left to finish, so that it is not cut short and never starts again. */
  stop() {
    this.silence()
    this.arrivals.pause()
  }
}
