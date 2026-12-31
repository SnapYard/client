import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import type { Character } from '../character.ts'
import type { Hero, HeroId } from '../heroes.ts'
import { idle, type Fighter } from './fighter.ts'
import { gather } from './lineup.ts'

const NAMES: Record<HeroId, string[]> = {
  rogue: ['Nettle', 'Thimble', 'Bramble'],
  berserker: ['Brunn', 'Hilda', 'Gorm'],
  ranger: ['Rowan', 'Alder', 'Wren'],
  wizard: ['Wizard'],
}
const RIVAL_NAMES = ['Ash', 'Sorrel', 'Ragna', 'Thorn']
/** What a hero is called while a bot plays it. The raiders of a contest are four, by their forts. */
export const nameOf = (id: Hero['id'], n: number) =>
  id === 'raider' ? RIVAL_NAMES[n] : NAMES[id][Math.floor(Math.random() * NAMES[id].length)]

/** Who plays each hero: the player at this computer, one elsewhere, or a bot. */
export class Players {
  private readonly battle: Battle
  /** Each hero's own figure, for whenever it is not played at this computer. */
  private readonly figures: Character[]
  /** What the bots are called, and the players who have said so. */
  private readonly bots: string[]
  private readonly called = new Map<number, string>()

  constructor(battle: Battle) {
    this.battle = battle
    this.figures = battle.heroes.map(f => f.body!)
    this.bots = [...battle.names]
  }
  /** Whoever this player is, or null while they have not chosen. */
  of(player: number) {
    return this.battle.heroes.find(h => h.player === player) ?? null
  }
  /** Takes a hero, if nobody else has. Bots play the rest. */
  choose(id: Hero['id'], player = this.battle.me) {
    const f = this.battle.heroes.find(h => h.hero!.id === id && (h.player === null || h.player === player)),
      was = this.of(player)
    if (!f || (this.battle.phase !== 'lobby' && was)) return false
    if (was) this.give(was, null)
    this.give(f, player)
    if (this.battle.phase === 'lobby') gather(this.battle)
    return true
  }
  /** Lets a player in, in place of the first bot. */
  join(player: number, name: string) {
    this.call(player, name)
    const f = this.of(player) ?? this.battle.heroes.find(h => h.player === null)
    return !!f && (f.player === player || this.choose(f.hero!.id, player))
  }
  /** A player has gone, and a bot takes over where they stood. */
  leave(player: number) {
    this.called.delete(player)
    const f = this.of(player)
    if (f) this.give(f, null)
  }
  /** What a player is called. */
  call(player: number, name: string) {
    this.called.set(player, name)
    this.battle.heroes.forEach((f, n) => {
      if (f.player === player) this.battle.names[n] = name
    })
  }
  /** Changes who plays a hero: a player, or a bot for null. */
  give(f: Fighter, player: number | null) {
    const n = this.battle.heroes.indexOf(f),
      own = this.figures[n],
      { character } = this.battle.sim
    f.player = player
    f.intent = idle()
    this.battle.names[n] = (player === null ? null : this.called.get(player)) ?? this.bots[n]
    if (player === this.battle.me) {
      if (f.body !== character) own.teleport(new Vector3(0, -8, 0))
      f.body = character
    } else if (f.body === character) {
      f.body = own
      own.teleport(f.pos)
    }
  }
}
