import type { Sim } from './sim.ts'
import { carried } from './person.ts'

/** Clockwise from the top of the wheel. A dance continues until the player stops it. */
export const EMOTES = {
  wave: { name: 'Wave', seconds: 2.35 },
  cheer: { name: 'Cheer', seconds: 2.05 },
  dance: { name: 'Dance', seconds: Infinity },
  clap: { name: 'Clap', seconds: 2.3 },
  bow: { name: 'Bow', seconds: 2.15 },
  laugh: { name: 'Laugh', seconds: 2.4 },
  shrug: { name: 'Shrug', seconds: 2.15 },
  point: { name: 'Point', seconds: 2.6 },
} as const
export type Emote = keyof typeof EMOTES
export const MOVES = Object.keys(EMOTES) as Emote[]
export const isEmote = (id: unknown): id is Emote => typeof id === 'string' && Object.hasOwn(EMOTES, id)

/** How close friends must be to hear a gesture or be picked by the crosshair, in meters. */
export const EMOTE_RANGE = 18

/** The dance recording repeats every eight bars. Each planted foot lands on a beat. */
export const BEAT = 60 / 120
export const DANCE_SECONDS = 32 * BEAT
export const CLAP_FIRST = 0.42
export const CLAP_STEP = 0.355

/** A direction for the artwork only. An emote never moves or turns a collider. */
export interface EmotePlay {
  move: Emote
  start: number
  yaw: number
  pitch: number
}

function person(sim: Sim, id: number) {
  return sim.battle ? sim.battle.of(id)?.body : id === 0 ? sim.character : sim.others.get(id)
}

export function freeToEmote(sim: Sim, id: number, c = person(sim, id)) {
  if (!c || c.seat || carried(c) || c.flying || c.gliding || c.swimming) return false
  const battle = sim.battle
  if (battle) {
    const f = battle.of(id)
    return (
      !!f &&
      (battle.phase === 'rest' || battle.phase === 'wave' || battle.phase === 'play') &&
      !f.down &&
      !f.blocking &&
      !f.deed &&
      !f.intent.help &&
      !battle.on(f, 'hurt') &&
      !battle.on(f, 'stun')
    )
  }
  return !sim.match || (sim.match.phase === 'build' && !!sim.match.of(id))
}

/** Short-lived performances run on the island clock. Only changes need to go over the wire. */
export class Emotes {
  readonly playing = new Map<number, EmotePlay>()
  revision = 0

  start(id: number, move: Emote, yaw: number, now: number, pitch = 0) {
    this.playing.set(id, { move, yaw, pitch, start: now })
    this.revision++
  }
  stop(id: number) {
    if (this.playing.delete(id)) this.revision++
  }
  step(sim: Sim) {
    if (!this.playing.size) return
    for (const [id, p] of this.playing) {
      const age = sim.time - p.start
      const c = person(sim, id)
      // Allow the last walking sample to reach the host when a guest stops to wave.
      if (
        age >= EMOTES[p.move].seconds ||
        !c ||
        !freeToEmote(sim, id, c) ||
        (age > (id === 0 ? 0.1 : 0.25) && (!c.grounded || Math.hypot(c.vel.x, c.vel.z) > 0.7))
      )
        this.stop(id)
    }
  }
}
