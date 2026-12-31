import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { back, clamp, distance, qb, type Field, type Point } from '../../core/football/field.ts'
import { BODY } from '../body.ts'
import { bring, layPalm, leather, type Ball } from './hands.ts'
import type { Bones } from './rig.ts'
import { grid, HEIGHT, YARD } from './scale.ts'

// A handoff. The quarterback holds the ball out to halfway between the two, the back lays a palm on the other side of it, and each
// hand is on the leather when it changes from one to the other. From there the back brings it in.

const smooth = (n: number) => n * n * (3 - 2 * n)
/** Hands go out when the two are this many yards apart. */
const CLOSE = 1.95
/** Seconds for the hands to come together, and to come back in. */
const OUT = 0.14,
  IN = 0.22
/** How high they meet, in the scene. */
const HIGH = (BODY.shoulder[1] - 0.14) * HEIGHT

const UP = new Vector3(0, 1, 0),
  basis = new Matrix4(),
  y = new Vector3(),
  z = new Vector3(),
  way = new Vector3(),
  point = new Vector3(),
  spin = new Quaternion()

/** The way the one of the two faces who looks at the other. */
export function facing(s: Field, i: number) {
  const p = s.players[i],
    d = s.players[i === qb(s) ? back(s) : qb(s)]
  return Math.atan2(p.x - d.x, d.y - p.y)
}
/** Where the ball is at the exchange, and the way that this player's palm faces it, in their own space. */
interface Meeting {
  center: Vector3
  turn: Quaternion
  way: Vector3
}
const meeting = (): Meeting => ({ center: new Vector3(), turn: new Quaternion(), way: new Vector3() })

export class Handoff {
  private readonly own = [meeting(), meeting()]
  private pair = [-1, -1]
  /** The ball in the quarterback's hand, in the scene. */
  private readonly held = { center: new Vector3(), turn: new Quaternion() }
  private out = 0
  update(s: Field, dt: number, reset: boolean) {
    const pair = [qb(s), back(s)],
      ready = s.exchange && s.phase === 'live' && distance(s.players[pair[0]], s.players[pair[1]]) < CLOSE
    if (s.exchange) this.pair = pair
    this.out = reset ? +ready : clamp(this.out + (ready ? dt / OUT : -dt / IN), 0, 1)
  }
  /** Reaches out with the ball if this player has it, which is `ball` in their own space, or for it. The quarterback goes first. */
  fit(
    s: Field,
    i: number,
    centers: Point[],
    h: number,
    root: Object3D,
    b: Bones,
    body: Object3D,
    ball: Ball | undefined,
  ) {
    const n = this.pair.indexOf(i)
    if (n < 0 || !this.out) return
    const own = this.own[n],
      side = s.tuck,
      k = smooth(this.out),
      [arm, hand] = side < 0 ? [b.armL, b.handL] : [b.armR, b.handR]
    if (s.exchange) {
      const a = centers[i],
        d = centers[this.pair[1 - n]]
      // The long side of the ball is square to the line between them, with a palm at either side.
      own.way.set((a.x - d.x) * YARD, 0, grid(a.y) - grid(d.y)).normalize()
      z.crossVectors(own.way, UP).multiplyScalar(n ? -1 : 1)
      y.copy(UP)
      own.turn.setFromRotationMatrix(basis.makeBasis(point.crossVectors(y, z), y, z))
      own.way.y = -0.35
      own.way.normalize()
      own.center.set(((a.x + d.x) / 2) * YARD, h + HIGH, (grid(a.y) + grid(d.y)) / 2)
      if (!ball) {
        own.center.copy(this.held.center)
        own.turn.copy(this.held.turn)
      }
      spin.copy(root.quaternion).invert()
      own.center.sub(root.position).divideScalar(HEIGHT).applyQuaternion(spin)
      own.way.applyQuaternion(spin)
      own.turn.premultiply(spin)
    }
    // From here on in the space that the arms are in.
    spin.copy(body.quaternion).invert()
    way.copy(own.way).applyQuaternion(spin)
    if (ball) {
      ball.center.sub(body.position).applyQuaternion(spin)
      ball.turn.premultiply(spin)
      const goal = {
        center: own.center.clone().sub(body.position).applyQuaternion(spin),
        turn: spin.clone().multiply(own.turn),
      }
      bring(arm, hand, side, ball, goal, way, k)
      ball.center.applyQuaternion(body.quaternion).add(body.position)
      ball.turn.premultiply(body.quaternion)
      this.held.center.copy(ball.center).applyQuaternion(root.quaternion).multiplyScalar(HEIGHT).add(root.position)
      this.held.turn.copy(root.quaternion).multiply(ball.turn)
      return
    }
    leather(own.turn, own.way, point).add(own.center).sub(body.position).applyQuaternion(spin)
    layPalm(arm, hand, side, point, way, k)
  }
}
