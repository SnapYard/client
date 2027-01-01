import * as THREE from 'three'
import { TAP as CLICK } from '../core/battle.ts'
import { GLIDERS } from '../core/glider.ts'
import { carried } from '../core/person.ts'
import type { Game } from './game.ts'
import { KEYS, type Needs as KeyNeeds } from './input/keys.ts'
import type { Facing } from './lookout.ts'
import { keysWindow, map, page, sound, ui, wardrobe } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'building'
    | 'choosing'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'emotes'
    | 'escape'
    | 'fighting'
    | 'fly'
    | 'homeward'
    | 'inLobby'
    | 'lock'
    | 'matching'
    | 'pause'
    | 'pilots'
    | 'plan'
    | 'playing'
    | 'save'
    | 'showMap'
    | 'sanctuary'
    | 'sim'
    | 'stadium'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'view'
    | 'workshop'
  >
> &
  Pick<Game, 'pitch' | 'yaw' | 'zoom'> &
  KeyNeeds &
  Facing

const _v1 = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ')
/** Milliseconds: a shorter press is a tap, a longer one is a hold. */
const TAP = 220

/** What else is held with a key. */
export type Modifiers = Partial<Pick<KeyboardEvent, 'shiftKey' | 'altKey' | 'metaKey' | 'ctrlKey' | 'preventDefault'>>

/**
 * Which key it is: by its place, whatever is printed on it. Only undo and redo go by their letters, where a German keyboard
 * has Z and Y the other way around, and Ctrl+Z wherever Z is.
 */
function meant({ code, key, ctrlKey, metaKey }: KeyboardEvent) {
  if (/^z$/i.test(key) && (code === 'KeyY' || ctrlKey || metaKey)) return 'KeyZ'
  return code === 'KeyZ' && /^y$/i.test(key) ? 'KeyY' : code
}

/** The mouse and the keys. What each key does is in `input/keys.ts`. */
export class Input {
  readonly game: Needs
  readonly keys = new Set<string>()
  /** Which mouse buttons are down, and the presses that a battle has not taken yet. */
  readonly buttons = [false, false, false]
  /** We let go of the pointer ourselves, so the unlock event is not the player pressing Esc. */
  releasing = false
  private lastTap = -1
  /** A second press just before the glider has cleared the end of the lookout. */
  private glideBy = -1
  /** A tap too quick to still be down when the next frame looks. */
  private hopping = false
  private spaceAt = 0
  /** Whether the current press began in flight, so that letting go quickly means drop. */
  private mayDrop = false
  /** How much the mouse has moved lately, in pixels, and when it last did. */
  private stir = 0
  private stirAt = 0

  constructor(game: Needs) {
    this.game = game
  }

  bind() {
    const view = document.getElementById('view')!
    this.game.touch.bind(view)
    this.mouse(view)
    this.pointer()
    this.page()
    this.keyboard()
  }
  /** Looking round, the buttons and the wheel. */
  private mouse(view: HTMLElement) {
    addEventListener('mousemove', e => {
      if (this.game.dressing.mirror) {
        if (this.game.dressing.mirror.dragging)
          this.game.dressing.mirror.spin = this.game.dressing.mirror.turn -= e.movementX * 0.011
        return
      }
      if (this.game.playing && !this.game.choosing && !ui.panelOpen && !map.isOpen && Math.abs(e.movementX) < 400) {
        // Slower for placing to the stud. Not where the piece is only shown to say why it cannot go: there one is looking around.
        const snap = this.game.builder.snap,
          s = this.game.toolbox.held && snap && snap.action !== 'none' ? 0.0017 : 0.0022
        this.game.yaw -= e.movementX * s
        this.game.pitch = Math.max(-1.45, Math.min(1.35, this.game.pitch - e.movementY * s))
        // A hand resting on the mouse, or a palm on the trackpad, is not somebody looking around.
        const now = performance.now()
        this.stir = this.stir * Math.exp((this.stirAt - now) / 250) + Math.abs(e.movementX) + Math.abs(e.movementY)
        this.stirAt = now
        if (this.stir >= 5) this.game.view.looked = this.game.clock
      }
    })
    addEventListener('mousedown', e => {
      if (this.game.dressing.mirror) {
        if (e.target === view) this.game.dressing.mirror.dragging = true
        return
      }
      // A click captured by the game should dismiss the map without firing or placing a piece.
      if (map.isOpen && e.target === view) {
        this.game.showMap(false)
        return
      }
      if (this.game.choosing && (e.target as Element)?.closest?.('.setup button, .matchcard button')) e.preventDefault()
      if (!this.game.playing || this.game.choosing) return
      if (ui.panelOpen) {
        if (e.target === view) this.game.toolbox.togglePanel(false)
        return
      }
      if (e.target !== view) return
      if (!document.pointerLockElement) this.game.lock()
      if (e.button === 1) e.preventDefault()
      this.click(e.button)
    })
    addEventListener('mouseup', e => {
      this.unclick(e.button)
      if (this.game.dressing.mirror) this.game.dressing.mirror.dragging = false
    })
    addEventListener('contextmenu', e => e.preventDefault())
    let wheel = 0
    addEventListener(
      'wheel',
      e => {
        if (this.game.dressing.mirror) {
          if (e.target === view)
            this.game.dressing.mirror.zoom = Math.max(
              0.25,
              Math.min(1.5, this.game.dressing.mirror.zoom * (1 + Math.sign(e.deltaY) * 0.07)),
            )
          return
        }
        if (!this.game.playing || this.game.choosing || ui.panelOpen) return
        // With Shift most browsers turn the wheel sideways.
        wheel += e.deltaY || (e.shiftKey ? e.deltaX : 0)
        if (Math.abs(wheel) < 30) return
        const s = Math.sign(wheel)
        wheel = 0
        if ((this.game.toolbox.held || this.game.toolbox.kit) && !this.game.driver.machine && !e.shiftKey)
          this.game.builder.turn(s)
        else this.game.zoom = Math.max(0.35, Math.min(2.4, this.game.zoom * (1 + s * 0.12)))
      },
      { passive: true },
    )
  }
  /** The browser gives us the pointer, or takes it back. */
  private pointer() {
    let had = false
    document.addEventListener('pointerlockchange', () => {
      // Browsers can report one release twice; only the first is news.
      const lost = had
      had = !!document.pointerLockElement
      if (document.pointerLockElement) {
        if (ui.panelOpen || this.game.choosing) this.releasePointer()
        return
      }
      if (!lost && !this.releasing) return
      if (this.game.sanctuary?.entering) return
      // Going in or out of full screen can take the mouse away too.
      const ours = this.releasing || performance.now() - page.screenAt < 1200
      this.releasing = false
      if (!this.game.playing || this.game.choosing || ui.panelOpen || this.game.plan.on) return
      // The panel may already be closed again by the time the browser reports the unlock.
      if (ours) this.game.lock()
      else if (document.hasFocus()) this.game.escape()
      else this.game.pause()
    })
  }
  /** The page is looked away from, left, or come back to. */
  private page() {
    addEventListener('blur', () => {
      this.keys.clear()
      this.buttons.fill(false)
      this.game.touch.drop()
    })
    addEventListener('pagehide', () => {
      this.game.save()
      this.game.together.host?.close()
      this.game.together.guest?.leave()
    })
    // Back from another page, just as it was, but everybody has been told that we left, and the island may have been saved since.
    addEventListener('pageshow', e => {
      if (e.persisted) location.reload()
    })
  }
  /** Which keys are down, and which presses are for the game. */
  private keyboard() {
    addEventListener('keyup', e => {
      if (e.code === 'Period' && ui.wheel.isOpen) ui.wheel.release()
      this.up(e.code)
      if (e.code.startsWith('Meta')) this.keys.clear()
    })
    addEventListener('keydown', e => {
      if (this.game.sanctuary?.entering) {
        if (!e.metaKey && !e.ctrlKey) e.preventDefault()
        return
      }
      if (!this.game.stadium && this.game.emotes.key(e)) return
      if (!this.game.playing || ui.panelOpen) return
      if (this.game.workshop?.jig && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
        // A click leaves focus on Turn or Undo. Enter always runs the cart.
        e.preventDefault()
        if (!e.repeat) this.game.workshop.key('Enter')
        return
      }
      const choosing = this.game.choosing
      if (
        choosing &&
        ((e.code === 'Tab' && !this.game.stadium?.canSwitch) ||
          ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof HTMLButtonElement))
      )
        return
      if (['Escape', 'Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code))
        e.preventDefault()
      // Firefox opens its quick search with these two, whichever key of a keyboard has them.
      if ((e.key === "'" || e.key === '/') && !e.ctrlKey && !e.metaKey) e.preventDefault()
      // A Mac does not say when a key is let go under Cmd, so none is held with it.
      if (!e.metaKey) this.keys.add(e.code)
      // After Esc the browser only gives the mouse back on a fresh key or click.
      if (!document.pointerLockElement && e.code !== 'Escape' && !e.repeat) this.game.lock()
      if (e.repeat && this.game.stadium) return
      if (e.repeat && !['KeyQ', 'KeyE'].includes(e.code) && (e.shiftKey || !e.code.startsWith('Arrow'))) return
      this.press(meant(e), e)
      if (choosing && !this.game.choosing) this.game.lock()
    })
  }
  /** A mouse button, or the finger that stands for it. */
  click(button: number) {
    if (
      this.game.sanctuary?.entering ||
      this.game.workshop ||
      this.game.homeward.busy ||
      this.game.sim.character.saddle
    )
      return
    this.game.emotes.stop()
    if (this.game.sim.battle) {
      this.buttons[button] = true
      const me = this.game.fighting.me!
      if (button === 0 && this.game.fighting.on) me.intent.tap = CLICK
      if (button === 2 && this.game.fighting.on && me.hero!.shield) {
        const bar = this.game.sim.battle.contest?.bars(me, 'shield')
        if (bar) {
          ui.toast(bar)
          sound.deny()
        } else if (me.recharge > 0.35) sound.deny()
        else me.intent.shield = true
      }
      return
    }
    if (this.game.matching.manning) {
      if (button === 0) this.game.matching.pull()
      else if (button === 2) this.game.matching.ease()
      return
    }
    if (button === 0) this.game.builder.press()
    else if (button === 2) this.game.builder.lineUp()
    else if (button === 1) this.game.builder.copy()
  }
  unclick(button: number) {
    this.game.builder.release()
    this.buttons[button] = false
    if (button === 0) this.game.matching.loose()
  }
  /** A key goes down without a keyboard. */
  down(code: string, more: Modifiers = {}) {
    if (!more.shiftKey && !more.altKey) this.keys.add(code)
    this.press(code, more)
  }
  up(code: string) {
    this.keys.delete(code)
    if (code === 'Space') {
      this.game.matching.loose()
      this.releaseSpace()
    } else if (code.startsWith('Digit')) this.game.driver.releaseChannel(Number(code[5]))
  }
  press(code: string, e?: Modifiers) {
    // A shortcut of the browser's is not a key of the game's, in a match or a workshop as little as anywhere: only undo is both.
    if ((e?.metaKey || e?.ctrlKey) && code !== 'KeyZ') return
    // On the way back to the start there is only the menu.
    if (this.game.homeward.busy && code !== 'Escape') return
    if (this.game.sanctuary?.entering || this.game.sanctuary?.traveler.controls(code)) return
    if (!['KeyK', 'KeyN', 'KeyL'].includes(code) && (this.game.sim.battle || !code.startsWith('Shift')))
      this.game.emotes.stop()
    if (map.isOpen && ['Tab', 'Slash', 'KeyO', 'KeyP', 'KeyB', 'Enter', 'NumpadEnter'].includes(code))
      this.game.showMap(false)
    if (code === 'Home' && this.game.inLobby) return this.game.pause('home')
    if (this.game.stadium) return this.game.stadium.key(code)
    if (this.game.workshop?.key(code)) return
    if (this.game.matching.matchKey(code) || this.game.fighting.battleKey(code)) return
    const digit = code.match(/^Digit([1-9])$/)
    if (digit) {
      const n = Number(digit[1])
      if (keysWindow.isOpen && this.game.driver.machine?.seat && keysWindow.key) {
        this.game.driver.setKey(n)
        return
      }
      if (this.game.driver.machine) this.game.driver.channel(this.game.driver.machine, n)
      else if (e?.shiftKey && this.game.building) this.game.driver.assign(n)
      else this.game.toolbox.choose(n - 1)
      return
    }
    KEYS[code]?.(this.game, e)
  }
  /** Twice takes off while building on the starting platform. In flight, holding rises and a tap drops. */
  tapSpace() {
    const c = this.game.sim.character
    if (this.game.driver.machine || this.game.fly) return
    this.glideBy = -1
    this.spaceAt = performance.now()
    this.mayDrop = c.flying
    if (c.flying) return
    if (carried(c)) {
      this.hopping = true
      return
    }
    if (c.gliding) {
      c.gliding = false
      sound.tick()
      return
    }
    const twice = this.lastTap >= 0 && (this.game.clock - this.lastTap < 0.6 || !c.grounded) // a second press any time during the jump counts
    this.lastTap = twice ? -1 : this.game.clock
    if (twice && this.game.building && c.takeOff()) {
      sound.tick()
      return
    }
    if (this.openWing()) return
    if (this.game.sim.worms.lookout?.trimming && c.vel.z > 0) {
      if (c.grounded) this.hopping = true
      if (twice) this.glideBy = this.game.clock + 0.28
    }
  }
  get wing() {
    return GLIDERS[wardrobe.look.glider[0]] ?? GLIDERS.delta
  }
  private openWing() {
    if (!this.game.sim.character.glide(this.wing)) return false
    sound.flap()
    this.game.view.looked = -9
    return true
  }
  private releaseSpace() {
    if (this.mayDrop && performance.now() - this.spaceAt <= TAP) {
      this.game.sim.character.drop()
      this.lastTap = -1
    }
    this.mayDrop = false
  }
  /** Release for a menu without treating the browser's reply as another Escape. */
  releasePointer() {
    if (!document.pointerLockElement || this.releasing) return
    this.releasing = true
    document.exitPointerLock()
  }
  /** Turns the keys that are down into what we, our machine or the flying camera should do next. */
  wishes(dt: number) {
    const { sim } = this.game
    if (
      this.glideBy >= 0 &&
      (this.game.clock > this.glideBy || !this.game.playing || !sim.worms.lookout?.trimming || this.openWing())
    )
      this.glideBy = -1
    if (this.game.playing) this.game.pilots?.faceRun(this.game, dt)
    const k = (c: string) => this.game.playing && this.keys.has(c),
      axis = (a: string, b: string) => (k(a) ? 1 : 0) - (k(b) ? 1 : 0)
    const m = this.game.driver.machine,
      held = this.game.matching.manning,
      { stick } = this.game.touch,
      one = (n: number) => Math.max(-1, Math.min(1, n)),
      x = held ? 0 : one(axis('KeyD', 'KeyA') + stick.x),
      z = held ? 0 : one(axis('KeyS', 'KeyW') + stick.z)
    sim.input.x = sim.input.y = sim.input.z = 0
    sim.input.jump = false
    if (this.game.workshop?.open) {
      sim.input.steer = sim.input.pitch = 0
      sim.input.run = this.hopping = false
      return
    }
    sim.input.steer = m || this.game.fly ? 0 : x
    sim.input.pitch = m || this.game.fly ? 0 : -z
    sim.input.run = k('ShiftLeft') || k('ShiftRight')
    // Pushing the stick all the way is running, on your own feet.
    if (!m && !carried(sim.character) && Math.hypot(stick.x, stick.z) > 0.93) sim.input.run = true
    if (m) {
      m.occupied = true
      const still = keysWindow.isOpen
      m.controls = {
        throttle: still ? 0 : -z,
        steer: still ? 0 : x,
        /* they are choosing keys */ brake: k('Space') || this.game.touch.sinks(m),
        boost: sim.input.run,
        turn: axis('KeyQ', 'KeyE'),
        on: 0,
      }
      if (!keysWindow.isOpen || !keysWindow.key)
        for (let i = 1; i < 10; i++) if (k(`Digit${i}`)) m.controls.on |= 1 << i
    } else if (this.game.fly) {
      _v1.set(x, axis('KeyE', 'KeyQ'), z).multiplyScalar((sim.input.run ? 22 : 8) * dt)
      this.game.fly.add(_v1.applyQuaternion(_q.setFromEuler(_e.set(this.game.pitch, this.game.yaw, 0, 'YXZ'))))
      this.game.fly.y = Math.max(this.game.fly.y, sim.terrain.heightAt(this.game.fly.x, this.game.fly.z) + 0.25)
    } else if (x || z) {
      const l = Math.hypot(x, z),
        s = Math.sin(this.game.yaw),
        c = Math.cos(this.game.yaw)
      sim.input.x = (x * c + z * s) / l
      sim.input.z = (-x * s + z * c) / l
      if (sim.character.flying) {
        // W flies where you look. Small tilts stay level, so you keep your height while working.
        const up =
            Math.sign(this.game.pitch) * Math.min(Math.PI / 2, Math.max(0, Math.abs(this.game.pitch) - 0.25) * 1.45),
          ahead = -z / l,
          flat = Math.cos(up)
        sim.input.x = (x * c) / l - s * ahead * flat
        sim.input.z = (-x * s) / l - c * ahead * flat
        sim.input.y = Math.sin(up) * ahead
      }
    }
    if (k('Space') && !m && !this.game.fly && !held) {
      sim.input.jump = true
      if (sim.character.flying && performance.now() - this.spaceAt > TAP) sim.input.y = 1
    }
    if (this.hopping) {
      sim.input.jump = true
      this.hopping = false
    }
  }
}
