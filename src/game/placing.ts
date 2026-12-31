import { type PerspectiveCamera, Vector3 } from 'three'
import type { Fighter } from '../core/battle/fighter.ts'
import { groundAt } from '../core/battle/space.ts'
import { castOf } from '../core/heroes.ts'
import type { Game } from './game.ts'
import { map, sound } from './page.ts'
import { circle } from './target.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'above' | 'clock' | 'fighting' | 'playing' | 'sim' | 'stage'>>

type Slot = 0 | 1 | 2

const _dir = new Vector3()

/** With fingers there is no crosshair to say where a snare goes. Its button gets it ready, and a tap on the ground puts it down. The button again changes your mind. */
export class Placing {
  readonly game: Needs
  /** Which skill is waiting for a place. */
  slot: Slot | null = null
  /** Where it would go now. There is no such place until a finger is down. */
  private readonly at = new Vector3()
  private known = false
  /** Where the last one was put, until it is there. */
  private sent: { slot: Slot; at: Vector3; until: number } | null = null
  constructor(game: Needs) {
    this.game = game
  }
  /** Whether a skill wants to be told where. */
  asks(me: Fighter, n: number) {
    return this.game.above.on && me.hero!.skills[n]?.id === 'snare'
  }
  private get cast() {
    return castOf(this.game.fighting.me!.hero!.skills[this.slot!])!
  }
  toggle(n: Slot) {
    this.set(this.slot === n ? null : n)
    sound.tick()
  }
  cancel() {
    if (this.slot !== null) this.set(null)
  }
  private set(n: Slot | null) {
    this.slot = n
    this.known = false
    if (n === null) delete document.body.dataset.placing
    else document.body.dataset.placing = String(n)
  }
  update() {
    const { game: g } = this,
      me = g.fighting.me
    if (this.slot === null) return
    if (!me || !g.playing || me.down || map.isOpen || !this.asks(me, this.slot)) this.cancel()
  }
  /** Points at a place on the screen, from -1 to 1 each way. */
  point(x: number, y: number) {
    const { game: g } = this,
      me = g.fighting.me!,
      c = g.stage.camera
    if (this.slot === null) return
    c.updateMatrixWorld()
    _dir.set(x, y, 0.5).unproject(c).sub(c.position).normalize()
    const who = g.fighting.along(this.at, c.position, _dir)
    if (who) this.at.copy(who.pos)
    const d = Math.hypot(this.at.x - me.pos.x, this.at.z - me.pos.z),
      most = this.cast.reach
    if (d > most) this.at.lerpVectors(me.pos, this.at, most / d)
    this.at.y = Math.min(this.at.y, me.pos.y + 6)
    const ground = groundAt(g.sim.battle!, this.at)
    if (ground !== null) this.at.y = ground
    this.known = true
  }
  /** Puts it down where it points. */
  place() {
    const { slot, game: g } = this
    if (slot === null || !this.known) return
    g.fighting.me!.intent.skill[slot] = true
    this.sent = { slot, at: this.at.clone(), until: g.clock + 0.5 }
    this.set(null)
  }
  aim(out: Vector3) {
    const { sent, game: g } = this
    if (!sent) return false
    if (g.clock > sent.until || !g.fighting.me!.intent.skill[sent.slot]) {
      this.sent = null
      return false
    }
    out.copy(sent.at)
    return true
  }
  /** The ground it would cover, and how far it can go. */
  drawing(c: PerspectiveCamera) {
    if (this.slot === null) return null
    const { reach, wide } = this.cast
    return {
      area: this.known ? circle(this.at, wide, c) : null,
      ring: circle(this.game.fighting.me!.pos, reach, c),
    }
  }
}
