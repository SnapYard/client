import * as THREE from 'three'
import { LEVELS } from '../core/levels.ts'
import type { Match } from '../core/match.ts'
import { RELOAD, type Siege, TILT } from '../core/siege.ts'
import { STUD } from '../core/units.ts'
import type { Game } from './game.ts'
import { hud, sound, tags, ui, wardrobe } from './page.ts'
import { slots } from './toolbox.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    'catapults' | 'effects' | 'eye' | 'forts' | 'playing' | 'setBuilding' | 'sim' | 'sling' | 'together' | 'toolbox'
  >
> &
  Pick<Game, 'building' | 'fly' | 'pitch' | 'yaw'>

const _puffGray = new THREE.Color(0xe9e4d6)

/** Siege matches: our plot, our catapult and the keys. `me` is our own place. The match itself runs in `core/match.ts`. */
export class Matching {
  readonly game: Needs
  /** How far the shot is drawn back, from 0 to 1, or null when the button is up. */
  drawn: number | null = null
  private power = 0.5
  /** When the button went down on the shot being drawn. */
  pulledAt = 0
  /** The button is down, though it may still be loading. */
  private pulling = false
  pressing = false
  /** Who has which place, as last shown. */
  private cast = ''

  constructor(game: Needs) {
    this.game = game
  }

  /** Our own place in the match: our plot, our frog, our points. Only for islands that have matches. */
  get me() {
    const m = this.game.sim.match!
    return m.of(m.me) ?? m.places[0]
  }
  /** The number a match knows us by. */
  get myId() {
    return this.game.sim.match!.me
  }
  /** Puts everybody's name over their fort. */
  private name(m: Match) {
    const cast = m.places.map(p => `${p.id} ${p.name}`).join()
    if (cast === this.cast) return
    this.cast = cast
    for (const id of this.named) tags.remove(id)
    this.named = []
    for (const p of m.places)
      if (p.id !== m.me) {
        tags.add({ id: p.id, name: p.name, look: wardrobe.look })
        this.named.push(p.id)
      }
  }
  private named: number[] = []
  /** Our own catapult. */
  private get gun() {
    return (this.game.sim.match!.rules as Siege).guns[this.me.n]
  }
  /** Whether we are at our catapult, with nothing to do but aim it. */
  get manning() {
    const m = this.game.sim.match
    return !!m && m.phase === 'play' && this.me.out === null
  }
  /** Stands you at the back of your own plot, looking over it. */
  home() {
    const p = this.me,
      c = this.game.sim.character,
      back = this.game.sim.match!.spec.half * STUD + 1.6
    c.drop()
    c.teleport(new THREE.Vector3(p.at.x + Math.sin(p.facing) * back, p.at.y + 0.05, p.at.z + Math.cos(p.facing) * back))
    this.game.yaw = c.yaw = p.facing
    this.game.pitch = -0.15
    this.game.fly = null
  }
  private aiming() {
    return {
      yaw: this.game.yaw,
      pitch: Math.max(TILT.least, Math.min(TILT.most, this.game.pitch + 0.55)),
      power: this.drawn ?? this.power,
    }
  }
  /** Holding draws the arm back and letting go fires. A tap draws it too, and then the next press fires, so no shot can go off by accident. */
  pull() {
    this.pressing = true
    if (this.drawn !== null) {
      this.pulledAt = -1e9
      return
    }
    this.pulling = true
    this.pulledAt = performance.now()
    if (this.gun.wait <= 0) {
      this.drawn = 0
      sound.tick()
    }
  }
  /** Lets the shot down again without firing, though the button may still be held. */
  ease() {
    this.drawn = null
    this.pulling = false
  }
  loose() {
    // The click that shuts the map ends here too, and began no shot.
    const { pressing } = this
    this.pulling = this.pressing = false
    if (!pressing || this.drawn === null || performance.now() - this.pulledAt < 300) return
    const a = this.aiming()
    this.power = Math.max(0.05, this.drawn)
    this.drawn = null
    if (this.manning) this.game.together.do({ do: 'fire', yaw: a.yaw, pitch: a.pitch, power: this.power })
  }
  /** Hears what has happened in the match, and shows it. */
  update(dt: number) {
    const m = this.game.sim.match
    if (!m || !hud) return
    this.name(m)
    const me = this.me,
      siege = m.rules as Siege,
      gun = this.gun,
      c = this.game.sim.character
    for (const n of m.news.splice(0)) {
      if (n.type === 'phase') {
        this.drawn = null
        if (m.phase === 'build') {
          this.home()
          this.game.building = false
          this.game.setBuilding(true)
          ui.toast('Build walls around your frog, and a roof')
        }
        // The owner can end the match while a guest still has Pieces open.
        if (m.phase === 'play' || m.phase === 'lobby') {
          this.game.toolbox.slot = -1
          ui.hotbar(slots, this.game.toolbox.slot)
          this.game.toolbox.togglePanel(false)
          this.game.setBuilding(false)
        }
        if (m.phase === 'play') {
          const at = siege.stand(me)
          c.drop()
          c.teleport(
            new THREE.Vector3(at.x + Math.cos(me.facing) * 1.5, at.y + 0.05, at.z - Math.sin(me.facing) * 1.5 + 0.3),
          )
          this.game.yaw = c.yaw = me.facing
          this.game.pitch = -0.1
          ui.toast('Fire at will')
        }
        if (m.phase === 'over') {
          ui.hush()
          sound.snap(24)
        }
        if (m.phase === 'lobby') {
          this.home()
          ui.hush()
        }
      } else if (n.type === 'fire') {
        const near = this.game.sling.on ? n.place === me : n.at!.distanceTo(this.game.eye) < 25
        if (near) sound.flap()
        this.game.effects.puff(n.at!, 5, 0.6, _puffGray, 0.3, 0.6)
      } else if (n.type === 'hurt') {
        if (n.place === me) ui.toast('Your frog is hurt')
      } else if (n.type === 'out') {
        this.game.effects.sparks(n.at!, 24)
        this.game.effects.puff(n.at!, 26, 1.4, new THREE.Color(0xf9bd04), 0.4, 1.4)
        sound.pop()
        const by = n.by?.id === me.id ? 'You' : n.by?.name
        ui.toast(
          n.place === me
            ? `${by ? `${by} got your frog` : 'Your frog is gone'}. Watch the rest`
            : by
              ? `${by} knocked out ${n.place!.name}`
              : `${n.place!.name} is out`,
        )
        if (n.place === me) {
          this.drawn = null
          // On a phone you already see everything from above.
          if (!this.game.sling.on) this.game.fly = this.game.eye.clone()
        }
      }
    }
    if (this.manning) {
      gun.yaw = this.game.yaw
      if (!this.game.playing) {
        this.drawn = null
        this.pulling = false
      } else if (this.drawn !== null) this.drawn = Math.min(1, this.drawn + dt / 1.8)
      else if (this.pulling && gun.wait <= 0) {
        this.drawn = 0
        this.pulledAt = performance.now()
        sound.tick()
      }
    } else {
      this.drawn = null
      this.pulling = false
    }
    // Nobody is meant to swim for it.
    if (c.pos.y < 0.4 && m.phase !== 'play') {
      this.home()
      ui.toast('Back to your island')
    }
    hud.show(
      m,
      me,
      this.manning ? { power: this.drawn ?? 0, load: 1 - gun.wait / RELOAD, drawing: this.drawn !== null } : null,
      this.game.together.sharing,
    )
    this.game.catapults!.update(
      this.game.sim.time,
      this.manning && this.game.playing && !this.game.sling.on ? { place: me, ...this.aiming() } : null,
    )
  }
  /** Keys that mean something else in a match. True if there is nothing more to do. */
  matchKey(code: string): boolean {
    const m = this.game.sim.match
    if (!m) return false
    const between = m.phase === 'lobby' || m.phase === 'over'
    if (between && this.game.together.shareKey(code)) return true
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (m.phase !== 'play') {
        if (m.phase === 'over' && this.game.together.guest) {
          ui.toast(`${this.game.together.nameOf(0)} goes on to the next round`)
          return true
        }
        const was = m.phase
        this.game.together.do({ do: 'ready' }, why => {
          if (!why && m.phase === was && was !== 'over') ui.toast('Ready. Waiting for the others')
        })
        sound.tick()
      }
      return true
    }
    if (m.phase === 'lobby' && (code === 'KeyQ' || code === 'KeyE')) {
      if (this.game.together.guest) return true
      m.level = LEVELS[(LEVELS.indexOf(m.level) + (code === 'KeyE' ? 1 : 2)) % 3]
      sound.tick()
      return true
    }
    if (m.phase === 'build' && code === 'KeyU') {
      this.game.together.do({ do: 'scrap' })
      sound.pull()
      return true
    }
    if (m.phase === 'build' && code === 'KeyP') {
      this.game.forts.open()
      return true
    }
    if (code === 'Space' && this.manning) {
      this.pull()
      return true
    }
    if (code === 'KeyO') return m.phase === 'play'
    return (between || m.phase === 'play') && !['Escape', 'KeyM', ...(between ? ['Space'] : [])].includes(code)
  }
}
