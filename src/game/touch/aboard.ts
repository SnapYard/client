import { channelOf, landingCores, type Machine } from '../../core/vehicle.ts'
import type { Pad } from '../../ui/pads.ts'
import type { Game } from '../game.ts'
import { DOWN, GAS, UP } from '../names.ts'
import { QUICK } from './fingers.ts'
import { key, type Needs as ButtonNeeds } from './buttons.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'driver' | 'input' | 'sim'>> & ButtonNeeds

/** The channels that carry a machine, and apart from them those that only soften its landing. */
export function lifts({ sim }: Pick<Game, 'sim'>, m: Machine) {
  const { weight } = sim.vehicles.balance(m),
    by = new Map<number, number>()
  for (const p of m.balloons) by.set(channelOf(p)!, (by.get(channelOf(p)!) ?? 0) + p.def.lift!)
  const all = [...by.keys()],
    soft = all.filter(n => landingCores(by.get(n)!, weight)),
    main = all.filter(n => !soft.includes(n))
  // Several that are weak by themselves are what carries it.
  return main.length ? { main, soft } : { main: soft, soft: [] }
}

/** The buttons of whoever drives or flies something, and what the pedals among them ask for. */
export class Aboard {
  private readonly g: Needs
  /** The pedals and the arrows of a car, and Down of a flying machine. */
  private readonly pedals = { gas: false, brake: false, docking: false, turn: 0, down: false }
  /** The seat of the machine that a tap on Down has sinking with no finger on it, until it is down, Up or Down is tapped, or its pilot leaves. */
  private sinking: number | null = null
  /** When Down was pressed, or null if letting go of it soon is no tap that switches it on. */
  private tapped: number | null = null
  constructor(game: Needs) {
    this.g = game
  }
  sinks(m: Machine) {
    return this.sinking !== null && m.seat?.id === this.sinking && m.balloons.length > 0
  }
  /** Down on the ground, it should stay there. Before the buttons are worked out, so that they are lit as it is now. */
  settle(m: Machine | null) {
    const { pedals: p } = this,
      { sim, input, driver } = this.g
    if (!m || !this.sinks(m)) this.sinking = null
    if (!m?.balloons.length) {
      // They got out with a finger still on Down.
      if (p.down) input.keys.delete('Space')
      p.down = false
      return
    }
    if (this.sinking === null && !p.down) return
    if (!m.wheels.some(w => w.contact) && !sim.homeward.down(m)) return
    for (const n of lifts(this.g, m).main) if (this.isUp(m, n)) driver.lift(m, n)
    this.sinking = null
  }
  /** Lets go of every pedal. Down stays on if a tap has switched it on: it is no finger's. */
  letGo() {
    Object.assign(this.pedals, { gas: false, brake: false, docking: false, turn: 0, down: false })
    this.g.input.keys.delete('Space')
  }
  /** Does what the pedals under the thumbs ask for. With no stick to steer by, they steer as well. */
  pedal(m: Machine, stick: { x: number; z: number }, stickless: boolean) {
    const { pedals: p } = this,
      { keys } = this.g.input
    if (p.down) keys.add('Space')
    if (!stickless) return
    stick.x = p.turn
    // Keep holding a boat at the pier. Lift and press again to back out.
    const slows = p.brake && (p.docking || m.speed > 1)
    stick.z = p.gas ? -1 : p.brake && !slows ? 1 : 0
    if (slows) keys.add('Space')
    else keys.delete('Space')
  }
  private isUp(m: Machine, n: number) {
    return m.balloons.some(p => p.up && channelOf(p) === n)
  }
  buttons(m: Machine): Pad[] {
    // Up on a jack or on a garage's lift there is nowhere to drive.
    if (m.seat && this.g.sim.build.jacksOf(m.seat.links[0]).length) return []
    const { pedals } = this,
      hold = (id: string, kind: Pad['kind'], text: string, icon: Pad['icon'], what: 'gas' | 'brake'): Pad => ({
        id,
        kind,
        text,
        icon,
        down: () => {
          pedals[what] = true
          if (what === 'brake') pedals.docking = !!m.marine.length && !m.wheels.length && m.speed > 1
        },
        up: () => {
          pedals[what] = false
          if (what === 'brake') pedals.docking = false
        },
      })
    if (m.balloons.length) {
      const { main, soft } = lifts(this.g, m),
        up = main.length > 0 && main.every(n => this.isUp(m, n))
      return [
        {
          id: 'up',
          kind: 'main',
          text: UP,
          icon: 'jump',
          on: up,
          down: () => {
            this.sinking = this.tapped = null
            for (const n of [...soft, ...main]) if (!this.isUp(m, n)) this.g.driver.lift(m, n)
          },
        },
        this.downward(m),
        ...this.boosters(m),
        ...this.cushions(m),
      ]
    }
    // A thumb may slide from one arrow to the other.
    const arrow = (way: -1 | 1): Pad => ({
      id: way < 0 ? 'steer-left' : 'steer-right',
      kind: 'wheel',
      text: way < 0 ? 'Left' : 'Right',
      icon: way < 0 ? 'west' : 'east',
      down: () => (pedals.turn = way),
      drag: dx => (pedals.turn = dx * way < -46 ? -way : way),
      up: () => (pedals.turn = 0),
    })
    return [
      arrow(-1),
      arrow(1),
      hold('gas', 'main', GAS, 'gas', 'gas'),
      hold('brake', 'side', pedals.docking || m.speed > 1 ? 'Brake' : 'Reverse', 'brake', 'brake'),
      ...(m.thrusters.length ? [key(this.g, 'ShiftLeft', 'Boost', 'boost')] : []),
      ...this.cushions(m),
      ...(m.motors.length
        ? [
            { ...key(this.g, 'KeyQ', 'Motor', 'left'), turns: 'left' as const },
            { ...key(this.g, 'KeyE', 'Motor', 'right'), turns: 'right' as const },
          ]
        : []),
    ]
  }
  /** Down: held, it sinks for as long. A tap has it sink by itself, and the next press ends that. */
  private downward(m: Machine): Pad {
    return {
      id: 'down',
      kind: 'side',
      text: DOWN,
      icon: 'drop',
      on: this.sinks(m),
      down: () => {
        this.tapped = this.sinks(m) ? null : performance.now()
        this.sinking = null
        this.pedals.down = true
      },
      up: cut => {
        if (!cut && this.tapped !== null && performance.now() - this.tapped < QUICK) this.sinking = m.seat?.id ?? null
        this.tapped = null
        this.pedals.down = false
        this.g.input.keys.delete('Space')
      },
    }
  }
  /** Sets a build down off its hover pads, and lifts it again. */
  private cushions(m: Machine): Pad[] {
    if (!m.pads.length) return []
    const on = m.pads.some(p => p.up)
    return [
      {
        id: 'cushions',
        kind: 'chip',
        text: on ? 'Set down' : 'Hover',
        on,
        down: () => {
          const of = m.pads.filter(p => !!p.up === on).map(p => channelOf(p)!)
          for (const n of new Set(of)) this.g.driver.lift(m, n)
        },
      },
    ]
  }
  /** A button for every channel that the stick does not work already. */
  private boosters(m: Machine): Pad[] {
    const k = this.g.sim.vehicles.flyKeys(m),
      // Without wheels the stick does nothing until it is in the air.
      stick = m.wheels.length ? new Set([...k.w, ...k.a, ...k.s, ...k.d]) : new Set<number>(),
      out: Pad[] = []
    for (let n = 1; n < 10; n++) {
      const jets = m.thrusters.filter(p => channelOf(p) === n),
        motor = m.motors.some(p => channelOf(p) === n)
      if ((!jets.length && !motor) || stick.has(n)) continue
      const { turn } = this.g.sim.vehicles.effect(m, n),
        text = !jets.length
          ? 'Motor'
          : turn
            ? turn > 0
              ? 'Turn left'
              : 'Turn right'
            : jets.some(p => p.def.prop)
              ? 'Propeller'
              : 'Rocket'
      out.push({
        ...key(this.g, `Digit${n}`, text, jets.length ? 'boost' : 'right'),
        kind: out.length < 3 ? 'side' : 'chip',
        turns: turn > 0 ? 'left' : turn < 0 ? 'right' : undefined,
      })
    }
    return out
  }
}
