import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Battle, Fighter } from '../core/battle.ts'
import { COLORS as RAIDS, type Hero, HEROES } from '../core/heroes.ts'
import { LEVELS } from '../core/levels.ts'
import { Stance } from '../render/stance.ts'
import type { Game } from './game.ts'
import { map, sound, tags, ui } from './page.ts'
import { learned } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'above'
    | 'eye'
    | 'figure'
    | 'input'
    | 'placing'
    | 'plan'
    | 'playing'
    | 'showMap'
    | 'sim'
    | 'stage'
    | 'target'
    | 'together'
  >
> &
  Pick<Game, 'pitch' | 'yaw'>

const _v1 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _v4 = new THREE.Vector3()
let _sight: InstanceType<typeof RAPIER.Ray> | null = null

/** Hero battles: choosing a hero, aiming and the keys. `me` is our own hero. The battle itself runs in `core/battle.ts`. */
export class Fighting {
  readonly game: Needs
  /** Who plays which hero, as last shown. */
  private cast = ''

  private dressed: Fighter | null = null

  constructor(game: Needs) {
    this.game = game
  }

  /** Our own hero, or null where there are no battles. */
  get me() {
    const b = this.game.sim.battle
    return b?.of(b.me) ?? null
  }
  /** Whether a battle is being fought, and not being chosen or over. */
  get on() {
    const b = this.game.sim.battle
    return !!b && (b.phase === 'rest' || b.phase === 'wave' || b.phase === 'play')
  }
  /** Helping a fallen teammate takes precedence over buying a nearby defense with the same key. */
  get reviveTarget() {
    const me = this.me
    return me && !me.down && this.on ? this.game.sim.battle!.fallen(me) : null
  }
  /** Asks to play as this hero from now on. */
  become(id: Hero['id']) {
    if (id !== this.me?.hero!.id) this.game.together.do({ do: 'hero', id })
  }
  /** Shows who plays whom, whenever that has changed. */
  private settle(b: Battle, me: Fighter) {
    const cast = [b.me, ...b.heroes.map((f, n) => `${f.player} ${b.names[n]}`)].join()
    if (cast === this.cast) return
    const mine = this.cast.split(',')[0] !== String(b.me) || this.game.figure.over === null || this.dressed !== me
    this.cast = cast
    this.dressed = me
    if (mine) {
      this.game.figure.wear(me.hero!.look)
      const { pose, lent } = new Stance(me, b)
      this.game.figure.over = pose
      this.game.figure.lent = lent
      this.game.figure.fade(1)
      this.game.yaw = b.phase === 'lobby' ? 0 : this.game.sim.character.yaw
      this.game.pitch = -0.06
    }
    b.heroes.forEach((f, n) => {
      tags.remove(200 + n)
      if (f !== me)
        tags.add(
          { id: 200 + n, name: b.names[n], look: f.hero!.look },
          b.contest ? `#${RAIDS[n].hex.toString(16).padStart(6, '0')}` : undefined,
        )
    })
  }
  /** What the crosshair is on, as far as fighting goes: whoever is under it, or else the ground or a wall. */
  private sight(out: THREE.Vector3) {
    const dir = _v1.set(0, 0, -1).applyQuaternion(this.game.stage.camera.quaternion),
      { pos } = this.me!,
      past = _v3
        .copy(pos)
        .setY(pos.y + 1.2)
        .sub(this.game.eye)
        .dot(dir)
    this.along(out, this.game.eye, dir, Math.max(0, past + 0.6))
  }
  /** What a line of sight meets, beginning so far along it. Says who, if it is somebody. */
  along(out: THREE.Vector3, from: THREE.Vector3, dir: THREE.Vector3, skip = 0): Fighter | null {
    const { sim } = this.game,
      b = sim.battle!,
      me = this.me!
    let far = 70,
      who: Fighter | null = null
    _sight ??= new sim.build.rapier.Ray(from, dir)
    _sight.origin.x = from.x + dir.x * skip
    _sight.origin.y = from.y + dir.y * skip
    _sight.origin.z = from.z + dir.z * skip
    _sight.dir.x = dir.x
    _sight.dir.y = dir.y
    _sight.dir.z = dir.z
    const wall = sim.physics.castRay(
      _sight,
      far,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      c => !c.isSensor() && !sim.isPerson(c),
    )
    if (wall) far = Math.max(1, skip + wall.timeOfImpact)
    for (let d = skip; d < far; d += 1.5)
      if (from.y + dir.y * d < sim.terrain.heightAt(from.x + dir.x * d, from.z + dir.z * d)) {
        far = d
        break
      }
    for (const f of b.against(me)) {
      // Where the line of sight passes closest to the middle of the body.
      const mid = _v4.copy(f.pos)
      mid.y += f.tall * 0.5
      const along = _v3.copy(mid).sub(from).dot(dir)
      if (along < skip || along > far + 1) continue
      const p = _v3.copy(dir).multiplyScalar(along).add(from)
      if (Math.hypot(p.x - mid.x, p.z - mid.z) < f.radius + 0.2 && Math.abs(p.y - mid.y) < f.tall * 0.5 + 0.2) {
        far = along
        who = f
      }
    }
    out.copy(dir).multiplyScalar(far).add(from)
    return who
  }
  /** Turns the keys into wishes for our hero, before the world moves. */
  command() {
    const b = this.game.sim.battle,
      me = this.me
    if (!b || !me) return
    this.settle(b, me)
    const i = me.intent,
      on = this.game.playing && this.on && !map.isOpen && !this.game.plan.on,
      s = this.game.sim.input
    s.run = true
    i.x = s.x
    i.z = s.z
    i.attack = on && (this.game.input.buttons[0] || this.game.above.shooting)
    i.alt = on && this.game.input.buttons[2]
    i.help = on && this.game.input.keys.has('KeyF')
    i.watch = on && this.game.above.on && !!this.game.target.who
    if (on && !this.game.placing.aim(i.aim) && !this.game.above.aim(i.aim) && !this.game.target.aim(i.aim))
      this.sight(i.aim)
    if (!on) {
      s.x = s.z = 0
      s.jump = false
    }
  }
  /** What a skill does, said once: the first one that is ready and has never been used here. */
  get advice() {
    const b = this.game.sim.battle,
      me = this.me
    if (!b || !me || me.down || !this.on || (b.phase !== 'wave' && b.phase !== 'play')) return null
    const n = me.hero!.skills.findIndex(
      (s, i) =>
        !learned.has(`skill-${s.id}`) && !b.contest?.bars(me, s.id) && (i === 2 ? me.charge >= 1 : me.wait[i] <= 0),
    )
    return n < 0 ? null : { n, text: me.hero!.skills[n].about }
  }
  /** The next hero along that no other player has. */
  private free(b: Battle, n: number, by: number) {
    let to = (n + by) % 4
    while (to !== n && b.heroes[to].player !== null) to = (to + by) % 4
    return to
  }
  battleKey(code: string): boolean {
    const b = this.game.sim.battle
    if (!b) return false
    const me = this.me
    if (!me) return false
    const n = b.heroes.indexOf(me),
      owner = !this.game.together.guest,
      digit = code.match(/^Digit([1-4])$/),
      enter = code === 'Enter' || code === 'NumpadEnter'
    if (!this.on && this.game.together.shareKey(code)) return true
    if (b.phase === 'lobby') {
      const to = b.contest
        ? -1
        : digit
          ? Number(digit[1]) - 1
          : code === 'KeyA' || code === 'ArrowLeft'
            ? this.free(b, n, 3)
            : code === 'KeyD' || code === 'ArrowRight'
              ? this.free(b, n, 1)
              : -1
      if (to >= 0) {
        this.become(HEROES[to].id)
        sound.tick()
      } else if (!owner) {
        if (enter) ui.toast(`${this.game.together.nameOf(0)} starts the battle`)
      } else if (code === 'KeyQ' || code === 'KeyE') {
        b.level = LEVELS[(LEVELS.indexOf(b.level) + (code === 'KeyE' ? 1 : 2)) % 3]
        sound.tick()
      } else if (enter) b.start()
    } else if (code === 'KeyH' && owner && !b.contest && !this.on) {
      b.end()
      sound.tick()
    } else if (this.on) {
      if (code === 'KeyB') this.game.plan.toggle()
      if (code === 'Tab' && !me.down && !this.game.plan.on) this.game.target.next()
      if (code === 'KeyF' && b.phase === 'rest' && !this.reviveTarget) {
        const s = b.siteBy(me)
        if (s) this.game.together.do({ do: 'buy', site: b.sites.indexOf(s) })
      }
      const skill = ['KeyQ', 'KeyE', 'KeyR'].indexOf(code)
      if (skill >= 0) {
        const bar = b.contest?.bars(me, me.hero!.skills[skill].id)
        // Nothing is aimed from above the castle.
        if (this.game.plan.on) return true
        if (bar) {
          ui.toast(bar)
          sound.deny()
        } else if (skill === 2 ? me.charge < 1 : me.wait[skill as 0 | 1] > 0.35) sound.deny()
        else if (this.game.placing.asks(me, skill)) this.game.placing.toggle(skill as 0 | 1 | 2)
        else {
          this.game.placing.cancel()
          // With the map open there is no aiming either.
          this.game.showMap(false)
          me.intent.skill[skill as 0 | 1 | 2] = true
        }
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight') me.intent.dodge = true
      if (enter && owner && b.phase === 'rest') b.left = Math.min(b.left, 0.5)
    } else if (enter && owner) b.start()
    return !['Escape', 'KeyM'].includes(code)
  }
}
