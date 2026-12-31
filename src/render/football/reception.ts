import { Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { ball, clamp, distance, LIMIT, returner, type Field, type Flight } from '../../core/football/field.ts'
import { caughtKick, fieldKick } from '../../core/football/kicking.ts'
import { LIE } from '../../core/football/low.ts'
import { rest } from '../../core/football/moments.ts'
import { AROUND, bring, layPalm, leather, lies, palmOf, THICK, type Ball } from './hands.ts'
import type { Bones } from './rig.ts'
import { HEIGHT, YARD } from './scale.ts'

type Play = 'touch' | 'hands' | 'overhead' | 'dive' | 'one'
interface Contact {
  at: number
  player: number
  kind: Play
  height: number
  facing: number
  /** How long after a catch in a dive the diver lands. */
  falls?: number
}
export interface Reach extends Contact {
  age: number
  /** Seconds since a diver came down with the ball, and below 0 until then. */
  landed?: number
}
/** Whoever dives for a ball keeps both hands on it until they land, and lets go with one in this many seconds. */
const LETS = 0.3
function mark(f: Flight, at: number, player: number, kind: Play, height: number): Contact {
  return { at, player, kind, height, facing: Math.atan2(f.to.x - f.from.x, f.from.y - f.to.y) }
}
function style(s: Field, i: number): Play {
  const move = s.players[i].move
  if (move === 'layout') return 'dive'
  if (move === 'jump' || move === 'high') return 'overhead'
  return move === 'snag' ? 'one' : 'hands'
}
function kickGrip(s: Field, at: number): Contact {
  return { at, player: returner(s), kind: 'hands', height: 1.48, facing: Math.PI }
}
/** Follow the actual order of contacts. A safety can tip a pass that a
 * different player secures, even when the highlight is the ensuing run. */
export function contacts(frames: { t: number; field: Field }[], count: number) {
  const out: Contact[] = []
  for (let j = 1; j < count; j++) {
    const a = frames[j - 1],
      b = frames[j],
      s = b.field,
      f = a.field.flight
    if (a.field.kick?.stage === 'air' && (s.kick?.stage === 'return' || caughtKick(s))) out.push(kickGrip(s, b.t))
    if (!f) continue
    const tipped = s.flight?.tip
    if (tipped && !f.tip) out.push(mark(f, b.t, tipped.by, 'touch', tipped.height))
    else if (!s.flight && s.catch) {
      const point = ball({ ...f, age: f.age + b.t - a.t })
      const { who } = s.catch,
        kind = style(s, who)
      out.push({ ...mark(f, b.t, who, kind, point.h), falls: kind === 'dive' ? s.players[who].action : undefined })
    } else if (s.phase === 'dead' && s.moment?.kind === 'Pass breakup' && !tipped)
      out.push(mark(f, b.t, s.moment.star, 'touch', ball(f).h))
  }
  return out
}
export function reaching(list: Contact[], time: number) {
  for (const v of list) {
    const age = time - v.at
    if (v.falls !== undefined && age >= 0 && age < v.falls + LETS) return { ...v, age, landed: age - v.falls }
    if (age >= -0.24 && age < (v.kind === 'touch' ? 0.098 : 0.255)) return { ...v, age }
  }
  return undefined
}
/** Live targets are provisional until the host rules on possession. `caught` is how many seconds before the whistle the catch was, so
 * that the hands go on with what they were doing when the play goes dead. */
export function liveReach(s: Field, caught = 0): Reach | undefined {
  if (s.phase !== 'live' && s.phase !== 'dead') return
  const f = s.flight,
    stop = s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0
  if (s.kick && (s.unit === 'punt' || s.unit === 'kickoff')) {
    const k = s.kick,
      p = s.players[returner(s)]
    if (k.stage === 'air') {
      const { time, point, deep, out } = fieldKick(s)
      const age = k.elapsed - time
      if (!deep && !out && age >= -0.24 && age < 0.041 && distance(p, point) < 1.46) return { ...kickGrip(s, 0), age }
    } else if (k.stage === 'return' && p.move === 'reach' && p.action > stop)
      return { ...kickGrip(s, 0), age: 0.23 - p.action + stop }
    else if (caughtKick(s)) {
      if (stop < 0.24) return { ...kickGrip(s, 0), age: stop }
    }
  }
  if (f) {
    const since = f.age + stop
    if (f.tip && since < 0.093) return { ...mark(f, 0, f.tip.by, 'touch', f.tip.height), age: since }
    // Hands that were up for a pass that nobody caught come down again. Nobody puts them up for one thrown away.
    if (stop >= 0.255 || f.away) return
    const i = f.target,
      p = s.players[i]
    const left = f.duration - f.age
    if (left > 0.28 || distance(p, f.to) > 4.25 || p.move === 'down') return
    if (f.high && p.move !== 'jump') return
    const b = ball(f)
    const eta = clamp(left - 0.047, 0, 0.24)
    const kind = style(s, i),
      height = kind === 'overhead' ? meets(f) : Math.min(b.h, f.high ? 2.71 : 1.76)
    return { ...mark(f, 0, i, kind, height), age: stop - eta }
  }
  const i = s.carrier,
    p = s.players[i]
  // Also with a pass that turns out incomplete because they come down out of bounds.
  if (p.move === 'layout' ? s.catch : p.move === 'grounded' && (s.catch || s.result === 'Incomplete')) {
    const landed = stop + (p.move === 'layout' ? 0 : LIE) - p.action
    if (landed < LETS) return { at: 0, player: i, age: 0, kind: 'dive', height: 1.57, facing: 0, landed }
  }
  if (!s.catch || (s.hold && s.hold.age > 0.22)) return
  const age = s.phase === 'dead' ? caught + stop : LIMIT - s.left - s.catch.time
  if (age < 0 || age >= 0.255 || !['toes', 'high', 'pin', 'reach', 'snag'].includes(p.move)) return
  return { at: 0, player: i, age, kind: style(s, i), height: p.move === 'high' ? 2.8 : 1.57, facing: 0 }
}
/** Somebody else who dives for a pass has both hands out in front as well. */
export function diving(s: Field, i: number): Reach | undefined {
  const f = s.flight,
    p = s.players[i]
  if (s.phase !== 'live' || !f || f.away || p.move !== 'layout' || distance(p, f.to) > 4.25) return
  const eta = clamp(f.duration - f.age - 0.047, 0, 0.24)
  return { ...mark(f, 0, i, 'dive', 1.57), age: -eta }
}
/** How high a pass is when it gets to whoever goes for it now. */
export const meets = (f: Flight) => ball({ ...f, age: Math.min(f.duration, f.age + 0.08) }).h
const smooth = (n: number) => {
  const k = clamp(n, 0, 1)
  return k * k * (3 - 2 * k)
}
/** How far the hands are out for it, from 0 to 1. */
export function opening(c: Reach) {
  if (c.landed !== undefined) return 1 - smooth(c.landed / LETS)
  const touch = c.kind === 'touch'
  return smooth(1 + c.age / 0.24) * (1 - smooth((c.age - (touch ? 0 : 0.048)) / (touch ? 0.097 : 0.207)))
}
const path = Array.from({ length: 13 }, () => new Vector3()),
  wrist = new Vector3(),
  q = new Quaternion(),
  target = new Vector3(),
  facing = new Vector3(),
  head = new Vector3(),
  // Between two palms it stands on end: its long side is square to both.
  UPRIGHT = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0.555, -0.832), new Vector3(0, -0.832, -0.555)),
  ),
  // The same for somebody who flies along on their chest.
  AHEAD = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0.832, 0.555), new Vector3(0, -0.555, 0.832)),
  ),
  // And for the landing: along the turf, askew as it will lie under the arm on the left or on the right.
  LEVEL = [-1, 1].map(side =>
    new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(
        new Vector3(-0.617, -0.787 * side, 0),
        new Vector3(0, 0, -1),
        new Vector3(0.787 * side, -0.617, 0),
      ),
    ),
  ),
  level = new Quaternion()
/** The side of the ball that a hand takes. One hand cups it from underneath and behind, leaving the front half visible even when the
 * arm is nearly fully extended. Two hands close on it from either side, and in a dive from underneath, where the chest faces.
 * `flat` is how far it has gone to lying on the turf, where nobody gets a hand under it. */
function cup(kind: Play, hand: number, flat = 0) {
  if (kind === 'dive') facing.set(hand * 0.86, -0.42, -0.28 + 0.4 * flat)
  else if (kind === 'one' || kind === 'touch') facing.set(hand * 0.3, -0.72, 0.62)
  else facing.set(hand * 0.86, -0.28, 0.42)
  return facing.normalize()
}
/** Both hands take the snap. Keep a glove on the upper point as the
 * ball is set, then pull the other glove out of the kicker's arc. */
const up = new Vector3(0, 1, 0)
export function setBall(s: Field, i: number, b: Bones, body: Object3D, face: number) {
  const k = s.kick
  if (!k || s.players[i].move !== 'holder' || k.elapsed < -0.87 || k.elapsed > 0.12) return
  const p = s.players[i]
  const received = smooth((k.elapsed + 0.87) / 0.17)
  const settled = smooth((k.elapsed + 0.68) / 0.45)
  const h = 0.22 + 1.13 * clamp((-k.elapsed - 0.24) / 0.46, 0, 1)
  for (const hand of [-1, 1]) {
    const top = hand === -1
    const open = received * (1 - smooth((k.elapsed + (top ? 0.026 : 0.29)) / (top ? 0.136 : 0.19)))
    if (!open) continue
    facing.set(0, top ? 0.29 * settled : 0, -hand * (top ? 0.19 - 0.168 * settled : 0.19))
    target
      .set(-p.x * YARD + 0.082, h, (p.y - k.from) * YARD)
      .add(facing)
      .divideScalar(HEIGHT)
      .applyAxisAngle(up, -face)
      .sub(body.position)
      .applyQuaternion(q.copy(body.quaternion).invert())
    facing.applyAxisAngle(up, -face).applyQuaternion(q)
    layPalm(top ? b.armL : b.armR, top ? b.handL : b.handR, hand, target, facing, open)
  }
}
/** How far the middle of a held ball stays from the middle of the head, so that it is clear of the face mask. */
const CLEAR = 0.464
/** A diver turns the ball flat between the hands for the landing, from this many seconds before it, and is done this long after. */
const FLAT = 0.16,
  DOWN = 0.03
/** Put each open palm on the leather. Work in torso
 * space so that a diving player reaches overhead and a standing receiver
 * has room in front of the face mask. Keep the elbows at toy-arm length. */
export class Grip {
  readonly center = new Vector3()
  weight = 0
  /** The middle of the head. */
  private readonly head = new Vector3()
  /** Whether the helmet is in the way of a ball that comes straight from there to here. */
  blocks(from: Vector3, to: Vector3) {
    wrist.copy(to).sub(from)
    const k = clamp(target.copy(this.head).sub(from).dot(wrist) / Math.max(1e-6, wrist.lengthSq()), 0, 1)
    return target.addScaledVector(wrist, -k).length() < CLEAR - 0.01
  }
  /** `k` of the shortest way from there to here past the helmet, at an even pace, into `at`. */
  around(from: Vector3, to: Vector3, k: number, at: Vector3) {
    let long = 0
    for (const [n, p] of path.entries()) {
      this.clear(p.lerpVectors(from, to, n / (path.length - 1)), 0)
      if (n) long += p.distanceTo(path[n - 1])
    }
    let left = long * k
    for (let n = 1; n < path.length; n++) {
      const step = path[n].distanceTo(path[n - 1])
      if (left <= step || n === path.length - 1)
        return at.lerpVectors(path[n - 1], path[n], Math.min(1, left / (step || 1)))
      left -= step
    }
    return at
  }
  /** Keeps a ball that is this much thicker than one in the hands out of the helmet. All of it in the player's own space. */
  clear(ball: Vector3, more: number) {
    wrist.copy(ball).sub(this.head)
    const most = CLEAR + more
    if (wrist.lengthSq() < most * most) ball.copy(wrist.setLength(most)).add(this.head)
  }
  /** `ball` is the one that this player has already, which comes from here into the arm that carries it. */
  fit(c: Reach, b: Bones, body: Object3D, side: number, ball?: Ball) {
    const diving = c.kind === 'dive',
      single = c.kind === 'one' || c.kind === 'touch'
    const open = opening(c)
    const rise =
      c.kind === 'one'
        ? 0.29
        : // Somebody who has jumped higher than the ball comes takes it in front of the chest.
          clamp(c.height / HEIGHT - body.position.y - b.armR.position.y, -0.19, c.kind === 'overhead' ? 0.377 : 0.33)
    const x = single ? side * 0.402 : 0
    const y = diving ? 0.46 : rise
    const z = diving ? -0.12 : -Math.sqrt(Math.max(0.233, (single ? 0.379 : 0.287) - y * y))
    this.center.set(x, b.armR.position.y + y, z)
    const used = single ? [side] : [-1, 1]
    const flat = smooth(((c.landed ?? -1) + FLAT) / (FLAT + DOWN))
    level.copy(AHEAD).slerp(LEVEL[side < 0 ? 0 : 1], flat)
    // Raise the shoulder inside the pad for an overhead catch so a
    // short receiver can get both hands above the visor.
    if (c.kind === 'overhead')
      for (const hand of used) {
        const arm = hand < 0 ? b.armL : b.armR
        arm.position.y += 0.064 * open
        arm.position.z -= 0.036 * open
      }
    head
      .set(0, 0.23 * b.head.scale.y, 0)
      .applyQuaternion(b.head.quaternion)
      .add(b.head.position)
    for (let n = 0; n < 4; n++) {
      // Bring the ball to where every hand on it can be, and then preserve space around the visor as the head follows the
      // incoming spiral, including at the very top of a jump.
      for (const hand of used) {
        const arm = hand < 0 ? b.armL : b.armR
        cup(c.kind, hand, flat).multiplyScalar(THICK).add(this.center).sub(arm.position)
        const far = facing.length(),
          rested = ((arm.userData.long as number | undefined) ?? arm.scale.y) / arm.scale.y,
          long = palmOf(arm, hand < 0 ? b.handL : b.handR, hand, target).distanceTo(arm.position) * rested
        this.center.addScaledVector(facing, clamp(far, long * 0.87, long * 1.12) / far - 1)
      }
      wrist.copy(this.center).sub(head)
      if (wrist.lengthSq() < CLEAR ** 2) this.center.copy(wrist.setLength(CLEAR)).add(head)
      // A diver lands with the ball on the turf, not in it.
      if (diving) {
        wrist.copy(this.center).applyQuaternion(body.quaternion).add(body.position)
        const under = lies(q.copy(body.quaternion).multiply(level)) - wrist.y
        if (under > 0) this.center.add(wrist.set(0, under, 0).applyQuaternion(q.copy(body.quaternion).invert()))
      }
    }
    if (ball) {
      ball.center.sub(body.position).applyQuaternion(q.copy(body.quaternion).invert())
      ball.turn.premultiply(q)
      const goal = single ? { center: this.center } : { center: this.center, turn: diving ? level : UPRIGHT }
      bring(side < 0 ? b.armL : b.armR, side < 0 ? b.handL : b.handR, side, ball, goal, cup(c.kind, side, flat), open)
    }
    for (const hand of used) {
      if (ball && hand === side) continue
      cup(c.kind, hand, flat)
      if (ball)
        leather(ball.turn, facing, target)
          .add(ball.center)
          .addScaledVector(facing, AROUND * Math.sqrt(1 - open))
      else target.copy(facing).multiplyScalar(THICK).add(this.center)
      layPalm(hand < 0 ? b.armL : b.armR, hand < 0 ? b.handL : b.handR, hand, target, facing, open)
    }
    this.center.applyQuaternion(body.quaternion).add(body.position)
    this.head.copy(head).applyQuaternion(body.quaternion).add(body.position)
    if (ball) {
      ball.center.applyQuaternion(body.quaternion).add(body.position)
      ball.turn.premultiply(body.quaternion)
    }
    this.weight = open
  }
}
