import { CALL, type Lookout } from '../core/lookout.ts'
import { NEAR, type Perch } from '../core/rider.ts'
import { words } from '../ui/device.ts'
import type { Sailing } from '../ui/sailing.ts'
import type { Game } from './game.ts'
import { discover, found } from './store.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'clock' | 'driver' | 'fly' | 'input' | 'sim' | 'toolbox' | 'view' | 'yaw'>>
/** And what it needs to turn the view, which nothing else here does. */
export type Facing = Readonly<Pick<Game, 'clock' | 'fly' | 'sim' | 'view'>> & Pick<Game, 'yaw'>

/** Each landing as seen from above, beginning at the arch. */
const TURNS = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]
const distance = (x: number, z: number) => Math.hypot(x, z)

/** Directions stay with the lookout. A player who walks away can go about the rest of the island as usual. */
export class SandPilots {
  private welcomeUntil: number | null = null
  private readonly firstVisit = found('first-steps') && !found('hoopworm')
  private finished = found('hoopworm')
  private trial = false
  private missed = false
  private leftDeck = false
  private aboard: Perch | null = null
  private readonly tower: Lookout
  constructor(tower: Lookout) {
    this.tower = tower
  }

  /** After a sideways landing, bring the head into view until the player looks around. */
  faceRun(g: Facing, dt: number) {
    const h = g.sim.character.perch
    // A late jumper may still be walking forward when the drum is free for the next person.
    if (!h || h.riding) this.aboard = null
    else if (h.worm.call === CALL.ready || this.leftDeck) this.aboard = h
    if (!h || h !== this.aboard || g.fly || g.clock - g.view.looked < 1.4) return
    const turn = h.heading - g.yaw
    g.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-5 * dt))
  }

  canBeat(g: Needs) {
    const c = g.sim.character
    return (
      !c.seat &&
      !c.flying &&
      !c.roost &&
      !c.perch &&
      !c.gliding &&
      !g.fly &&
      !this.tower.called &&
      this.tower.atDrum(c.pos)
    )
  }

  /** Hints become buttons on a touch screen. Only the player beside the drum can sound it. */
  hints(g: Needs): [string, string][] | null {
    const c = g.sim.character,
      l = this.tower
    if (c.seat || g.fly || c.flying || c.roost) return null
    if (c.perch) {
      if (!c.perch.riding && c.perch === this.aboard && c.perch.back <= NEAR)
        return [
          ['F', 'Fire harpoons'],
          ['Space', 'Jump off'],
        ]
      return null
    }
    if (this.canBeat(g)) return [['F', 'Beat the drum']]
    if (c.gliding && l.trimming)
      return [
        ['A D', 'Turn'],
        ['Space', 'Fold the glider'],
      ]
    const z = c.pos.z - l.line.z
    if (Math.abs(c.pos.x - l.line.x) < 3.5 && z >= -6.9 && z < 6 && !c.gliding && c.pos.y > l.line.y - 5) {
      if (c.canGlide) return [['Space', 'Glide']]
      if (c.grounded) return [['Space', 'Jump']]
    }
    return null
  }

  /** Borrow the island compass until the harpoons go in. From there the usual trail leads to the temple. */
  guide(g: Needs, compass: Sailing) {
    const l = this.tower,
      c = g.sim.character,
      p = c.pos,
      { x, y, z } = l.base,
      dx = p.x - x,
      dz = p.z - z,
      h = p.y - y,
      far = distance(dx, dz),
      deck = l.line.y
    this.welcomeUntil ??= g.clock + 14
    if (c.perch?.riding && this.trial) {
      if (!this.finished) discover('hoopworm')
      this.finished = true
      this.trial = this.missed = this.leftDeck = false
    }
    if (
      c.seat ||
      c.flying ||
      c.roost ||
      c.perch?.riding ||
      far > (this.leftDeck || this.missed || this.aboard ? 220 : 80)
    ) {
      this.trial = this.missed = this.leftDeck = false
      return false
    }
    const point = (title: string, what: string, a: number, b: number, badge?: string) => {
      const d = distance(a - p.x, b - p.z)
      compass.set(title, d, Math.atan2(a - p.x, p.z - b) + g.yaw, what, badge)
      return true
    }
    const w = l.called
    if (c.perch) {
      this.leftDeck = this.missed = false
      if (c.perch !== this.aboard) return false
      return point(
        'On its back',
        c.perch.back > NEAR ? 'Walk toward the head' : words('Press F to fire both harpoons', 'Tap Fire harpoons'),
        c.perch.worm.head.x,
        c.perch.worm.head.z,
        '',
      )
    }
    if (this.trial && dz > 12.6 && !c.grounded) this.leftDeck = true
    if (this.leftDeck && ((c.grounded && p.y < deck - 2) || dz > 53)) {
      this.missed = true
      this.leftDeck = false
    }
    const lift = distance(p.x - l.lift.x, p.z - l.lift.z)
    if (lift < 1.95 && p.y > deck - 0.32 && Math.abs(p.y - l.lift.y) < 0.4) {
      this.missed = false
      return point('Top deck', 'Step off toward the drum', l.lift.x, z + 4, '')
    }
    if (lift < 1.65 && Math.abs(p.y - l.lift.y) < 0.35)
      return point('Elevator', 'Ride up to the deck', l.lift.x, z + 4, Math.ceil(deck - l.lift.y) + ' m')
    if (this.missed && dz > 5 && lift > 8)
      return point(
        'Missed the worm',
        c.gliding
          ? words('Space to fold, then take the elevator', 'Fold, then take the elevator')
          : 'Take the elevator and try again',
        l.lift.x,
        l.lift.z,
      )
    if ((this.missed || (dz > 7 && lift < 15)) && dz > 5 && p.y < deck - 2)
      return point(
        'Elevator',
        l.lift.y < y + 0.45 ? 'Step aboard to try again' : 'Board when it reaches the sand',
        l.lift.x,
        l.lift.z,
      )

    if (this.trial && this.leftDeck && dz <= 53 && p.y > y + 4 && w)
      return point(
        c.gliding ? 'Aim for its back' : 'Open your glider',
        c.gliding ? 'Land just behind the head' : words('Press Space again', 'Tap Glide'),
        x,
        l.lane,
      )
    if (Math.abs(dx) < 7.55 && Math.abs(dz) < 7.35 && h > 0.05 && p.y < deck - 0.15 && !c.gliding)
      return this.stairs(point, dx, dz, h)
    if (Math.abs(dx) < 7.6 && dz >= -7.3 && dz < 15 && p.y >= deck - 0.3 && p.y < deck + 3.6) {
      this.trial = true
      this.missed = false
      // Round the last railing before pointing across the gallery.
      if (dz < -3.1 && dx > 2.9) return point('Top deck', 'Follow the arrows to the drum', x + 5.25, z + 0.25, '')
      if (!w) {
        const at = l.atDrum(p)
        return point(
          'Call a hoopworm',
          at ? words('Press F to beat the drum', 'Tap Beat the drum') : 'Walk over to the drum',
          l.drum.x,
          l.drum.z,
          at ? '' : undefined,
        )
      }
      const cue = l.signal(g.input.wing)
      if (cue === 'past')
        return point('It passed the deck', 'Head back to the drum for another try', l.drum.x, l.drum.z)
      if (Math.abs(dx) > 2.62 && dz < 7) return point('The worm is coming', 'Step onto the teal runway', x, z + 4.82)
      if (dz < 9 || Math.abs(dx) > 2.62)
        return point('The worm is coming', 'Follow the arrows to the line', x, l.line.z)
      if (cue === 'wait' && g.view.lookout.watching)
        return point('Here it comes!', 'Wait for the line to turn green', x, l.lane, '')
      if (cue === 'wait')
        return point(
          w.call === CALL.coming ? 'Get ready' : 'Watch the line',
          words('Jump on green, then Space to glide', 'Jump on green, then tap Glide'),
          x,
          l.lane,
          '',
        )
      return point('Jump now!', words('Space to jump, then Space to glide', 'Tap Jump, then Glide'), x, l.lane, '')
    }
    if (dz < 4 && c.grounded) this.missed = this.leftDeck = false
    if (c.gliding || !c.grounded || g.toolbox.held || g.toolbox.kit) return false
    if (Math.abs(dx - 5.25) < 3.35 && dz >= -12 && dz < -3 && h < 0.7)
      return point('Hoopworm Lookout', 'Climb the teal stairs', x + 5.25, z + 5.25, '')
    // Give someone trying the buggy room to learn about vehicles in the starter yard.
    const onWay = dz < -7 && dz > -42 && Math.abs(dx) < 16
    if (
      onWay ||
      (this.firstVisit &&
        !this.finished &&
        g.clock < this.welcomeUntil &&
        distance(p.x, p.z) < 17 &&
        !g.driver.walkIn())
    )
      return point('Hoopworm Lookout', 'Follow the teal flags', x + 5.25, z - 10.34)
    return false
  }

  private stairs(
    point: (title: string, what: string, a: number, b: number, badge: string) => boolean,
    x: number,
    z: number,
    h: number,
  ) {
    let n = Math.min(8, Math.max(1, Math.ceil((h - 0.12) / 2.52)))
    const target = (i: number) => TURNS[i % 4].map(v => v * 5.25)
    let [a, b] = target(n)
    if (n < 8 && (distance(a - x, b - z) < 1.8 || (h >= n * 2.52 - 0.06 && a * x + b * z > 5.25 * 4.9)))
      [a, b] = target(++n)
    return point('Hoopworm Lookout', 'Climb the teal stairs', this.tower.base.x + a, this.tower.base.z + b, n + ' / 8')
  }
}
