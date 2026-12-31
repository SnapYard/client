import { build } from './builds.ts'
import { lowBall } from './low.ts'
import { LENGTH, SIDE, pos, type Field, type Flight, type Finish, type Point } from './field.ts'

/** From the middle of a runner to the outside of his boot, in yards. Whoever has a boot on the sideline is out. */
const FOOT = 0.2
export const outOfBounds = (p: Point) => Math.abs(p.x) >= SIDE - FOOT

// Half-axes of the held football in yards. Project the oval onto the field's
// long axis, so a ball tucked across the body leads with its side on a straight run.
const half = (along: number) => Math.sqrt(0.2 ** 2 + (0.33 ** 2 - 0.2 ** 2) * along ** 2)
function plane(s: Field, center: number, along: number): Finish | null {
  const radius = half(along)
  if (s.picked) return center - radius <= 0 ? 'Pick six' : null
  return center + radius >= LENGTH ? 'Touchdown' : null
}

/** Only after winning possession and planting in bounds. At the instant of
 * a catch the ball is still out in the hands. A diver has yet to land: his goal is that of a runner on the ground. */
export function catchGoal(s: Field, f: Flight, yard: number) {
  const dx = f.to.x - f.from.x,
    dy = f.to.y - f.from.y
  return plane(s, yard, dy / (Math.hypot(dx, dy) || 1))
}

/** A runner who stepped on the sideline during the last `dt` seconds scores if the ball was over the plane when he did. */
export function carryGoal(s: Field, dt = 0) {
  const p = s.players[s.carrier]
  let y = p.y
  if (outOfBounds(p)) {
    const over = Math.abs(p.x) - (SIDE - FOOT),
      speed = p.vx * Math.sign(p.x)
    if (over >= speed * dt) return null
    y -= (p.vy * over) / speed
  }
  if (s.picked ? y > 1.5 : y < LENGTH - 1.5) return null
  const { center, across } = held(s, y)
  return plane(s, center, across)
}
/** Both ends of the ball of a runner whose middle is at `y`: the one nearer the goal he runs for, and the one nearer his own. */
export function ballSpan(s: Field, y: number) {
  const { center, across } = held(s, y),
    radius = half(across) * (s.picked ? -1 : 1)
  return { front: center + radius, back: center - radius }
}
/** Whether any of the ball of a runner who is down with his middle at `y` is still in his own end zone. */
export function inOwnEndZone(s: Field, y: number) {
  const { back } = ballSpan(s, y)
  return s.picked ? back >= LENGTH : back <= 0
}
/** Where across the field the ball of a runner is. */
export const ballX = (s: Field) => s.players[s.carrier].x + held(s, 0).aside
function held(s: Field, y: number) {
  const p = s.players[s.carrier]
  const sign = s.picked ? -1 : 1
  const speed = Math.hypot(p.vx, p.vy)
  const square = s.hold || speed <= 0.35
  const across = square ? 0 : p.vx / speed
  const forward = square ? sign : p.vy / speed
  const low = lowBall(p)
  if (low)
    return {
      center: y + forward * low.ahead - across * s.tuck * low.side,
      across,
      aside: across * low.ahead + forward * s.tuck * low.side,
    }

  // The same arm scale as rig.ts. Match the tucked glove's average position
  // through a stride, independent of animation rate or the replay camera.
  const { height, depth, breadth } = build(s, s.carrier)
  const arm = (height + depth) / 2
  const stride = Math.min(1, speed / 5.4)
  const lean = pos(s.carrier) === 5 ? 0.06 + 0.07 * stride : 0.1 * stride
  const reach = s.hold ? 0.61 * arm : 0.57 * arm + lean
  const side = s.tuck * (0.4 * breadth - 0.12 * arm)
  return { center: y + forward * reach - across * side, across, aside: across * reach + forward * side }
}
/** The next play starts where the front of the ball was when the runner was down, not where his middle was. */
export function spotBall(s: Field, why: Finish | null) {
  if (s.mark !== null || s.fumble?.won === -2 || !why) return
  if (!['Tackle', 'Sack', 'Out of bounds', 'Time up', 'Interception', 'Slide', 'Down'].includes(why)) return
  const y = s.hold?.mark ?? s.players[s.carrier].y
  // Whoever takes a knee in his own end zone has not brought any of it out.
  if (!s.hold && (s.picked ? y >= LENGTH : y <= 0)) return
  s.mark = ballSpan(s, y).front
}
