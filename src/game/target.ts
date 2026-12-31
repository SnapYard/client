import { type PerspectiveCamera, Vector3 } from 'three'
import type { Fighter } from '../core/battle/fighter.ts'
import { castOf } from '../core/heroes.ts'
import { sound } from './page.ts'
import type { Game } from './game.ts'
import { ahead } from '../render/ahead.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'above' | 'clock' | 'eye' | 'fighting' | 'sim' | 'stage' | 'view'>> & Pick<Game, 'yaw'>

/** Meters within which Tab finds enemies, and how close to the edge of the screen, where 1 is the edge. */
const NEAR = 45,
  EDGE = 0.92
/** Seconds a target may be behind something before the crosshair takes over again. */
const PATIENCE = 1.2
/** While you shoot, the view turns after a target further than this from the middle, unless you turn it yourself. */
const LOOSE = 0.14

const _at = new Vector3(),
  _dir = new Vector3(),
  _p = new Vector3()

/** Where a place is on the screen, in pixels, or null when it is behind you. */
function onto(x: number, y: number, z: number, c: PerspectiveCamera) {
  _p.set(x, y, z).project(c)
  return !ahead(_p) ? null : { x: ((_p.x + 1) / 2) * innerWidth, y: ((1 - _p.y) / 2) * innerHeight }
}
/** A round on the ground as it is on the screen, or null when some of it is behind you. */
export function circle(at: Vector3, r: number, c: PerspectiveCamera) {
  const all = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2
    return onto(at.x + Math.sin(a) * r, at.y + 0.05, at.z + Math.cos(a) * r, c)
  }).filter(s => s !== null)
  return all.length === 40 ? all : null
}

/** The enemy you have picked: with Tab, or with a tap on a touch screen. They stay the target until they are dead, or you pick another. */
export class Target {
  readonly game: Needs
  who: Fighter | null = null
  /** Whether they can be seen now. With a mouse nothing goes at somebody you cannot see. */
  seen = false
  /** Who Tab has already been to on this round of them all. */
  private readonly been = new Set<Fighter>()
  private look = 0
  /** How long they have been out of sight behind something. */
  private lost = 0
  constructor(game: Needs) {
    this.game = game
  }
  set(f: Fighter) {
    if (f !== this.who) sound.tick()
    this.who = f
    this.seen = true
    this.look = 0.1
    this.lost = 0
  }
  /** On to the next one in sight, starting with whoever is closest to the crosshair. */
  next() {
    const { game: g } = this,
      me = g.fighting.me!
    if (this.who) this.been.add(this.who)
    const all = [...g.sim.battle!.against(me)].filter(f => f.pos.distanceTo(me.pos) < NEAR && this.sees(f))
    let left = all.filter(f => !this.been.has(f))
    if (!left.length) {
      this.been.clear()
      left = all.filter(f => f !== this.who)
    }
    const off = (f: Fighter) => this.onScreen(f, g.stage.camera).setZ(0).length(),
      to = left.map(f => ({ f, d: off(f) })).sort((a, b) => a.d - b.d)[0]
    if (to) this.set(to.f)
    else if (!this.who) sound.deny()
  }
  /** The middle of somebody's body. */
  private middle(f: Fighter, out: Vector3) {
    out.copy(f.pos)
    out.y += f.tall * 0.5
    return out
  }
  /** From -1 to 1 across the screen, and beyond 1 in z when behind you. */
  private onScreen(f: Fighter, c: PerspectiveCamera) {
    return this.middle(f, _p).project(c)
  }
  private inView(f: Fighter, edge: number) {
    const s = this.onScreen(f, this.game.stage.camera)
    return ahead(s) && Math.abs(s.x) < edge && Math.abs(s.y) < edge
  }
  private sees(f: Fighter) {
    return !this.game.sim.battle!.on(f, 'unseen') && this.inView(f, EDGE) && this.clear(f)
  }
  /** Whether no wall is in between. */
  private clear(f: Fighter) {
    const { game: g } = this,
      to = this.middle(f, _p),
      d = to.distanceTo(g.eye),
      // Somebody else in the way hides nobody. A wall does.
      other = g.fighting.along(_at, g.eye, _dir.copy(to).sub(g.eye).normalize())
    return !!other || _at.distanceTo(g.eye) > d - f.radius - 0.4
  }
  update(dt: number) {
    const { game: g } = this,
      b = g.sim.battle,
      me = g.fighting.me
    if (!b || !me || !g.fighting.on) {
      this.who = null
      this.been.clear()
      return
    }
    if (!this.who) return
    // Gone from the field is dead too.
    let lives = false
    for (const o of b.against(me)) if (o === this.who) lives = true
    if (!lives) {
      this.been.delete(this.who)
      this.who = null
      return
    }
    this.look -= dt
    if (this.look <= 0) {
      this.look = 0.1
      this.lost = this.clear(this.who) ? 0 : this.lost + 0.1
      this.seen = g.above.on || (!b.on(this.who, 'unseen') && this.inView(this.who, 1.1) && this.lost < PATIENCE)
    }
    this.follow(me, dt)
  }
  /** Keeps whom you shoot at in front of you as they move. */
  private follow(me: Fighter, dt: number) {
    const { game: g, who } = this,
      { id } = me.hero!
    if (!who || !this.seen || g.above.on || !me.intent.attack || (id !== 'ranger' && id !== 'wizard')) return
    if (g.clock - g.view.looked < 0.5) return
    const to = Math.atan2(g.eye.x - who.pos.x, g.eye.z - who.pos.z) - g.yaw,
      off = Math.atan2(Math.sin(to), Math.cos(to)),
      over = Math.sign(off) * Math.max(0, Math.abs(off) - LOOSE)
    g.yaw += over * (1 - Math.exp(-5 * dt))
  }
  /** Fills in where to aim to hit them. False when the crosshair decides. */
  aim(out: Vector3) {
    const { who, game: g } = this
    if (!who || !this.seen) return false
    const me = g.fighting.me!,
      n = me.intent.skill.findIndex(s => s),
      skill = me.hero!.skills[n],
      cast = skill && castOf(skill)
    // A snare goes where the crosshair is, whoever is the target.
    if (skill?.id === 'snare') return false
    if (!cast) this.middle(who, out)
    else if (cast.wide) out.copy(who.pos)
    else {
      // Nothing goes through a wall to get there.
      const chest = _p.copy(me.pos)
      chest.y += 1.1
      this.middle(who, out)
      const d = chest.distanceTo(out)
      g.fighting.along(_at, chest, _dir.copy(out).sub(chest).normalize())
      if (chest.distanceTo(_at) < d - 0.6) out.copy(_at)
    }
    return true
  }
}
