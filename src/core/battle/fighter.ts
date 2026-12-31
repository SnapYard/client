import { Vector3 } from 'three'
import type { Character } from '../character.ts'
import type { ContestSpec, FlagEvent } from '../contest.ts'
import type { DefenseKind } from '../defenses.ts'
import type { Blow, Hero } from '../heroes.ts'
import type { Foe } from '../horde.ts'

// The words a battle is told in: what a fighter is and wants, and what flies, lies about and happens.

/** A battle that heroes fight together against waves of foes. */
export interface BattleSpec {
  /** Where the heroes begin. */
  start: [number, number]
  /** Players against each other, and no horde. */
  contest?: ContestSpec
  /** Where foes come from. */
  gates?: [number, number][]
  /** Fortified entrances with warning fires and shutters for successive groups. */
  gatehouses?: boolean
  waves?: number
  /** How far along the first wave already is, and how much further each one after it: 1 and 1 begin gently. */
  first?: number
  climb?: number
  /**
   * Added to how hard each wave is, from the first, where a steady climb would leave some too easy. It brings no
   * more of those that fly: a castle's defenses cannot thin them, so every one more is one more on the heroes.
   */
  more?: number[]
  /** Seconds between waves. */
  rest?: number
  /** A light that must not go out, which is what the foes are after. The rest needs it. */
  beacon?: [number, number]
  /** The middle of a gateway 7.7 m wide, running along x, that a gate shuts. Foes come from its -z side. */
  gate?: [number, number]
  /** Foot and top of every place foes can put a ladder: x, z, x, z. */
  ladders?: [number, number, number, number][]
  /** Where heroes can put up defenses between waves. */
  sites?: { kind: DefenseKind; x: number; z: number }[]
  /** Corners of the ground that foes and bots find their way over: x, z, x, z. The beacon, a contest and gatehouses need it. */
  field?: [number, number, number, number]
}
export type BattlePhase = 'lobby' | 'rest' | 'wave' | 'play' | 'won' | 'lost' | 'drawn'

/** What somebody is trying to do, from the keys or from a bot's head. Presses stay until they are taken. */
export interface Intent {
  x: number
  z: number
  jump: boolean
  /** The place in the world under the crosshair. */
  aim: Vector3
  attack: boolean
  alt: boolean
  help: boolean
  dodge: boolean
  skill: [boolean, boolean, boolean]
  /** One tap for a shield all around. */
  shield: boolean
  /** Seconds that one click still counts for, so that a click during a swing brings the next one. */
  tap: number
  /** Whether they keep turned to where they aim whatever way they walk: somebody with a target, whose view never turns. */
  watch: boolean
}
/** How long a click counts. */
export const TAP = 0.5
/** How near you must be to help somebody up, and how many seconds it takes. */
export const HELP = { reach: 2.4, time: 2.5 }
export const idle = (): Intent => ({
  x: 0,
  z: 0,
  jump: false,
  aim: new Vector3(),
  attack: false,
  alt: false,
  help: false,
  dodge: false,
  skill: [false, false, false],
  shield: false,
  tap: 0,
  watch: false,
})
/** What somebody is in the middle of. */
export interface Deed {
  do: 'swing' | 'draw' | 'cast' | 'leap' | 'grapple' | 'dodge' | 'skill'
  t: number
  end: number
  blow?: Blow
  n?: number
  struck?: boolean
  /** Whether the blade has begun to come down, and how long it is still caught in somebody. */
  loud?: boolean
  caught?: number
  to?: Vector3
  dx?: number
  dz?: number
}
/** What a fighter keeps in mind from step to step. Nothing that draws a battle needs it. */
export interface Mind {
  /** Where a foe last stood clear of walls and rocks. */
  clear: Vector3 | null
  combo: number
  since: number
  /** For foes and bots: who they are after. */
  target: Fighter | null
  mind: number
  near: boolean
  turn: number
  floor: number
  /** Seconds a press has been waiting for something else to finish. */
  press: number
  /** For foes in the arena: which way they were going when they last looked, and whether they saw who they are after. */
  course: [number, number]
  sight: boolean
}
/** Anyone who can hit and be hit. Heroes and foes differ only in who moves them, so any side may fight any other. */
export interface Fighter extends Mind {
  id: number
  /** 0 defends. Others of the same number are friends. */
  side: number
  hero: Hero | null
  foe: Foe | null
  /** For what the heroes defend, instead of either, and half its width along x if it is long. */
  thing: 'gate' | 'beacon' | null
  wide: number
  /** The ladder it means to climb, or -1, and whether it is on it. */
  ladder: number
  climbs: boolean
  /** Coins to spend. */
  coins: number
  /** For heroes: the figure that walks, and what is wanted of it. `player` is who plays it, or null for a bot. */
  body: Character | null
  intent: Intent
  player: number | null
  readonly pos: Vector3
  readonly prev: Vector3
  readonly vel: Vector3
  yaw: number
  radius: number
  tall: number
  health: number
  max: number
  /** How much more their guard can take, up to 100. */
  guard: number
  blocking: boolean
  raised: number
  deed: Deed | null
  /** Seconds until each skill is ready, how full the third is from 0 to 1, and until the next dodge. */
  wait: [number, number]
  charge: number
  dodge: number
  /** Seconds until a shield from one tap can go up again. */
  recharge: number
  /** Until when each of these lasts. */
  until: Record<
    | 'stun'
    | 'floor'
    | 'hold'
    | 'unseen'
    | 'safe'
    | 'rage'
    | 'hawk'
    | 'cry'
    | 'weak'
    | 'hurt'
    | 'crack'
    | 'bare'
    | 'shield',
    number
  >
  /** Up to when rage has given all the health it may. */
  fed: number
  /** Heavy blows taken on stone skin since it last cracked, and whether a shaman's ward was on them just now. */
  chips: number
  ward: boolean
  /** A hero with no health left, and how far a friend has got with helping them up, from 0 to 1. */
  down: boolean
  help: number
  /** In a contest: seconds until a fallen hero is back at camp, and flags brought home. */
  back: number
  flags: number
  air: boolean
  beaten: number
  saved: number
}
/** A place for a defense, and what has been put there. Level 0 is nothing yet. */
export interface Site {
  kind: DefenseKind
  pos: Vector3
  level: number
  wait: number
  yaw: number
  /** When it last did something. */ used: number
}
export interface Shot {
  id: number
  by: Fighter
  kind: 'arrow' | 'bolt' | 'dart' | 'hex' | 'lance'
  pos: Vector3
  prev: Vector3
  vel: Vector3
  damage: number
  fall: number
  through: boolean
  hit: Set<Fighter>
  left: number
  /** Whom a player shot at, and where on them. It bends after them if they move. */
  mark?: { who: Fighter; x: number; y: number; z: number } | null
}
export interface Zone {
  id: number
  by: Fighter
  kind: 'smoke' | 'snare' | 'dome' | 'volley' | 'meteor' | 'wave' | 'slam' | 'fire'
  at: Vector3
  r: number
  born: number
  until: number
  next: number
  used: boolean
}
/** How a hit can turn out. What a host tells of is checked against this list. */
export const HOWS = ['hit', 'blocked', 'warded', 'stone', 'critical', 'broke', 'parried'] as const
export type How = (typeof HOWS)[number]
export type BattleNews =
  | { type: 'phase' }
  | { type: 'swing' | 'shoot' | 'dodge' | 'draw'; who: Fighter }
  | {
      type: 'hit'
      who: Fighter
      by: Fighter | null
      at: Vector3
      amount: number
      how: How
    }
  | { type: 'built'; who: Fighter; site: Site }
  | { type: 'ladder'; at: Vector3 }
  | { type: 'flag'; what: FlagEvent; who: Fighter | null; at: Vector3 }
  | { type: 'back'; who: Fighter }
  | { type: 'crack' | 'fresh'; who: Fighter }
  | { type: 'fall' | 'rise'; who: Fighter }
  | { type: 'skill'; who: Fighter; skill: string; at: Vector3 }
  | { type: 'boom'; at: Vector3; r: number }

/** Somebody new, neither hero nor foe yet. */
export function newFighter(id: number, side: number, at: Vector3): Fighter {
  return {
    id,
    side,
    hero: null,
    foe: null,
    thing: null,
    wide: 0,
    ladder: -1,
    climbs: false,
    clear: null,
    coins: 0,
    body: null,
    intent: idle(),
    player: null,
    pos: at.clone(),
    prev: at.clone(),
    vel: new Vector3(),
    yaw: 0,
    radius: 0.36,
    tall: 1.7,
    health: 1,
    max: 1,
    guard: 100,
    blocking: false,
    raised: 0,
    deed: null,
    wait: [0, 0],
    charge: 0,
    dodge: 0,
    fed: 0,
    until: {
      stun: 0,
      floor: 0,
      hold: 0,
      unseen: 0,
      safe: 0,
      rage: 0,
      hawk: 0,
      cry: 0,
      weak: 0,
      hurt: 0,
      crack: 0,
      bare: 0,
      shield: 0,
    },
    recharge: 0,
    chips: 0,
    ward: false,
    combo: 0,
    since: 9,
    down: false,
    help: 0,
    back: 0,
    flags: 0,
    target: null,
    mind: 0,
    near: false,
    turn: Math.random() < 0.5 ? -1 : 1,
    floor: 0,
    air: false,
    beaten: 0,
    saved: 0,
    press: 0,
    course: [0, 0],
    sight: true,
  }
}
