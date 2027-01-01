import type { Link, Part } from '../core/build.ts'
import type { Visit } from '../core/garage.ts'
import { inSlip } from '../core/boatyard.ts'
import { def } from '../core/catalog.ts'
import { DEFENSES } from '../core/defenses.ts'
import { NEAR } from '../core/rider.ts'
import { channelOf, landingCores, type Machine } from '../core/vehicle.ts'
import type { Game } from './game.ts'
import { copyGives, keyNext, riddleAt } from './howto.ts'
import { boards, DROP, OUT } from './names.ts'
import { beside } from './trek.ts'
import type { Needs as PilotNeeds } from './lookout.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'building'
    | 'driver'
    | 'fighting'
    | 'input'
    | 'kits'
    | 'matching'
    | 'pilots'
    | 'plan'
    | 'rigging'
    | 'sim'
    | 'toolbox'
    | 'voyage'
  >
> &
  PilotNeeds

/** A stud along or across, and with Alt a plate up or down: one prompt, since both move it a step. */
const NUDGE: [string, string] = [`Arrows, ${/Mac/.test(navigator.platform) ? 'Option' : 'Alt'} ↑ ↓`, 'Nudge']
/** What a key is for, where the sea has another use for it than the land. No words mean it does nothing to speak of. */
export type Words = { F?: string; P?: string }

/** The hints beside the keys: what you could press now. */
export class Hints {
  readonly game: Needs

  constructor(game: Needs) {
    this.game = game
  }

  atGarage(seat: Part | null, clear: boolean): [string, string][] {
    if (seat) {
      if (this.game.sim.taken(seat)) return [['', 'Bay in use']]
      const keys: [string, string][] = [['F', 'Get in']]
      if (seat.links[0].group.fixed) keys.push(['P', 'Save build'])
      return keys
    }
    if (!clear) return [['', 'Step back to the entrance to build']]
    const choices: [string, string][] = [
      ['F', 'Build roadster'],
      ['H', 'Build dune buggy'],
    ]
    choices.push(['P', 'My builds'])
    return choices
  }
  prompts(m: Machine | null, garage: Visit | null): [string, string][] {
    if (this.game.sim.character.saddle) return []
    if (m && garage) {
      if (garage.raised)
        return [
          ['G', 'Lower and drive'],
          ...(garage.color !== null ? [['C', 'Repaint'] as [string, string]] : []),
          ['F', 'Get out and build'],
        ]
      return Math.abs(m.speed) > 1.2
        ? [['Space', 'Brake for repairs']]
        : [
            ['G', 'Repair and lift'],
            ['F', OUT],
          ]
    }
    const b = this.game.sim.battle,
      fallen = b && this.game.fighting.reviveTarget
    if (b && fallen)
      return this.game.input.keys.has('KeyF') ? [] : [['Hold F', `Help ${b.names[b.heroes.indexOf(fallen)]} up`]]
    const spot = b?.phase === 'rest' ? b.siteBy(this.game.fighting.me!) : null
    if (b && spot) {
      const cost = b.price(spot),
        d = DEFENSES[spot.kind]
      if (cost !== null)
        return [
          ['F', `${d.levels ? (spot.level ? `Better ${d.name.toLowerCase()}` : d.name) : d.about}, ${cost} coins`],
        ]
    }
    if (this.game.plan.open && b!.round) return [['B', 'Buy defenses']]
    if (b)
      return this.game.fighting.on && b.round <= 1 && this.game.fighting.me!.wait[0] === 0 && b.phase === 'rest'
        ? [
            ['Click', this.game.fighting.me!.hero!.left],
            ['Right click', this.game.fighting.me!.hero!.right],
            ['Shift', 'Dodge'],
            ['Tab', 'Target an enemy'],
            ...(this.game.plan.open ? [['B', 'Buy defenses'] as [string, string]] : []),
          ]
        : []
    const match = this.game.sim.match
    if (!match) {
      const sea = this.game.pilots?.hints(this.game) ?? this.game.voyage.prompts(m)
      return Array.isArray(sea) ? sea : this.game.rigging.prompts(this.hints(m, sea ?? undefined))
    }
    if (match.phase === 'lobby' || match.phase === 'over') return []
    if (match.phase === 'play')
      return this.game.matching.manning
        ? this.game.matching.drawn !== null &&
          !this.game.matching.pressing &&
          performance.now() - this.game.matching.pulledAt > 300
          ? [
              ['Click', 'Fire'],
              ['Right click', 'Don’t fire'],
            ]
          : [
              ['Mouse', 'Aim'],
              ['Hold click or Space', 'Pull back'],
              ['Let go', 'Fire'],
              ['Esc', 'Menu'],
            ]
        : [
            ['W A S D', 'Fly around'],
            ['E Q', 'Up, down'],
            ['Shift', 'Faster'],
          ]
    return this.game.matching.me.ready
      ? []
      : [
          ...this.hints(m).filter(([k]) => k !== 'G' && k !== 'B' && k !== 'P'),
          ['9', 'Move your frog'],
          ['U', 'Take it all down'],
          ['P', 'Kept forts'],
          ['Enter', 'Ready'],
        ]
  }
  /** `sea` is what F and P do at a pier and in the water, where that is not what they do on land. */
  private hints(m: Machine | null, sea: Words = {}): [string, string][] {
    if (m) {
      const jacked = m.seat && this.game.sim.build.jacksOf(m.seat.links[0]).length,
        flyer = !!m.thrusters.length && !!(m.balloons.length || m.pads.length),
        up = this.flying(m),
        choose: [string, string][] = flyer || up ? [['J', 'Flight keys']] : [],
        motors: [string, string][] = m.motors.length ? [['Q E', 'Turn motors']] : [],
        out: [string, string][] = [
          ['F', OUT],
          ['R', 'Flip upright'],
        ]
      if (jacked) return [['G', this.drops(m.seat!)], ['F', OUT], ...choose]
      if (!choose.length) return [...out, ...this.channels(m), ...motors]
      // A flying machine has one row, at rest and in the air: what flies it first, in the order of W, A, S and D.
      const k = this.game.sim.vehicles.flyKeys(m),
        first = [...k.w, ...k.a, ...k.s, ...k.d],
        rank = (n: number) => (first.includes(n) ? first.indexOf(n) : first.length + n)
      return [
        ...this.channels(m).sort((a, b) => rank(+a[0]) - rank(+b[0])),
        ...(up ? ([['Space', m.balloons.length ? 'Descend' : 'Brake']] as [string, string][]) : []),
        ...motors,
        ...out,
        ...choose,
      ]
    }
    const c = this.game.sim.character,
      w = c.perch
    if (c.roost?.riding)
      return [
        ['A D', 'Turn'],
        ['W', 'Dive'],
        ['S', 'Climb'],
        ['Shift', 'Faster'],
        ['F', 'Let go'],
        ['Space', 'Jump off'],
      ]
    if (c.roost)
      return [
        ['F', 'Ride the eagle'],
        ['Space', 'Jump off'],
      ]
    if (c.gliding)
      return [
        ['A D', 'Turn'],
        ['W', 'Dive'],
        ['S', 'Slow down'],
        ['Space', 'Fold the glider'],
      ]
    if (w?.riding) {
      const side = beside(this.game.sim.terrain, c.pos, c.yaw)
      return [
        ['A', 'Pull left'],
        ['D', 'Pull right'],
        ['F', 'Let go'],
        side ? [`${side} Space`, 'Jump to the landing'] : ['Space', 'Jump off'],
      ]
    }
    if (w) return [w.back <= NEAR ? ['F', 'Ride the worm'] : ['W', 'Walk to the front to ride it'], ['Space', 'Jump']]
    if (c.vel.y < -1 && c.canGlide) return [['Space', 'Open your glider']]
    const l = this.game.builder.aim?.link,
      out: [string, string][] = []
    if (this.game.builder.snap?.action === 'lift') out.push(['Click', 'Lift it onto a jack'])
    else if (this.game.toolbox.held) {
      // On the squares of a puzzle whose pieces lie any way around.
      if (this.game.builder.sweeps) out.push(['Click', 'Hold and sweep to lay more'])
      this.holding(l, out)
    }
    const kit = this.game.toolbox.kit
    if (kit) out.push(['Click', `Put down ${kit.name}`], ['Q E', 'Turn'], ['Arrows', 'Nudge'])
    const full = !!this.game.toolbox.held || !!kit
    if (this.game.toolbox.held || kit) out.push(['Esc', 'Put away'])
    // What belongs to a wall stays as it is. A stone of it has a color to give.
    const own = !l?.part.kept
    const stone = l && this.game.building ? this.game.sim.puzzles.stoneOf(l.part) : undefined
    // A crucible is where the plates of its color come from.
    if (stone)
      out.push([
        'C',
        stone.pair.count ? 'Take its plates' : copyGives(stone.wall.spec, stone.pair.color, this.game.toolbox.held),
      ])
    // At a puzzle that is not done, what nobody could guess comes first: where its pieces come from, until one is in
    // hand, and that a groove is broken.
    const riddle = riddleAt(this.game.sim.puzzles.list, c.pos),
      held = this.game.toolbox.held
    if (riddle && this.game.building && !stone && (riddle.broken || !(held && def(held.id).h === 1)))
      out.unshift(keyNext(riddle))
    if (l && this.game.building && own) {
      if (!full) out.push(NUDGE)
      out.push(['X', 'Remove'], ['C', 'Copy'])
    } else if (this.game.builder.chip) out.push(['X', 'Remove'])
    const building = this.game.builder.building
    if (this.game.building && building !== undefined)
      out.push(['Shift X', this.game.sim.terrain.bushes.has(building) ? 'Remove bush' : 'Remove building'])
    if (l && this.game.building && channelOf(l.part)) out.push(['Shift 1–9', `Channel ${channelOf(l.part)}`])
    const { build, terrain, vehicles } = this.game.sim,
      jack = l && build.jacksOf(l)[0],
      boat = !!jack && this.drops(jack) === 'Launch boat',
      seat = jack || sea.F !== undefined ? null : this.game.driver.nearSeat(),
      found = seat && vehicles.machineOf(seat)
    if (sea.F) out.push(['F', sea.F])
    else if (sea.F === undefined && jack) out.push(['F', boat ? 'Launch boat' : DROP])
    else if (seat) out.push(['F', boards(found, terrain.dry)])
    // On a pier P is the pier's: its boat, or else the garage.
    if (sea.P) out.push(['P', sea.P])
    else if (jack && !this.game.toolbox.held && !this.game.voyage.pier())
      out.push(['P', boat ? 'Save boat' : 'Save this build'])
    if (l && !jack && this.game.building && !this.game.toolbox.held && own)
      out.push(['G', l.group.fixed ? 'Free from the ground' : 'Put on a jack'])
    // With something in hand the row is about that, and long enough.
    if (!full && c.flying) out.push(['Space', 'Hold to rise, tap to drop'])
    else if (!full && c.swimming) out.push(['Space', 'Swim faster'])
    if (this.game.building && !full && !l) out.push(['Tab', 'Find a piece'])
    // With something in hand, Esc comes first and the row is long enough. Nothing can be built on the open sand.
    const wild = !this.game.building && this.game.sim.terrain.isWild(c.pos.x, c.pos.z)
    if (!this.game.toolbox.held && !wild) {
      if (riddle && !this.game.building) out.unshift(['B', `Build on the ${riddle.on}`])
      else out.push(['B', this.game.building ? 'Stop building' : 'Build'])
    }
    return out
  }
  /** What taking the jack away is called. In a berth it is a boat, whatever stands there. */
  private drops(on: Part) {
    const { build, terrain } = this.game.sim
    return inSlip(terrain.piers, build.worldPose(on.links[0]).pos) ? 'Launch boat' : DROP
  }
  /** Why what is in hand cannot go where it points, or nothing. */
  refusal() {
    const { builder, kits } = this.game
    if (kits.spot) return kits.spot.why
    return builder.snap && !builder.snap.valid ? builder.snap.reason : ''
  }
  /** What can be done with the piece in hand. Wheels find their own way onto an axle. */
  private holding(l: Link | undefined | null, out: [string, string][]) {
    const { builder, toolbox } = this.game,
      d = def(toolbox.held!.id)
    if (d.wheel) return
    out.push(
      ['Q E', 'Turn'],
      [
        'T',
        builder.orientation.flat ? 'Stand up' : builder.stance === 1 && !builder.square ? 'Lay on edge' : 'Lay flat',
      ],
      NUDGE,
    )
    if (l && !l.part.def.wheel)
      out.push([
        'Right click',
        l.part.def.category === 'Stairs' && d.category === 'Stairs' ? 'Continue the stairs' : 'Center on it',
      ])
  }
  /**
   * Whether W, A, S and D work its thrusters: in the air, and at rest from the moment its lift is on, where the first touch
   * of a key wakes it. On its wheels they are still the wheels' keys, and move nothing that has no engine.
   */
  flying(m: Machine) {
    if (m.aloft) return true
    const lit = m.balloons.some(p => p.up && !p.links[0].group.fixed)
    return lit && (!!m.power || !m.wheels.some(w => w.contact))
  }
  /** One hint per channel in use, naming what it works. */
  private channels(m: Machine): [string, string][] {
    const out: [string, string][] = [],
      { weight } = this.game.sim.vehicles.balance(m),
      total = m.balloons.reduce((sum, p) => sum + p.def.lift!, 0)
    for (let n = 1; n < 10; n++) {
      const on = (p: Part) => channelOf(p) === n,
        words: string[] = [],
        b = m.balloons.filter(on),
        pads = m.pads.filter(on)
      const jets = m.thrusters.filter(on)
      if (jets.length) {
        const prop = jets.some(p => p.def.prop),
          rocket = jets.some(p => !p.def.prop)
        // Those that point ahead are for stopping: with the same word as the engines, two keys would read alike.
        const e = this.game.sim.vehicles.effect(m, n),
          one = e.ahead < 0 ? 'Braking rocket' : 'Rocket'
        const name = prop ? (rocket ? 'Propeller + rocket' : 'Propeller') : jets.length === 1 ? one : `${one}s`
        words.push(['Turn right', name, 'Turn left'][e.turn + 1])
      }
      if (m.motors.some(on)) words.push('Motor')
      const shared = words.length > 0 && b.length + pads.length > 0
      if (b.length) {
        // Whether they are on, and then how much of the weight these carry by themselves.
        const up = b.some(p => p.up),
          share = b.reduce((s, p) => s + (p.up ? p.def.lift! : 0), 0) / weight,
          cores = b.filter(p => p.def.gravity).length,
          what = !cores ? 'Balloons' : cores === b.length ? 'Antigravity' : 'Balloons and antigravity'
        // Describe a two-stage lift by its actual capacity, even after rewiring it.
        const capacity = b.reduce((sum, p) => sum + p.def.lift!, 0)
        const simple = !shared && m.balloons.every(p => p.def.gravity)
        if (simple && capacity > weight && landingCores(total - capacity, weight)) {
          const cushioned = m.balloons.every(p => on(p) || p.up)
          words.push(!up ? 'Take off' : cushioned ? 'Land' : 'Cut lift')
        } else if (simple && landingCores(capacity, weight) && total - capacity > weight)
          words.push(`Soft landing (${up ? 'on' : 'off'})`)
        else words.push(`${what} (${up ? `on - ${Math.floor(share * 100)}% of weight` : 'off'})`)
      }
      if (pads.length && !b.length) words.push(`Hover pads (${pads.some(p => p.up) ? 'on' : 'off'})`)
      if (words.length) out.push([`${n}`, shared ? `Tap: ${words.pop()}. Hold: ${words.join(', ')}` : words.join(', ')])
    }
    return out
  }
  /** What some channels do together, in a word or two. */
  does(m: Machine, channels: number[]) {
    const on = (p: Part) => channels.includes(channelOf(p)!),
      e = this.game.sim.vehicles.effect(m, ...channels),
      motor = m.motors.some(on)
    if (!m.thrusters.some(on)) return motor ? 'Motor' : ''
    const way = e.turn
      ? e.turn > 0
        ? 'Turn left'
        : 'Turn right'
      : Math.abs(e.up) > Math.abs(e.ahead)
        ? e.up > 0
          ? 'Up'
          : 'Down'
        : e.ahead > 1
          ? 'Forward'
          : e.ahead < -1
            ? 'Backward'
            : 'Boost'
    return motor ? `${way}, motor` : way
  }
}
