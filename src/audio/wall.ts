import { colorIndex } from '../core/catalog.ts'
import { wallOf, type MoldsSpec, type PairsSpec } from '../core/puzzles.ts'
import type { Outcome } from '../core/puzzles/hoist.ts'
import type { Hoist } from '../core/puzzles/hoists.ts'
import type { Sim } from '../core/sim.ts'
import type { Pair, Progress, WallEvent } from '../core/solving.ts'
import { roomAt, type Room } from '../core/terrain/rooms.ts'
import { SPREAD } from '../render/world/molds/timing.ts'
import { BURST, CALM, runTime } from '../render/world/pairs/timing.ts'
import { FULL, MOLDS, WHOLE } from './forge-cuts.ts'
import type { Cue, Recordings, Track } from './recordings.ts'
import { ambience, nearness } from './room-levels.ts'
import { SHUTTER } from './skyworks-cuts.ts'
import { LANDS, PAIRS, SOLVED } from './temple-cuts.ts'

type Point = { x: number; y: number; z: number }
/** What a kind of puzzle sounds like. Every list has a cut for each note, the lowest first. `lands` says how many seconds into a cut the light gets there. */
interface Bank {
  notes: string
  whole: string
  rise: readonly Cue[]
  note: readonly Cue[]
  sigh: readonly Cue[]
  gather: Cue
  bloom: Cue
  lands: { rise: number; gather: number; bloom: number }
}
const BANKS: Record<'pairs' | 'molds', Bank> = {
  pairs: { notes: 'sun-wall.mp3', whole: 'sun-wall-whole.mp3', ...PAIRS, ...SOLVED, lands: LANDS },
  // Metal that runs into its mold, iron that is struck, and a mold that goes cold again.
  molds: {
    notes: 'forge-floor.mp3',
    whole: 'forge-floor-whole.mp3',
    rise: MOLDS.pour,
    note: MOLDS.note,
    sigh: MOLDS.cold,
    gather: WHOLE.run,
    bloom: WHOLE.whole,
    lands: { rise: FULL.pour, gather: FULL.run, bloom: FULL.whole },
  },
}
/** How loud each kind is. */
const RISE = 0.95,
  NOTE = 1,
  SIGH = 0.7,
  GATHERING = 1,
  BLOOM = 1.75
/** Meters at which the recordings are fetched. */
const FETCH = 150
/**
 * What the lever of a hoist is heard to do, one for each thing that it does: tackle that takes the weight and gives it back,
 * a load that meets its stops and is let down, one that binds in its guides, and canvas and rope that take the weight for
 * good. What rises has the sound of its own door as well.
 */
export const HOIST: { file: string; cuts: Record<Outcome, { cue: Cue; gain: number }> } = {
  file: 'great-shutter.mp3',
  cuts: {
    short: { cue: SHUTTER.strain, gain: 1 },
    over: { cue: SHUTTER.stops, gain: 1 },
    tilt: { cue: SHUTTER.bind, gain: 1 },
    up: { cue: SHUTTER.lifts, gain: 0.9 },
  },
}

/** The note of each pair of a wall, by the pair's number: the longer its path, the lower. Of molds, the larger the lower. */
export function notesOf(spec: PairsSpec | MoldsSpec, pairs: readonly Pick<Pair, 'n' | 'color' | 'count'>[]): number[] {
  const cells = spec.solution.join(''),
    long = pairs.map(({ color, count }) => {
      // A mold says how large it is. Two of them may be of one color, so its color would not tell.
      if (count) return count
      const letter = Object.keys(spec.key).find(k => colorIndex(spec.key[k]) === color)
      return cells.split(letter!).length
    }),
    order = pairs.map(p => p.n).sort((a, b) => long[b] - long[a] || a - b)
  return pairs.map(p => order.indexOf(p.n) % BANKS[spec.kind].note.length)
}
/** One sound of a wall. Its times are the world's own, so that it keeps to the light through a pause. */
interface Sounding {
  wall: Progress
  /** The pair whose it is. */
  pair?: Pair
  kind: 'rise' | 'note' | 'sigh' | 'whole'
  file: string
  cue: Cue
  gain: number
  /** When it begins. */
  at: number
  /** Seconds it takes to come in. */
  soft: number
  begun?: boolean
  track?: Track
}
const LATE = 0.35

/** A wall whose stones are joined in pairs: light on its way, the note that it wakes, and the whole wall.
 * A floor of molds is told of in the same way, and has metal for the light.
 * All of it rings and dies away. Nothing goes on: between two things that happen, the wall is silent. */
export class WallAudio {
  private readonly from: Recordings
  private sounding: Sounding[] = []
  private world?: Sim
  private walls: { wall: Progress; bank: Bank; notes: number[]; at: Point; room: Room | null }[] = []
  constructor(from: Recordings) {
    this.from = from
  }
  /** Whether something happens on a wall just now. */
  get busy() {
    return this.sounding.length > 0
  }
  /** The whole wall that is lighting up, if any, and whether there are recordings for that. */
  grand(sim: Sim) {
    const w = this.walls.find(({ wall }) => wall.solved && sim.time - wall.solvedAt < CALM)
    return w && { ready: !!this.from.get(w.bank.whole) }
  }
  private listen(sim: Sim) {
    if (this.world === sim) return
    this.stop()
    this.sounding = []
    this.world = sim
    this.walls = sim.puzzles.list.flatMap(wall => {
      const { spec } = wall
      if (spec.kind !== 'pairs' && spec.kind !== 'molds') return []
      const { out } = wallOf(spec),
        { x, y, z } = wall.at,
        at = { x: x + out.x * 0.5, y: y + 0.1, z: z + out.z * 0.5 }
      return [
        {
          wall,
          bank: BANKS[spec.kind],
          notes: notesOf(spec, wall.pairs),
          at,
          room: roomAt(sim.terrain.rooms, at)?.room ?? null,
        },
      ]
    })
    if (this.walls.length) sim.puzzles.listeners.push(e => this.world === sim && this.happened(e, sim.time))
    const { hoists } = sim.puzzles
    if (hoists.list.length) hoists.listeners.push((h, outcome) => this.world === sim && this.pulled(sim, h, outcome))
  }
  /** A lever has been pulled: what it did is heard from its rail, by whoever is near. It dies away by itself. */
  private pulled(sim: Sim, hoist: Hoist, outcome: Outcome) {
    const clip = this.from.get(HOIST.file),
      { cue, gain } = HOIST.cuts[outcome],
      k = nearness(sim.character.pos, hoist.at)
    if (!clip || k < 0.02) return
    const { g } = this.from.play(clip, cue, gain * k)
    g.gain.setTargetAtTime(0, this.from.ctx.currentTime + cue[1] - 0.5, 0.16)
  }
  /** Everybody works these out for themselves, as they happen. There are none for what was there already. */
  private happened(e: WallEvent, now: number) {
    const { wall } = e,
      own = this.walls.find(w => w.wall === wall)
    if (!own) return
    const { bank } = own,
      whole = (cue: Cue, lands: number, gain: number) =>
        this.sounding.push({ wall, kind: 'whole', file: bank.whole, cue, gain, at: now + BURST - lands, soft: 0 })
    if (e.type === 'solved') {
      whole(bank.gather, bank.lands.gather, GATHERING)
      whole(bank.bloom, bank.lands.bloom, BLOOM)
      return
    }
    const { pair } = e,
      note = own.notes[pair.n]
    if (note === undefined) return
    const add = (kind: 'rise' | 'note' | 'sigh', cue: Cue, gain: number, at: number, soft = 0) =>
        this.sounding.push({ wall, pair, kind, file: bank.notes, cue, gain, at, soft }),
      woken = this.sounding.every(s => s.pair !== pair || s.kind !== 'note' || s.at <= now)
    this.quiet(s => s.pair === pair, e.type === 'linked' ? 0.05 : 0.18)
    if (e.type === 'linked' && pair.way) {
      // Along a path the light runs from stone to stone. In a mold the metal spreads from its crucible.
      const run = pair.count ? SPREAD : runTime(pair.way.length),
        [start, length] = bank.rise[note],
        // For a short way it begins further in, and for a very long one a little after the light.
        skip = Math.max(0, bank.lands.rise - run)
      add('rise', [start + skip, length - skip], RISE, now + Math.max(0, run - bank.lands.rise), 0.12)
      add('note', bank.note[note], NOTE, now + run)
    }
    // One that was broken before its light got there has no note to let go. Of a whole path that is swept away at once, a few are enough.
    else if (woken && this.sounding.filter(s => s.kind === 'sigh' && now - s.at < 0.3).length < 3)
      add('sigh', bank.sigh[note], SIGH, now)
  }
  /** Lets go of some of what sounds. */
  private quiet(which: (s: Sounding) => boolean, fade: number) {
    const t = this.from.ctx.currentTime
    this.sounding = this.sounding.filter(s => {
      if (!which(s)) return true
      s.track?.g.gain.cancelScheduledValues(t)
      s.track?.g.gain.setTargetAtTime(0, t, fade)
      s.track?.s.stop(t + fade * 6)
      return false
    })
  }
  frame(sim: Sim, speaking: boolean) {
    this.listen(sim)
    const here = sim.character.pos
    if (sim.puzzles.hoists.list.some(h => h.at.distanceTo(here) < FETCH)) this.from.load(HOIST.file)
    if (!this.walls.length) return
    // Put up afresh, or another save loaded: nobody is told of that.
    this.quiet(s => (s.kind === 'whole' ? !s.wall.solved : s.kind !== 'sigh' && !s.pair!.way), 0.18)
    const p = sim.character.pos,
      { rooms, doors } = sim.terrain,
      open = (key: string) => doors.find(d => d.key === key)?.open ?? 1,
      quieter = speaking ? 0.6 : 1
    for (const { wall, bank, at, room } of this.walls) {
      const meters = Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z)
      if (meters < FETCH) for (const f of [bank.notes, bank.whole]) this.from.load(f)
      const k = nearness(p, at) * (room ? ambience(rooms, room, p, open) : 1) * quieter
      for (const s of this.sounding) if (s.wall === wall) this.sound(s, k, sim.time)
    }
    this.sounding = this.sounding.filter(s => sim.time < s.at + s.cue[1] && (s.begun || sim.time < s.at + LATE))
  }
  /** Begins it on time, or from where the light has got to after a pause, and keeps it as loud as it is from here. */
  private sound(s: Sounding, k: number, time: number) {
    const now = this.from.ctx.currentTime,
      late = time - s.at,
      [start, length] = s.cue
    if (s.track) {
      // Not before it begins, or it would come in twice.
      if (late > s.soft * 3) s.track.g.gain.setTargetAtTime(s.gain * k, now, 0.12)
      return
    }
    const clip = this.from.get(s.file)
    if (!clip || late < -0.3 || late >= length || (!s.begun && late > LATE)) return
    const into = Math.max(0, late),
      wait = Math.max(0, -late),
      soft = s.begun ? 0.1 : s.soft
    s.track = this.from.play(clip, [start + into, length - into], soft ? 0 : s.gain * k, 1, false, wait)
    if (soft) s.track.g.gain.setTargetAtTime(s.gain * k, now + wait, soft / 2)
    s.begun = true
  }
  /** For a pause. What was sounding goes on from where the light is. */
  stop() {
    const t = this.from.ctx.currentTime
    for (const s of this.sounding) {
      s.track?.s.stop(t + 0.14)
      s.track = undefined
    }
  }
}
