import type { QuestState } from '../core/people.ts'
import { BURST } from '../core/puzzles/pairs.ts'
import type { Progress } from '../core/solving.ts'
import { OPENING } from '../core/terrain/doors.ts'
import type { Offshore } from '../core/terrain/offshore.ts'
import { ODELL } from './forge-cuts.ts'
import { openFile, openFor } from './open.ts'
import type { Cue, Recordings, Track } from './recordings.ts'
import { aside, nearness } from './room-levels.ts'
import { WREN } from './skyworks-cuts.ts'
import { SAHRA } from './temple-cuts.ts'
import { FINN } from './tide-cuts.ts'

/** What somebody can be heard to say: at each turn of their quest, on its being taken, when a puzzle is full and still not right, and to call back whoever has solved it. */
export type Line = QuestState | 'taken' | 'stuck' | 'call'
/** The recorded voices there are. A destination's file gives one to whoever has lines. A line that is not here is only read. */
const VOICES: Record<string, { file: string; cuts: Partial<Record<Line, Cue>> }> = {
  'captain-finn': {
    file: 'captain-finn.mp3',
    cuts: { offer: FINN.ahoy, taken: FINN.castOff, helping: FINN.reminder, ready: FINN.thanks, done: FINN.greet },
  },
  'priestess-sahra': {
    file: 'priestess-sahra.mp3',
    cuts: {
      offer: SAHRA.offer,
      taken: SAHRA.taken,
      helping: SAHRA.helping,
      stuck: SAHRA.stuck,
      call: SAHRA.call,
      ready: SAHRA.ready,
      done: SAHRA.greet,
    },
  },
  'forgemaster-odell': {
    file: 'forgemaster-odell.mp3',
    cuts: {
      offer: ODELL.offer,
      taken: ODELL.taken,
      helping: ODELL.helping,
      stuck: ODELL.stuck,
      call: ODELL.call,
      ready: ODELL.ready,
      done: ODELL.greet,
    },
  },
  'rigger-wren': {
    file: 'rigger-wren.mp3',
    cuts: {
      offer: WREN.offer,
      taken: WREN.taken,
      helping: WREN.helping,
      stuck: WREN.stuck,
      call: WREN.call,
      ready: WREN.ready,
      done: WREN.greet,
    },
  },
}
for (const { name, lines } of openFor('voice')) VOICES[name] ??= { file: openFile(name), cuts: lines }
export const recordedVoices = Object.keys(VOICES)
/** Nothing for anybody who has no recorded voice. One that is wanted has no other to speak for it: it would say somebody else's words. */
const voiceIn = (voice: string | undefined) => (voice && Object.hasOwn(VOICES, voice) ? VOICES[voice] : undefined)
/** The recording of a line, and where it is in there, if there is one. */
export function lineOf(voice: string | undefined, line: Line): { file: string; cue: Cue } | undefined {
  const who = voiceIn(voice),
    cue = who?.cuts[line]
  return cue && { file: who!.file, cue }
}
/** The recordings of whoever lives close enough to be met soon. */
export const voicesNear = (lands: readonly Offshore[], p: { x: number; z: number }) =>
  lands
    .filter(v => Math.hypot(p.x - v.x, p.z - v.z) < 200)
    .flatMap(v => (v.spec.people ?? []).flatMap(who => voiceIn(who.voice)?.file ?? []))

/** Seconds after a puzzle is solved that whoever set it calls. On a wall of pairs the door has come to rest by then, and what is left
 * of the bloom is far below a voice. A door that takes longer than most is let come to rest, for so many seconds. */
const CALLS = 10.5,
  RESTS = 1,
  PLAIN = 3
/** When somebody is called back for their thanks: once for each time that a puzzle is solved before them, and never over another line. */
export class Calling {
  private wall?: Pick<Progress, 'solved' | 'solvedAt' | 'pairs'>
  private at = 0
  /** It has just been solved, and thanks are waiting for whoever hears this. `opening` is how many seconds its door takes. */
  solved(wall: Pick<Progress, 'solved' | 'solvedAt' | 'pairs' | 'rig'>, opening = OPENING) {
    this.wall = wall
    // What a hoist raises is watched all the way up.
    const plain = wall.rig ? opening + RESTS : PLAIN
    this.at = wall.solvedAt + (wall.pairs.length ? Math.max(CALLS, BURST + opening + RESTS) : plain)
  }
  /** Whether to call now. `wanted` says that the thanks still wait and are within earshot, and `busy` that something else is heard that wants to be listened to. */
  now(time: number, wanted: boolean, busy: boolean) {
    const { wall } = this
    if (!wall) return false
    const late = time - this.at,
      on = wanted && wall.solved && late < 6
    if (on && (late < 0 || busy)) return false
    this.wall = undefined
    return on
  }
}

type Point = { x: number; y: number; z: number }
/** One person speaks at a time. */
export class Voices {
  private readonly from: Recordings
  private speech?: Track & { from?: Point; side?: StereoPannerNode }
  private queued?: { voice: string; line: Line; until: number; from?: Point }
  constructor(from: Recordings) {
    this.from = from
  }
  get speaking() {
    return !!this.speech
  }
  hush() {
    this.queued = undefined
    if (!this.speech) return
    const t = this.from.ctx.currentTime
    this.speech.g.gain.setTargetAtTime(0, t, 0.008)
    this.speech.s.stop(t + 0.05)
    this.speech = undefined
  }
  /** `from` is where they stand, for a line that is called from there. All others are said to your face. */
  say(voice: string | undefined, line: Line, from?: Point) {
    this.hush()
    const said = lineOf(voice, line)
    if (!voice || !said) return
    const clip = this.from.get(said.file)
    if (!clip) {
      this.from.load(said.file)
      this.queued = { voice, line, until: this.from.ctx.currentTime + 1.25, from }
      return
    }
    const track = this.from.play(clip, said.cue, from ? 0 : 1.6)
    this.speech = { ...track, from }
    if (from) {
      const side = (this.speech.side = this.from.ctx.createStereoPanner())
      track.g.disconnect()
      track.g.connect(side).connect(this.from.out)
      if (this.from.echo) track.g.connect(this.from.echo)
    }
    track.s.onended = () => {
      if (this.speech?.s === track.s) this.speech = undefined
    }
  }
  /** Fetches the voices of the people nearby, and says what was waiting for one. */
  frame(lands: readonly Offshore[], p: Point, yaw: number) {
    const { speech } = this
    if (speech?.from && speech.side) {
      const now = this.from.ctx.currentTime
      speech.g.gain.setTargetAtTime(1.6 * nearness(p, speech.from), now, 0.02)
      speech.side.pan.setTargetAtTime(aside(speech.from, p, yaw), now, 0.03)
    }
    for (const file of voicesNear(lands, p)) this.from.load(file)
    const waiting = this.queued
    if (!waiting || !this.from.get(lineOf(waiting.voice, waiting.line)!.file)) return
    this.queued = undefined
    if (this.from.ctx.currentTime < waiting.until) this.say(waiting.voice, waiting.line, waiting.from)
  }
}
