// The rush at a place kick or a punt: who gets through, and whether he reaches the ball.
import { at, clamp, distance, END, holdDepth, LENGTH, pos, team, type Field, type Point, type Runner } from './field.ts'
import { atPosts, type Kick } from './match.ts'
import { trajectory } from './kicking.ts'

/** The gap between the snapper and the guard, which the interior rusher attacks. */
const GAP = 0.98
/** How far in front of the holder he goes up for a place kick. */
const REACH = 4.9
/** One roll for each kick, 0 to 1. The protection usually holds. A driven ball leaves lower,
 * and so does one struck badly, so the rush needs less of a push to get a hand on it. */
function chance(s: Field) {
  const k = s.kick!
  if (s.unit === 'punt') return s.lane === 2 ? 0.05 : 0
  const low = clamp((k.power - 0.75) * 4, 0, 1) + Math.abs(k.miss) * 0.7
  return s.unit === 'point' ? 0.032 : 0.05 + 0.03 * low
}
export const beaten = (s: Field, roll: number) => roll < chance(s)
/** The same roll says which way a blocked ball comes off his hands: 0 forward, up to 1 back. */
export const luck = (s: Field, roll: number) => clamp(roll / chance(s), 0, 1)
/** The man who can get to this kick: the edge on a punt, the interior rusher on a place kick. */
export const rusher = (s: Field) => (1 - s.offense) * 11 + (s.unit === 'punt' ? 5 : 2)
/** The rusher's path. He goes for the ball in front of the kicker and never at the kicker himself,
 * then clears across the front of him. Null while the protection has him. */
export function rushPath(s: Field, roll: number): Point | null {
  const k = s.kick!
  if (!beaten(s, roll)) return null
  if (atPosts(s.unit)) {
    // On a try the holder is a yard farther back, and the rusher is through a yard sooner.
    const y = s.spot - holdDepth(s) + REACH
    return k.elapsed < -0.72 - (s.spot - 2.1 - y) / 6.4 ? null : at(k.side + GAP, y)
  }
  if (k.elapsed < -0.72) return at(k.side - 6.7, k.from + 7)
  if (k.elapsed < 0.06) return at(k.side - 0.35, k.from + 1.75)
  return at(k.side + 7, k.from + 3.4)
}
/** Wide of the punter's leg, however he was pushed on the way. */
export function clearPunter(p: Runner, punter: Point, room: number) {
  const d = distance(p, punter)
  if (d >= room) return
  const x = d > 0.01 ? (p.x - punter.x) / d : 0,
    y = d > 0.01 ? (p.y - punter.y) / d : 1
  p.x = punter.x + x * room
  p.y = punter.y + y * room
}
/** How far a place kick at the middle of the posts has come across the field at this yard line. From a hash mark it is a foot
 * at the line, and the rusher in the gap leans that way for the ball. */
const lean = (s: Field, k: Kick, y: number) =>
  atPosts(s.unit) ? (-k.side * (y - k.from)) / (LENGTH + END - k.from) : 0
/** A hand on the ball. He has to be up in time, and be in through the gap for more than a short reach. */
export function handOnBall(s: Field, k: Kick, roll: number) {
  if (k.jump < 0 || k.leap <= 0 || k.leap > 0.54 || k.elapsed <= 0) return false
  if (pos(k.jump) !== pos(rusher(s)) || team(k.jump) === s.offense || !beaten(s, roll)) return false
  const p = s.players[k.jump],
    b = trajectory(k)
  const rise = Math.sin((Math.PI * k.leap) / 0.54)
  return Math.abs(p.y - b.y) < 1.45 && Math.abs(p.x + lean(s, k, b.y) - b.x) < 1.17 && b.h <= 2.58 + rise * 1.15
}
