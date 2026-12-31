import { at, captain, clamp, distance, LENGTH, pos, qb, SIDE, team, type Field, type Point } from './field.ts'
import type { Kick } from './match.ts'

/** The landing-zone kickoff, also used for the kick after a safety. Only the
 * tee moves between the two: the lines and the zone stay where they are.
 * All of these are yards from the kicking team's own goal line. */
export const COVER_LINE = 60
export const SETUP_LINE = 65
export const SETUP_BACK = 70
export const ZONE = 80
/** Nobody but the kicker is behind midfield, and he waits short of it. */
export const MIDFIELD = 50
export const SAFETY_TEE = 20
/** Drives start here, from the receiving team's own goal line. */
export const ROLLED_TOUCHBACK = 20
export const FLOWN_TOUCHBACK = 35

/** Where each of the eleven stands. Both lines are spread as the rule asks:
 * outside the numbers, between the numbers and the hash marks, and in the middle. */
const cover = [0, -22.5, -17.2, -10.7, -6.1, -1.9, 1.9, 6.1, 10.7, 17.2, 22.5]
const front = [0, -8.6, 8.6, -18.4, 18.4]
const second = [-13.4, 13.4, -2.8, 2.8]
export function landingStart(s: Field, n: number, off: boolean): Point {
  if (off) return n === 0 ? at(-2.5, s.spot - 5.7) : at(cover[n], COVER_LINE - 0.45)
  if (n < 5) return at(front[n], SETUP_LINE + 0.45)
  if (n < 9) return at(second[n - 5], SETUP_BACK - 1.1)
  return at(n === 9 ? -8.2 : 8.2, 95.5)
}
/** The point where the ball first meets the turf, if nobody gets there before. */
export const pitch = (k: Kick) => ({ x: k.drift + k.wind * 0.042 * k.hang ** 2, y: k.from + k.range })
/** Both lines hold until the ball lands or a returner has it. */
export const released = (k: Kick) => k.stage === 'return' || k.elapsed >= k.hang
export const tooShort = (k: Kick) => pitch(k).y < ZONE
/** Hops that lose their pace. A flat kick skids on farther than a high one. */
export function rolling(k: Kick, time: number) {
  const t = Math.max(0, time - k.hang)
  const { x, y } = pitch(k)
  const hop = (from: number, span: number, h: number) => {
    const v = clamp((t - from) / span, 0, 1)
    return h * 4 * v * (1 - v)
  }
  const u = clamp(t / 1.35, 0, 1)
  const along = Math.min(0.2, 0.72 / k.hang ** 1.3) * u * (2 - u)
  // The nose of the ball takes the second hop off to one side.
  const kick = Math.sin(k.range * 7.3) * 1.4 * clamp((t - 0.72) * 1.6, 0, 1)
  return { x: x + k.drift * along + kick, y: y + k.range * along, h: 0.18 + hop(0, 0.72, 0.8) + hop(0.72, 0.46, 0.27) }
}
/** Out of bounds or short of the zone, the ball comes out 25 yards from the
 * tee, or 30 after a safety. A ball that died even closer is taken there. */
export const penaltySpot = (s: Field, y: number) =>
  clamp(Math.max(LENGTH - s.spot - (s.spot === SAFETY_TEE ? 30 : 25), Math.floor(LENGTH - y)), 1, LENGTH - 1)
/** A ball that touched the landing zone first costs the receiving side 15 yards. */
export const landingTouchback = (k: Kick) => (pitch(k).y < LENGTH ? ROLLED_TOUCHBACK : FLOWN_TOUCHBACK)

/** What a good kicker tries now: make them return it. Most kicks come down
 * inside the five, some are driven low between the returners or aimed at a
 * corner, and a few are sent deep on purpose. Now and then one is mishit. */
const plans = [
  { share: 0.21, land: 90.5, aim: 0.36, hang: 0.72 },
  { share: 0.22, land: 97, aim: 0.8, hang: 1 },
  { share: 0.46, land: 98, aim: 0.36, hang: 1 },
  { share: 0.08, land: 105, aim: 0.3, hang: 1 },
  { share: 0.016, land: 74, aim: 0.3, hang: 0.9 },
  { share: 0.014, land: 93, aim: 1, hang: 1 },
]
export function landingPlan(skill: number, random: () => number) {
  let roll = random()
  const plan = plans.find(p => (roll -= p.share) < 0) ?? plans[2]
  const side = random() < 0.5 ? -1 : 1
  const miss = (random() + random() - 1) * (0.84 - 0.14 * skill)
  return {
    land: plan.land + (random() + random() - 1) * (10 - 1.1 * skill),
    miss: plan.aim === 1 ? side * (0.6 + 0.4 * random()) : miss,
    // Straight up the middle is where both returners want it.
    aim: side * plan.aim * (plan.aim < 0.5 ? random() : 1),
    hang: plan.hang,
  }
}
/** How long a returner reads the ball off the boot. A driven kick is hard to judge, and often beats him to the turf. */
export const readTime = (k: Kick) => (k.hang < 2.8 ? 1.2 : 0.42)
/** A bot lets go what will come down in the end zone or give his side the penalty. */
export function leave(s: Field, k: Kick) {
  const to = pitch(k)
  if (Math.abs(to.x) >= SIDE || tooShort(k)) return true
  return captain(s, 1 - s.offense) < 0 && to.y >= LENGTH + 0.7
}
/** Down in his own end zone with a ball that rolled there: only run it out
 * with some grass in front of the coverage. */
export function kneelDown(s: Field, ball: Point) {
  if (captain(s, 1 - s.offense) >= 0) return s.kick!.fair
  if (ball.y > LENGTH + 4) return true
  let near = Infinity
  for (let i = qb(s) + 1; i < qb(s) + 11; i++) near = Math.min(near, distance(s.players[i], ball))
  return near < 15
}
/** The other returner clears out in front and looks for somebody to block. */
export function escort(s: Field, i: number, to: Point) {
  const inside = Math.sign(s.players[i].x - to.x) || 1
  return at(clamp(to.x + inside * 5.4, 2 - SIDE, SIDE - 2), clamp(to.y - 8, SETUP_BACK + 3, 96))
}
/** The coverage runs at the ball in lanes. Each blocker meets whoever is across from him. */
export function release(s: Field, i: number, ball: Point) {
  const p = s.players[i],
    n = pos(i)
  if (team(i) === s.offense) return at(ball.x + (p.x - ball.x) * 0.55, n === 0 ? MIDFIELD + 8 : ball.y - 2)
  let best = -1,
    near = 1e4
  for (let j = qb(s) + 1; j < qb(s) + 11; j++) {
    const gap = distance(p, s.players[j])
    if (gap < near) {
      best = j
      near = gap
    }
  }
  const foe = s.players[best]
  return at(foe.x + (ball.x - foe.x) * 0.12, foe.y + 1.6)
}
export const isReturner = (s: Field, i: number) => team(i) !== s.offense && pos(i) >= 9
