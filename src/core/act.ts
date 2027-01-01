import { buy, fire, hero, ready, scrap } from './act/games.ts'
import { assemble, channel, flip, key, launch, press, reverse, service, take, want } from './act/machines.ts'
import { chip, lift, move, place, raze, redo, release, remove, stamp, undo, unground } from './act/pieces.ts'
import { drum, home } from './act/travel.ts'
import { askedBy, NO, nums, type Asked, type Of, OK, unit } from './act/asked.ts'
import { consolePoint, consoleReach, type Dispatch } from './engineering/freight.ts'
import { placement, stock } from './engineering/delivery.ts'
import type { WorkshopAct, Engineering } from './engineering.ts'
import type { FootballAct } from './football.ts'
import type { Boat } from './boatyard.ts'
import type { Car } from './garage-cars.ts'
import { placeDen, type Plot } from './dens.ts'
import type { Home } from './pip-homes.ts'
import { Quaternion, Vector3 } from 'three'
import type { FlyKey, Part } from './build.ts'
import { colorIndex, isColor } from './catalog.ts'
import { freeToEmote, isEmote, type Emote } from './emotes.ts'
import type { Hero } from './heroes.ts'
import type { KitBuild } from './kit.ts'
import type { Sim } from './sim.ts'

type At = [id: number, link: number]
type Three = [number, number, number]
type Four = [number, number, number, number]
/** Everything a player can do to the shared world, as plain data, so that it can be asked for from another computer. */
export type Act =
  | FootballAct
  | WorkshopAct
  | Dispatch
  | { do: 'emote'; move: Emote | null; yaw: number; pitch?: number }
  | {
      do: 'place'
      benchVersion?: number
      def: string
      color: number
      pos: Three
      quat: Four
      /** The loose build it goes on, 0 for the ground's own grid. */ group: number
      clip: At | 'ground' | null
    }
  | { do: 'remove'; id: number; benchVersion?: number }
  /** Takes a piece, by its place in the blueprint, off a building that still stands whole. */
  | { do: 'chip'; building: number; piece: number }
  /** Takes away one of the island's buildings, or whatever is left of it. */
  | { do: 'raze'; building: number }
  | { do: 'move'; id: number; by: Three }
  /** `rows` is how high its walls are, in bricks: as few as there can be unless it says so. */
  | ({ do: 'den'; style: Home; rows?: number } & Plot)
  | { do: 'stamp'; kit: KitBuild; turns: number; at: Three }
  | { do: 'release' | 'unground'; at: At }
  | { do: 'service'; seat: number; bench: number; action: 'repair' | 'lower' | 'paint' }
  | { do: 'launch'; boat: Boat; port?: boolean }
  /** Takes a found ship out of its berth, and says whether we have still to take it, by the key of its find. */
  | { do: 'take'; find: string }
  | { do: 'want'; find: string; on: boolean }
  | { do: 'assemble'; bench: number; car: Car }
  | { do: 'lift'; at: At; color: number }
  /** Pulls the lever of a hoist, by the key of its puzzle. */
  | { do: 'pull'; rig: string }
  | { do: 'undo' | 'redo' }
  /** Goes back to the start of an open world. It names nobody: whoever asks goes. */
  | { do: 'home' }
  | { do: 'drum' }
  | { do: 'channel'; id: number; n: number }
  | { do: 'key'; id: number; key: FlyKey; channels: number[] }
  | { do: 'press'; seat: number; n: number | null }
  | { do: 'reverse'; seat: number; n: number }
  | { do: 'flip'; seat: number }
  // In a battle: another hero, and a defense, by its place in the list of sites.
  | { do: 'hero'; id: Hero['id'] }
  | { do: 'buy'; site: number }
  // In a match.
  | { do: 'ready' | 'scrap' }
  | { do: 'fire'; yaw: number; pitch: number; power: number }
export interface Actor {
  id: number
  pos: Vector3
  seat: Part | null
  /** On this computer, where the snapping has already been checked. */ here?: boolean
}
/** Why it could not be done, or an empty string, and the parts it made. */
export interface Done {
  why: string
  parts?: Part[]
}

const whole = (n: unknown) => Number.isInteger(n)

/** Does what a player asks, if it makes sense. Safe to give anything, from anyone who is not `here`. */
export function act(sim: Sim, who: Actor, a: Act): Done {
  if (!a || typeof a !== 'object') return NO
  if (sim.football) return a.do === 'football' ? { why: sim.football.ask(who.id, a.request) } : NO
  if (a.do === 'emote') return emote(sim, who, a)
  if (a.do === 'dispatch') {
    if (!sim.engineering || who.seat || who.pos.distanceToSquared(consolePoint) > (consoleReach + 0.7) ** 2) return NO
    return { why: sim.engineering.freight.send(a) }
  }
  if (sim.engineering) return atBench(sim.engineering, who.id, a)
  if (a.do === 'workshop' || 'benchVersion' in a) return NO
  // A piece and one of its halves, by number: nothing else is looked up by whoever reads it below.
  if (a.do === 'place' && a.clip instanceof Array && !(whole(a.clip[0]) && whole(a.clip[1]))) return NO
  return sim.puzzles.hoists.ask(who, a) ?? changeWorld(sim, who, a)
}

/** The ordinary piece bar drives First Delivery. A stamped kit, garage car or
 * unversioned placement never gets into the island or another bench's history. */
function atBench(lab: Engineering, who: number, a: Act): Done {
  if (a.do === 'workshop') return { why: lab.ask(who, a) }
  if ((a.do !== 'place' && a.do !== 'remove') || a.benchVersion === undefined)
    return { why: 'Use the parts at this workbench' }
  const request = { do: 'workshop', job: 'delivery', version: a.benchVersion } as const
  if (a.do === 'remove') return { why: lab.ask(who, { ...request, action: 'remove', index: a.id }) }
  if (
    a.group !== 0 ||
    a.clip !== null ||
    !isColor(a.color) ||
    !nums(a.pos, 3, 10) ||
    !nums(a.quat, 4, 1.01) ||
    !unit(a.quat)
  )
    return NO
  const piece = placement(a.def, new Vector3(...a.pos), new Quaternion(...a.quat))
  return piece && colorIndex(stock[piece[0]].paint) === a.color
    ? { why: lab.ask(who, { ...request, action: 'place', piece }) }
    : { why: 'Use a tray piece on the studs' }
}

/** The kinds that `act` answers itself, or leaves to the game or the hoist that they are for. */
type Elsewhere = FootballAct['do'] | WorkshopAct['do'] | Dispatch['do'] | 'emote' | 'pull'
/**
 * What does each of the others. A new kind goes in `Act` above, and has a function in one of the files in `act/` and its line here:
 * `tsc` finds it if it has none. All of it is written by a stranger, so each function checks what it uses.
 */
const DOES: { [K in Exclude<Act['do'], Elsewhere>]: (asked: Asked, a: Of<K>) => Done } = {
  // Pieces and builds.
  place,
  remove,
  move,
  chip,
  raze,
  stamp,
  den: ({ sim, who }, a) => (who.here && who.id === 0 && !who.seat ? placeDen(sim, who.pos, a.style, a, a.rows) : NO),
  release,
  unground,
  lift,
  undo,
  redo,
  // Machines, and what they come from.
  channel,
  key,
  press,
  reverse,
  flip,
  service,
  assemble,
  launch,
  take,
  want,
  // Our own figure.
  home,
  drum,
  // Battles and matches.
  hero,
  buy,
  ready,
  scrap,
  fire,
}

function changeWorld(sim: Sim, who: Actor, a: Act): Done {
  const { build } = sim,
    was = build.actor
  build.actor = who.id
  try {
    const no = sim.match?.refuses(who.id, a) ?? sim.battle?.refuses(who.id, a)
    if (no) return { why: no }
    // A stranger may call it `constructor`, or a list, and then there is nothing.
    if (typeof a.do !== 'string' || !Object.hasOwn(DOES, a.do)) return NO
    return (DOES as Record<string, (asked: Asked, a: Act) => Done>)[a.do](askedBy(sim, who), a)
  } finally {
    build.actor = was
  }
}

/** A gesture can always be stopped, even if the match has just finished. */
function emote(sim: Sim, who: Actor, a: Extract<Act, { do: 'emote' }>): Done {
  if (a.move === null) sim.emotes.stop(who.id)
  else {
    const pitch = a.pitch === undefined ? 0 : a.pitch
    if (
      !isEmote(a.move) ||
      !Number.isFinite(a.yaw) ||
      Math.abs(a.yaw) > Math.PI ||
      !Number.isFinite(pitch) ||
      Math.abs(pitch) > Math.PI / 2
    )
      return NO
    if (who.seat || !freeToEmote(sim, who.id)) return { why: 'Finish your move first' }
    sim.emotes.start(who.id, a.move, a.yaw, sim.time, pitch)
  }
  return OK
}
