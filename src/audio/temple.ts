import type { Sim } from '../core/sim.ts'
import type { Door } from '../core/terrain/doors.ts'
import { GATE, SINKS } from './forge-cuts.ts'
import { RISES, SHUTTER, SINKS as SHUTTER_SINKS } from './skyworks-cuts.ts'
import { openFile, openFor } from './open.ts'
import type { Cue, Recordings, Track } from './recordings.ts'
import { nearness } from './room-levels.ts'
import { TEMPLE } from './temple-cuts.ts'
import { WallAudio } from './wall.ts'
import { soundOf } from './wanted.ts'

type Point = { x: number; y: number; z: number }
const FILE = 'temple.mp3'
/** The recorded doors there are, how loud each is from close by, and how many seconds of it the door is on its way. A destination's file names one for each of its doors. */
const DOORS: Record<string, { file: string; cue: Cue; gain: number; seconds: number }> = {
  'stone-door': { file: FILE, cue: TEMPLE.door, gain: 0.6, seconds: 4 },
  'iron-gate': { file: 'forge-gate.mp3', cue: GATE.sinks, gain: 1.3, seconds: SINKS },
  'great-shutter': { file: 'great-shutter.mp3', cue: SHUTTER.sinks, gain: 1.3, seconds: SHUTTER_SINKS },
  // A small load on a hoist: its latch is heard as it comes to rest.
  'hoist-rise': { file: 'great-shutter.mp3', cue: SHUTTER.rise, gain: 1.1, seconds: RISES },
}
for (const { name, cue, seconds, gain = 1 } of openFor('door'))
  DOORS[name] ??= { file: openFile(name), cue, gain, seconds }
export const recordedDoors = Object.keys(DOORS)
/** Nothing for a name that has no recording, and nothing to play in the meantime. */
export const doorSound = (name: string) => soundOf(DOORS, 'door', name)
export { nearness } from './room-levels.ts'

/** Picks out each door once, as it begins to sink. One that was open already is never picked, nor one that is shutting. */
export class DoorWatch {
  private readonly was = new Map<string, number>()
  private readonly sinking = new Set<string>()
  begun<D extends Pick<Door, 'key' | 'open'>>(doors: readonly D[]): D[] {
    return doors.filter(({ key, open }) => {
      const before = this.was.get(key) ?? open,
        begins = open > before && open < 1 && !this.sinking.has(key)
      this.was.set(key, open)
      if (begins) this.sinking.add(key)
      // Between two steps of the simulation it is where it was, and still sinking.
      if (open < before || open === 1) this.sinking.delete(key)
      return begins
    })
  }
  /** Down, or on its way there. */
  falling(d: Pick<Door, 'key' | 'open'>) {
    return d.open === 1 || this.sinking.has(d.key)
  }
  /** What is still on its way down is picked out again. */
  forget() {
    this.sinking.clear()
  }
}

/** The doors that puzzles open, the chime when one is solved, and what happens on a wall of pairs. */
export class TempleAudio {
  private readonly from: Recordings
  private readonly watch = new DoorWatch()
  private readonly sounding = new Map<Door, Track>()
  private readonly wall: WallAudio
  constructor(from: Recordings) {
    this.from = from
    this.wall = new WallAudio(from)
  }
  /** Whether a door or a wall is to be heard just now. */
  get busy() {
    return this.sounding.size > 0 || this.wall.busy
  }
  /** For everybody who is near, whoever solved it: the doors themselves say when. */
  frame(sim: Sim, speaking: boolean) {
    this.wall.frame(sim, speaking)
    const { doors } = sim.terrain,
      p = sim.character.pos
    for (const d of doors)
      if (Math.hypot(d.x - p.x, d.z - p.z) < 200)
        for (const f of [FILE, doorSound(d.sound)?.file]) if (f) this.from.load(f)
    const level = (d: Door) => (doorSound(d.sound)?.gain ?? 0) * nearness(p, d) * (speaking ? 0.43 : 1)
    for (const d of this.watch.begun(doors)) {
      const sound = doorSound(d.sound),
        clip = sound && this.from.get(sound.file)
      if (!clip) continue
      // After a pause, or turned back while it was shutting, it is part of the way down.
      const [start, length] = sound.cue,
        late = d.open * sound.seconds,
        track = this.from.play(clip, [start + late, length - late], level(d), sound.seconds / d.seconds)
      this.sounding.set(d, track)
      track.s.onended = () => {
        if (this.sounding.get(d) === track) this.sounding.delete(d)
      }
    }
    const now = this.from.ctx.currentTime
    for (const [d, { s, g }] of this.sounding) {
      const on = this.watch.falling(d)
      g.gain.setTargetAtTime(on ? level(d) : 0, now, 0.1)
      if (on) continue
      s.stop(now + 0.5)
      this.sounding.delete(d)
    }
  }
  /** The chime for a finished puzzle, from where it is. False where there is no recording. A wall of pairs has more than a chime. */
  whole(sim: Sim, at: Point) {
    const grand = this.wall.grand(sim)
    if (grand) return grand.ready
    const clip = this.from.get(FILE)
    if (!clip) return false
    this.from.play(clip, TEMPLE.whole, 0.7 * nearness(sim.character.pos, at))
    return true
  }
  stop() {
    const t = this.from.ctx.currentTime
    for (const { s } of this.sounding.values()) s.stop(t + 0.14)
    this.sounding.clear()
    this.watch.forget()
    this.wall.stop()
  }
}
