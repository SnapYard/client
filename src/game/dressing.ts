import * as THREE from 'three'
import type { Tab } from '../core/look.ts'
import { carried } from '../core/person.ts'
import type { Assets } from '../render/assets.ts'
import type { Game } from './game.ts'
import { map, sound, ui, wardrobe } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    'driver' | 'eye' | 'figure' | 'input' | 'lock' | 'playing' | 'save' | 'sim' | 'stage' | 'together' | 'view'
  >
> &
  Pick<Game, 'fly'>

const _v1 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _idQ = new THREE.Quaternion(),
  /** Seconds that a message stays which is taken away when it is over. */
  LONG = 600,
  REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches

/** The wardrobe in the world: standing the figure in the light, turning it and framing it. */
export class Dressing {
  readonly game: Needs
  private readonly sun: THREE.Vector3
  /** Turning and framing the figure while the wardrobe is open. */
  mirror: {
    away: number
    spin: number
    turn: number
    dragging: boolean
    zoom: number
    near: number
    at: number
    yaw: number
  } | null = null

  private readonly clothes: Assets['clothes']
  /** It opens as soon as everything is here. */
  private waiting = false

  constructor(game: Needs, { sun, clothes }: Pick<Assets, 'sun' | 'clothes'>) {
    this.game = game
    this.sun = sun
    this.clothes = clothes
  }

  /** Opens the wardrobe once all there is to wear is here, unless they have gone on to something else by then. */
  private async later() {
    const { playing } = this.game,
      text = 'Loading the wardrobe…',
      lost = 'The wardrobe did not load. Check your connection. Trying again soon'
    ui.toast(text, LONG)
    if (this.waiting) return
    this.waiting = true
    await this.clothes.ready([], () => ui.toast(lost, LONG))
    this.waiting = false
    ui.unsay(text)
    ui.unsay(lost)
    const gone = playing && (this.game.driver.machine || ui.panelOpen || ui.wheel.isOpen || map.isOpen)
    if (this.game.playing === playing && !gone) this.dress(true)
  }

  /** Opens or closes the wardrobe, from the game or the menu. */
  dress(on: boolean) {
    if (on === wardrobe.isOpen || (on && ui.finding)) return
    if (on && !this.clothes.has()) return void this.later()
    if (on) {
      if (this.game.driver.machine) {
        if (this.game.playing) {
          ui.toast('Get out first to change your outfit')
          sound.deny()
          return
        }
        this.game.driver.leave()
      }
      if (this.game.sim.character.gliding || carried(this.game.sim.character)) {
        if (this.game.playing) {
          ui.toast('Get your feet on the ground first to change your outfit')
          sound.deny()
          return
        }
        this.game.sim.character.gliding = false
      }
      this.game.input.keys.clear()
      this.game.fly = null
      // Stand where the sun lights the figure's face and nothing is in the way.
      const c = this.game.sim.character,
        from = _v3.copy(c.pos).setY(c.pos.y + 1),
        noon = Math.atan2(this.sun.x, this.sun.z)
      let best = 0,
        room = -1
      for (const off of [0.65, -0.65, 0.2, 1.2, -1.2, 1.9, -1.9, 2.8]) {
        const a = noon + off,
          dir = _v1.set(Math.sin(a), 0.05, Math.cos(a)),
          hit = this.game.sim.physics.castShape(
            from,
            _idQ,
            dir,
            this.game.view.room.camBall,
            0,
            4.4,
            true,
            undefined,
            undefined,
            c.collider,
            undefined,
            this.game.view.room.camFilter,
          ),
          clear = hit ? hit.time_of_impact : 4.4
        if (clear > room + 0.4) {
          room = clear
          best = a
        }
      }
      this.mirror = {
        away: best,
        spin: 0,
        turn: 0,
        dragging: false,
        zoom: 1,
        near: Math.max(1.6, room),
        at: 0,
        yaw: c.yaw,
      }
      if (!this.game.playing) ui.aside(true)
      wardrobe.open()
      this.game.input.releasePointer()
    } else {
      wardrobe.close()
      this.game.figure.showing = false
      if (this.mirror) this.game.sim.character.yaw = this.mirror.yaw
      this.mirror = null
      this.game.stage.camera.clearViewOffset()
      this.game.stage.csm.updateFrustums()
      this.game.view.distance = 4
      this.game.save()
      this.game.together.guest?.wear(wardrobe.look)
      this.game.together.host?.people()
      if (this.game.playing) this.game.lock()
      else ui.aside(false)
    }
    sound.tick()
  }
  rotate(quarter: number) {
    if (!this.mirror) return
    this.mirror.turn += (quarter * Math.PI) / 2
    sound.tick()
  }

  /** Turns the figure to show what the wardrobe is open at. */
  pose(t: Tab) {
    const m = this.mirror
    if (!m) return
    this.game.figure.showing = t === 'Glider'
    // Return by the shortest route even after several turns.
    const angle = t === 'Back' ? Math.PI * 0.86 : 0.22
    m.turn = m.spin + Math.atan2(Math.sin(angle - m.spin), Math.cos(angle - m.spin))
    const close = t === 'Head' || t === 'Hair' || t === 'Face'
    m.zoom = close ? (t === 'Face' ? 0.36 : 0.46) : t === 'Glider' ? 2.15 : 1
  }
  mirrorShot(c: THREE.PerspectiveCamera, dt: number) {
    const m = this.mirror!,
      me = this.game.figure.root.position,
      k = REDUCED_MOTION ? 1 : 1 - Math.exp(-9 * dt),
      wing = this.game.figure.wide ? 1.25 : 1
    m.at += (m.zoom - m.at) * (m.at ? k : 1)
    m.spin += (m.turn - m.spin) * k
    const face = Math.max(0, Math.min(1, (0.75 - m.at) / 0.3)),
      y = 0.96 + 0.44 * face + Math.max(0, m.at - 1) * 0.6
    this.game.sim.character.yaw = m.away + Math.PI + m.spin
    const far = Math.min(m.near, 4.3 * m.at * wing),
      // Upright, the window lies below, and the figure has only the top of the screen.
      box = wardrobe.root.getBoundingClientRect(),
      below = box.top > innerHeight * 0.25,
      width = below ? innerWidth : innerWidth - box.right,
      height = below ? box.top : innerHeight,
      wide = this.game.figure.showing ? 1.03 : 0.61 + face * 0.25,
      fit = Math.min(height, width / wide) / innerHeight,
      fov = THREE.MathUtils.radToDeg(2 * Math.atan((1.11 * m.at * wing) / far / fit)),
      x = (width - innerWidth) / 2,
      yOffset = (innerHeight - height) / 2
    this.game.eye.set(me.x + Math.sin(m.away) * far, me.y + y, me.z + Math.cos(m.away) * far)
    this.game.eye.y = Math.max(this.game.eye.y, this.game.sim.terrain.heightAt(this.game.eye.x, this.game.eye.z) + 0.25)
    // Shift the frame instead of tilting the lens, so the face stays round near a phone's top edge.
    if (
      Math.abs(c.fov - fov) > 0.01 ||
      !c.view?.enabled ||
      c.view.offsetX !== x ||
      c.view.offsetY !== yOffset ||
      c.view.width !== innerWidth ||
      c.view.height !== innerHeight
    ) {
      c.fov = fov
      c.setViewOffset(innerWidth, innerHeight, x, yOffset, innerWidth, innerHeight)
      this.game.stage.csm.updateFrustums()
    }
    c.position.copy(this.game.eye)
    c.lookAt(_v1.set(me.x, me.y + y, me.z))
    this.game.figure.root.visible = true
  }
}
