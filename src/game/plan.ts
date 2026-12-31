import { type PerspectiveCamera, Vector3 } from 'three'
import type { Site } from '../core/battle.ts'
import { DEFENSES } from '../core/defenses.ts'
import { device } from '../ui/device.ts'
import { PlanHud, type PlanSpot } from '../ui/plan.ts'
import { frame, pose, take, type Needs as FramingNeeds } from './framing.ts'
import type { Game } from './game.ts'
import { sound, ui } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<Pick<Game, 'fighting' | 'input' | 'lock' | 'playing' | 'sim' | 'together' | 'touch'>> &
  FramingNeeds

const AWAY = 120
const _v = new Vector3()

/** The castle from above between waves, with a price on every place for a defense. With fingers it opens by itself. */
export class Plan {
  readonly game: Needs
  on = false
  /** For which rest it has been opened, or shut again. */
  private round = -1
  private readonly hud: PlanHud
  private readonly pose = pose()

  constructor(game: Needs) {
    this.game = game
    this.hud = new PlanHud({
      buy: n => game.together.do({ do: 'buy', site: n }),
      start: () => {
        game.input.down('Enter')
        game.input.up('Enter')
      },
      shut: () => this.toggle(false),
    })
    ui.add(this.hud.root)
  }
  /** Whether there is anything to buy and time to do it. */
  get open() {
    const b = this.game.sim.battle
    return !!b?.sites.length && b.phase === 'rest' && this.game.fighting.on
  }
  toggle(on = !this.on) {
    const { game: g } = this
    if (on === this.on || (on && (!this.open || !g.playing))) return
    this.on = on
    this.round = g.sim.battle!.round
    document.body.classList.toggle('planning', on)
    if (on && device.touch) this.hud.opened()
    sound.tick()
    g.touch.drop()
    g.input.keys.clear()
    g.input.buttons.fill(false)
    // Closed because the game stopped, the pointer stays free for the menu or the notice that stopped it.
    if (on) g.input.releasePointer()
    else if (g.playing) g.lock()
  }
  update() {
    const { game: g } = this,
      b = g.sim.battle
    if (!b?.sites.length) return
    if (this.on && !(this.open && g.playing)) this.toggle(false)
    if (b.phase !== 'rest') this.round = -1
    else if (device.touch && this.open && g.playing && this.round !== b.round) this.toggle(true)
    if (!this.on) return
    const me = g.fighting.me!
    this.hud.update({
      coins: Math.floor(me.coins),
      left: Math.max(0, Math.ceil(b.left)),
      start: !g.together.guest,
    })
  }
  shot(c: PerspectiveCamera) {
    const { game: g } = this,
      b = g.sim.battle!,
      xs = b.sites.map(s => s.pos.x),
      zs = b.sites.map(s => s.pos.z),
      mid = (l: number[]) => (Math.min(...l) + Math.max(...l)) / 2,
      half = (l: number[]) => (Math.max(...l) - Math.min(...l)) / 2 + 5
    frame(
      this.pose,
      { at: _v.set(mid(xs), b.sites[0].pos.y, mid(zs)).clone(), half: half(xs), deep: half(zs), high: 0 },
      { yaw: 0, pitch: -Math.PI / 2, away: AWAY },
      this.hud.area,
    )
    take(g, c, this.pose)
    this.hud.place(b.sites.map((s, n) => this.spot(s, n, c)))
  }
  private spot(s: Site, n: number, c: PerspectiveCamera): PlanSpot {
    const { game: g } = this,
      b = g.sim.battle!,
      d = DEFENSES[s.kind],
      cost = b.price(s)
    _v.copy(s.pos).project(c)
    return {
      n,
      kind: s.kind,
      name: d.name,
      about: d.about,
      x: ((_v.x + 1) / 2) * innerWidth,
      y: ((1 - _v.y) / 2) * innerHeight,
      level: s.level,
      levels: d.levels,
      cost,
      rich: cost !== null && g.fighting.me!.coins >= cost,
    }
  }
}
