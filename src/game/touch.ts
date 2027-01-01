import { carried, reins } from '../core/person.ts'
import type { Machine } from '../core/vehicle.ts'
import { device } from '../ui/device.ts'
import { type Pad, Pads } from '../ui/pads.ts'
import type { Game } from './game.ts'
import { learned } from './store.ts'
import { map, ui } from './page.ts'
import { Aboard, type Needs as AboardNeeds } from './touch/aboard.ts'
import { fight, shoot, walk, type Needs as AfootNeeds } from './touch/afoot.ts'
import { key, type Needs as ButtonNeeds } from './touch/buttons.ts'
import { chip, type Needs as ChipNeeds } from './touch/chips.ts'
import { Fingers, type Needs as FingersNeeds } from './touch/fingers.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'choosing'
    | 'fighting'
    | 'input'
    | 'lock'
    | 'matching'
    | 'pause'
    | 'placing'
    | 'plan'
    | 'playing'
    | 'sim'
    | 'sling'
    | 'view'
    | 'voyage'
    | 'workshop'
  >
> &
  AfootNeeds &
  ChipNeeds &
  ButtonNeeds
/** And what its parts need, which it only hands on. */
type Whole = Needs & FingersNeeds & AboardNeeds

/** Playing with fingers. The left thumb has a stick, the right one looks around, and the hints that others read as keys become buttons. */
export class Touch {
  readonly game: Needs
  /** Where on the screen you point when building, from -1 to 1 each way. Null is the middle. */
  point: { x: number; y: number } | null = null
  readonly pads: Pads
  private readonly fingers: Fingers
  private readonly aboard: Aboard

  constructor(game: Whole) {
    this.game = game
    this.fingers = new Fingers(game)
    this.aboard = new Aboard(game)
    this.pads = new Pads((dx, dy) => this.fingers.look(dx, dy))
    ui.add(this.pads.root)
  }
  /** How far the stick is pushed, each from -1 to 1. */
  get stick() {
    return this.fingers.stick
  }
  /** Whether a tap on Down has this machine sinking. It goes on while a menu is open. */
  sinks(m: Machine) {
    return this.aboard.sinks(m)
  }
  bind(view: HTMLElement) {
    // Without this a tap is followed by a pretend mouse, which would press things again.
    view.addEventListener('touchstart', e => e.preventDefault(), { passive: false })
    view.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.fingers.press(e, view)
    })
    view.addEventListener('pointermove', e => this.fingers.move(e))
    for (const t of ['pointerup', 'pointercancel'] as const) view.addEventListener(t, e => this.fingers.lift(e))
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && device.touch) this.game.pause()
    })
    // Anything on screen that names a key can be tapped instead.
    document.getElementById('ui')!.addEventListener('click', e => {
      const target = (e.target as Element).closest<HTMLElement>('[data-press]')
      const code = target?.dataset.press
      // Both the lineup and the results use the same actions on mouse and touch.
      const choosing = this.game.choosing && !!target?.closest('.setup, .matchcard')
      if (!code || !this.game.playing || !(device.touch || choosing)) return
      this.game.input.down(code)
      this.game.input.up(code)
      if (choosing && !this.game.choosing) this.game.lock()
    })
  }
  /** Lets go of everything. */
  drop() {
    this.fingers.forget()
    this.pads.drop()
    this.aboard.letGo()
  }

  /** Works out the buttons for this moment from the hints that would name the keys. */
  frame(prompts: [string, string][], m: Machine | null) {
    const g = this.game
    this.aboard.settle(device.touch ? m : null)
    if (!g.board.on) this.point = null
    ui.point(this.point)
    if (
      g.workshop?.open ||
      g.board.on ||
      g.sling.on ||
      g.plan.on ||
      !device.touch ||
      !g.playing ||
      ui.panelOpen ||
      map.isOpen
    ) {
      this.pads.hide()
      return
    }
    const b = g.sim.battle,
      match = g.sim.match
    if ((b && !g.fighting.on) || (match && (match.phase === 'lobby' || match.phase === 'over'))) {
      this.pads.hide()
      return
    }
    if (g.workshop || g.sim.character.saddle) prompts = []
    const says = new Map(prompts),
      out: Pad[] = b ? fight(g) : m ? this.aboard.buttons(m) : match?.phase === 'play' ? shoot(g) : walk(g, says)
    for (const [k, t] of prompts) out.push(...chip(g, k, t))
    if (g.plan.open && !g.fighting.me!.down) out.push({ ...key(g, 'KeyB', 'Buy defenses'), kind: 'chip' })
    if (b?.phase === 'rest' && !g.plan.open && !b.me && !g.fighting.me!.down)
      out.push({ ...key(g, 'Enter', 'Start now'), kind: 'chip' })
    const c = g.sim.character,
      rides = (reins(c) && !c.saddle) || c.gliding,
      wheel = out.some(p => p.kind === 'wheel'),
      lifted = !!m && !out.some(p => p.kind === 'main'),
      steering = g.matching.manning || wheel || lifted ? 'none' : rides ? 'anywhere' : 'left'
    if (steering !== this.fingers.steering) {
      this.fingers.steering = steering
      this.fingers.forget()
      this.pads.stick(null)
      this.aboard.letGo()
    }
    if (m) this.aboard.pedal(m, this.stick, steering === 'none')
    // One thing at a time, and never again once they have done it.
    this.pads.tell(
      steering === 'left' && !learned.has('move') && !g.fighting.me?.down ? (m ? 'Steer' : 'Move') : '',
      g.fighting.me?.down
        ? ''
        : b
          ? g.placing.slot !== null
            ? 'Tap where you want the snare'
            : learned.has('aim') || (b.phase === 'rest' && !b.contest)
              ? (g.fighting.advice?.text ?? '')
              : 'Tap an enemy to target them'
          : rides
            ? learned.has('ride')
              ? ''
              : c.perch
                ? 'Drag left or right to steer'
                : 'Drag to steer: up dives, down climbs'
            : m ||
                c.saddle ||
                g.view.pet.on ||
                c.swimming ||
                g.view.lookout.watching ||
                g.voyage.duty?.guiding ||
                learned.has('look')
              ? ''
              : 'Drag to look around',
    )
    this.pads.root.classList.toggle('war', !!b)
    this.pads.root.classList.toggle('aboard', (!!m && !lifted) || rides)
    this.pads.root.classList.toggle('riding', !!m || carried(c) || c.gliding)
    this.pads.show(out, steering === 'left' || (steering === 'anywhere' && !!this.fingers.stickHeld))
  }
}
