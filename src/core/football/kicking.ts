import { at, captain, clamp, END, goalLength, holdDepth, LENGTH, SIDE, side, type Field } from './field.ts'
import { landingPlan, landingStart, landingTouchback, leave, pitch, rolling, SAFETY_TEE, tooShort } from './landing.ts'
import { across } from './hash.ts'
import { freeKick, atPosts, kickState, type Kick, type Package } from './match.ts'

export const ONSIDE_YARDS = 10
export const onsideLine = (s: Field) => (s.kick?.from ?? s.spot) + ONSIDE_YARDS
export const onsideTouch = (k: Kick) => clamp(1 - Math.abs(k.power - 0.66) * 5.8 - Math.abs(k.miss) * 1.31, 0, 1)
export const meters = (s: Field) => s.kick?.stage === 'power' || s.kick?.stage === 'accuracy'
export const receiving = (s: Field) => freeKick(s.unit) || s.unit === 'punt'
export const stride = (p: Package) => (freeKick(p) ? 0.73 : p === 'punt' ? 1.37 : 1.08)
export const kickerAt = (s: Field) =>
  freeKick(s.unit) ? s.spot : Math.max(-7, s.spot - (s.unit === 'punt' ? 12 : holdDepth(s)))
export function tee(s: Field) {
  const k = (s.kick = kickState())
  if (s.unit === 'onside') k.onside = true
  k.from = kickerAt(s)
  k.side = s.hash
  k.wind = s.wind
  s.left = captain(s, s.offense) >= 0 ? 8 : 1.74
}
/** The two meters use host time. Clients send the displayed time, never a
 * desired result. Account for at most a quarter second of round-trip delay. */
function wave(t: number) {
  const x = ((t % 2) + 2) % 2
  return 1 - Math.abs(1 - x)
}
export const powerAt = (elapsed: number) => wave(0.13 + elapsed / 1.05)
export const directionAt = (elapsed: number) => 2 * wave(elapsed / 0.98) - 1
export const powerTarget = (s: Field) =>
  s.unit === 'onside'
    ? 0.66
    : s.unit === 'punt'
      ? clamp((93 - kickerAt(s) - 27) / 35, 0.15, 1)
      : atPosts(s.unit)
        ? clamp((Math.hypot(goalLength(s), s.hash) - 18.5) / 40.8, 0.65, 1)
        : powerFor(s, s.spot === SAFETY_TEE ? 92 : 95)
/** A tee on the 20 is a long way from the landing zone, and the kicker swings harder. */
const teeCarry = (from: number) => (from === SAFETY_TEE ? 43 : 37)
/** The power that brings a straight kickoff down on this yard. */
export const powerFor = (s: Field, y: number) => clamp((y - s.spot - teeCarry(s.spot)) / 36, 0, 1)
export function aim(s: Field, i: number, d: number) {
  const k = s.kick
  if (!k || s.phase !== 'set' || captain(s, s.offense) !== i || !meters(s)) return false
  k.aim = clamp(Math.round((k.aim + d * 0.1) * 10) / 10, -1, 1)
  return true
}
export function meter(s: Field, i: number, phase: string, at: number) {
  const k = s.kick
  if (s.phase !== 'set' || !k || captain(s, s.offense) !== i || !meters(s) || k.stage !== phase || !Number.isFinite(at))
    return false
  const t = clamp(at, k.elapsed - 0.25, k.elapsed)
  if (k.stage === 'power') {
    k.power = powerAt(t)
    k.elapsed = 0
    k.stage = 'accuracy'
    s.left = Math.max(s.left, 3.6)
  } else {
    k.miss = directionAt(t)
    k.stage = 'approach'
    s.left = 0
  }
  return true
}
export function tune(s: Field, k: Kick, power: number, miss: number) {
  const punt = s.unit === 'punt',
    post = atPosts(s.unit)
  k.power = clamp(power, 0, 1)
  k.miss = clamp(miss, -1, 1)
  k.onside = s.unit === 'onside'
  if (k.onside) {
    k.range = (6.8 + 7.8 * k.power) * (1 - 0.16 * k.miss ** 2)
    k.hang = 1.56 - 0.24 * k.power
    k.drift = 12.34 * k.aim + 6.6 * k.miss
    return
  }
  const carry = post ? 28 + 40.8 * k.power : punt ? 27 + 35 * k.power : teeCarry(k.from) + 36 * k.power
  // A poorly struck kick leaks power as well as direction.
  k.range = carry * (1 - 0.12 * k.miss ** 2)
  k.hang = (post ? 1.94 : punt ? 2.96 : 2.69) + k.power * (post ? 0.95 : punt ? 1.45 : 1.24)
  // A controlled chip travels on a higher arc over the line. Driving the
  // ball for extra range brings the leaping interior rush into play.
  if (post) k.hang += clamp((0.96 - k.power) * 1.55, 0, 0.52)
  k.drift = k.range * ((post ? 0.091 : 0.33) * k.aim + (post ? 0.157 : 0.19) * k.miss)
  // The hold of a try is a yard deeper. A swing that is off by as much still misses the middle of the posts by as much.
  if (s.unit === 'point') k.drift *= (goalLength(s) - 1) / goalLength(s)
  if (post) faceGoal(k)
}
/** A place kicker lines up on the middle of the goal. From a hash mark that is an angle across the field, and whatever he
 * aims or misses by is to the side of that line. */
function faceGoal(k: Kick) {
  const { range, drift } = k,
    deep = LENGTH + END - k.from,
    far = Math.hypot(deep, k.side)
  k.range = (range * deep + drift * k.side) / far
  k.drift = (drift * deep - range * k.side) / far
}
export function launch(s: Field, random: () => number) {
  const k = s.kick!
  if (captain(s, s.offense) < 0) {
    const skill = s.level === 'hard' ? 1 : s.level === 'medium' ? 0 : -1
    const punt = s.unit === 'punt',
      post = atPosts(s.unit)
    const deviation = random() + random() - 1
    const power = powerTarget(s) + (punt ? deviation * 0.22 : 0.032 * skill - 0.08 + deviation * 0.25)
    const e = (random() + random() - 1) * (0.78 - 0.18 * skill)
    k.aim = clamp((post ? 0 : random() * 0.94 - 0.47) - k.wind * (post ? 0.052 : 0.014), -1, 1)
    if (s.unit === 'onside') {
      k.aim = (random() > 0.5 ? 1 : -1) * (0.31 + random() * 0.58)
      tune(s, k, 0.67 + deviation * 0.15, e * 0.54)
    } else if (s.unit === 'kickoff') {
      const plan = landingPlan(skill, random)
      k.aim = clamp(plan.aim - k.wind * 0.022, -1, 1)
      tune(s, k, powerFor(s, plan.land), plan.miss)
      k.hang *= plan.hang
    } else tune(s, k, power, e)
  } else {
    const late = k.stage !== 'approach'
    tune(s, k, late ? 0.34 : k.power, late ? (k.elapsed % 2 > 1 ? 0.68 : -0.68) : k.miss)
  }
  if (
    captain(s, 1 - s.offense) < 0 &&
    (atPosts(s.unit) || s.lane === 2) &&
    random() < (s.level === 'hard' ? 0.95 : s.level === 'medium' ? 0.8 : 0.65)
  ) {
    k.jump = (1 - s.offense) * 11 + (s.unit === 'punt' ? 5 : 2)
    k.leap = 0.49 + random() * 0.37 + stride(s.unit)
  }
  if (s.unit === 'onside' && captain(s, 1 - s.offense) < 0) {
    s.lane = Math.floor(random() * 3) - 1
    const skill = s.level === 'hard' ? 0.2 : s.level === 'medium' ? 0.28 : 0.41
    k.jump = (1 - s.offense) * 11 + 2
    k.leap = stride(s.unit) + k.hang + 0.26 + (random() * 2 - 1) * skill
  }
  k.elapsed = -stride(s.unit)
  k.stage = 'approach'
  s.passed = true
}
/** Ballistic hang time in seconds. Horizontal distance in yards, height
 * in meters to match the modeled crossbar. Wind acts over the entire arc. */
export function trajectory(k: Kick, time = k.elapsed) {
  const u = clamp(time / k.hang, 0, 1)
  if (k.onside) {
    // A low spinning kick skips twice. A toe strike near the target power
    // catches the point of the ball on the last hop and sends it high.
    const spot = onsideTouch(k)
    const hop = (a: number, b: number, h: number) => {
      const v = clamp((u - a) / (b - a), 0, 1)
      return h * 4 * v * (1 - v)
    }
    const along = u * (1.19 - 0.19 * u)
    const x =
      k.side +
      k.drift * along +
      k.wind * 0.019 * (u * k.hang) ** 2 +
      Math.sign(k.aim || 1) * 0.54 * spot * clamp((u - 0.6) * 2.5, 0, 1)
    return {
      x,
      y: k.from + k.range * along,
      h: 0.18 + hop(0, 0.32, 0.31) + hop(0.32, 0.59, 0.19) + hop(0.59, 1, 0.43 + 1.44 * spot),
    }
  }
  return {
    x: k.side + k.drift * u + k.wind * 0.042 * (u * k.hang) ** 2,
    y: k.from + k.range * u,
    h: 0.22 * (1 - u) + 4.905 * k.hang * k.hang * u * (1 - u),
  }
}
/** A returner fields the descending ball in front of the pads. Decide where
 * to stand from that instant, before it reaches the grass or the end line. */
export const fieldHeight = 1.52
export function fieldKick(s: Field) {
  const k = s.kick!
  if (s.unit === 'kickoff' && k.elapsed >= k.hang)
    return { point: kickPath(s), time: Infinity, deep: false, out: false }
  const span = k.hang - 0.22 / (4.905 * k.hang)
  const time = (span + Math.sqrt(Math.max(0, span * span - (4 * (fieldHeight - 0.22)) / 4.905))) / 2
  const point = trajectory(k, time)
  if (s.unit === 'kickoff') {
    const out = Math.abs(pitch(k).x) >= SIDE
    return { point, time, deep: !out && (leave(s, k) || point.y >= 106.5), out }
  }
  // A fair signal commits to the catch, even when a punt would roll into the end zone.
  const deep = (k.fair ? point.y : k.from + k.range) >= LENGTH
  const out = Math.abs(point.x) >= SIDE
  return { point, time, deep, out }
}
/** The flight, and on a kickoff the hops after it. */
export function kickPath(s: Field, time = s.kick!.elapsed) {
  const k = s.kick!
  return s.unit === 'kickoff' && time > k.hang ? rolling(k, time) : trajectory(k, time)
}
/** Where a touchback would come out. */
export const touchbackSpot = (s: Field) => (s.kick && s.unit === 'kickoff' ? landingTouchback(s.kick) : 20)
/** Spot the receiving team's next drive in whole yards. Keep the last yard in play. */
export const catchSpot = (y: number) => clamp(Math.floor(LENGTH - y + 1e-7), 1, LENGTH - 1)
export function caughtKick(s: Field) {
  return s.result === 'Fair catch' || (s.result === 'Touchback' && s.kick?.stage === 'down' && s.kick.caught >= LENGTH)
}
/** The snapped ball travels back from center, then drops to the holder's hand or punter's foot. */
export function kickBall(s: Field) {
  const k = s.kick!
  if (k.stage === 'return') return null
  if (meters(s)) return { x: k.side, y: freeKick(s.unit) ? k.from : s.spot, h: 0.23 }
  if (k.stage === 'approach') {
    const u = clamp((k.elapsed + stride(s.unit)) / (s.unit === 'punt' ? 0.52 : 0.38), 0, 1)
    const punt = s.unit === 'punt'
    return {
      x: k.side,
      y: s.spot + u * (k.from - s.spot),
      h:
        0.22 +
        (freeKick(s.unit)
          ? 0
          : u * (1.42 - 0.29 * u) * clamp(punt ? -k.elapsed / 0.24 : (-k.elapsed - 0.24) / 0.46, 0, 1) +
            0.33 * Math.sin(Math.PI * u)),
    }
  }
  return kickPath(s)
}
export function kickOption(s: Field, i: number) {
  const k = s.kick
  if (!k || side(i) === s.offense || k.stage === 'return' || k.stage === 'down') return ''
  if (s.unit === 'onside') return captain(s, 1 - s.offense) === i && k.jump < 0 ? 'Secure' : ''
  if (s.unit === 'kickoff') {
    // A knee is only worth something in the end zone. Anywhere else the ball must be returned.
    // No fair catch of a kickoff: a deliberate departure from 10-2-1, by the owner's ruling. See docs/features/football.md.
    if (captain(s, 1 - s.offense) !== i || k.stage !== 'air') return ''
    const { deep, out, point } = fieldKick(s)
    if (deep || out || tooShort(k) || point.y < LENGTH) return ''
    return k.fair ? 'Knee called' : 'Take a knee'
  }
  // A signal only counts while the punt is in flight.
  if (receiving(s) && captain(s, 1 - s.offense) === i && s.lane !== 2) {
    if (k.stage !== 'air') return ''
    const { deep, out, point, time } = fieldKick(s)
    if (out || (deep && point.y >= LENGTH) || k.elapsed > time) return ''
    return k.fair ? 'Fair called' : 'Fair catch'
  }
  return freeKick(s.unit) || (s.unit === 'punt' && s.lane !== 2) || k.jump >= 0 || k.elapsed > 0.35 ? '' : 'Block kick'
}
export function kickInput(s: Field, i: number) {
  const k = s.kick!,
    option = kickOption(s, i)
  if (option === 'Secure') {
    k.jump = (1 - s.offense) * 11 + 2
    k.leap = 0.59
  } else if (option === 'Fair catch' || option === 'Take a knee') k.fair = true
  else if (option === 'Block kick' && k.jump < 0 && k.elapsed < 0.35) {
    k.jump = 11 * (1 - s.offense) + (s.unit === 'punt' ? 5 : 2)
    k.leap = 0.54
  }
}
/** The defensive line against a scrimmage kick. Nobody lines up over the snapper:
 * the rules keep every rusher's whole body outside his shoulders. */
const LINE = [-3.45, -1.75, 1.75, 3.4, 4.95]
const ONSIDE_LINE = [19.2, 15.8, 10.9, 7.6, 4.3]
/** Both sides of a kick line up on the ball, as they do on any other play. */
export function kickStart(s: Field, n: number, off: boolean) {
  const p = formation(s, n, off)
  return s.hash ? at(across(s, p.x), p.y) : p
}
function formation(s: Field, n: number, off: boolean) {
  const punt = s.unit === 'punt'
  const y = s.spot
  if (s.unit === 'onside') {
    // Five on each side with a foot on the line: two outside the numbers, the rest inside them.
    if (off) return n === 0 ? at(-1.8, y - 4.93) : at(n <= 5 ? -ONSIDE_LINE[n - 1] : ONSIDE_LINE[10 - n], y - 0.45)
    // Nine receivers wait in the fifteen yards behind their own line, and two are deeper.
    if (n >= 9) return at((n - 9.5) * 14, y + 27)
    if (n >= 7) return at((n - 7.5) * 14, y + 19.68)
    return at((n - 3) * 4.8, y + 13.8)
  }
  if (s.unit === 'kickoff') return landingStart(s, n, off)
  if (off) {
    if (n === 0) return at(punt ? -0.35 : -2.25, kickerAt(s) - (punt ? 1.5 : 4.6))
    if (!punt && n === 5) return at(1.1, kickerAt(s) + 0.17)
    if (n >= 6) return at((n - 8) * 1.95, y - (n === 8 ? 0.97 : 1.39))
    if (punt && n === 5) return at(1.85, Math.max(-7, y - 5.8))
    if (punt && n <= 2) return at(n === 1 ? -18 : 18, y - 1.2)
    return at((n % 2 ? -1 : 1) * (n < 3 ? 7.85 : 5.87), y - (n < 3 ? 3.25 : 1.87))
  }
  if (n === 10) return punt ? at(s.lane === 2 ? 0 : s.lane * 6, Math.min(96, y + 43)) : at(0, Math.min(108, y + 8))
  if (n < 5) return at(LINE[n], y + 1.48)
  if (punt && n >= 8) return at(n === 8 ? -9 : 9, Math.min(98, y + 22))
  if (punt && n >= 6) return at(n === 6 ? -17 : 17, y + 2.5)
  if (n === 5) return punt && s.lane === 2 ? at(-6.98, y + 0.98) : at(0, y + 4.2)
  return at((n % 2 ? -1 : 1) * (n < 8 ? 6.3 : 8.51), y + 1.36)
}
/** The ball as it reaches the posts: its height, and how far from the middle, in meters. */
function atGoal(k: Kick) {
  const { x, h } = trajectory(k, (k.hang * (LENGTH + END - k.from)) / k.range)
  return { x, h, side: Math.abs(x) * 0.9144 }
}
/** A kick that touches a post or the crossbar still counts if it goes through. The inside half of
 * an upright turns the ball in, and the top of the bar lets it over. */
export function grazes(k: Kick) {
  if (k.range < LENGTH + END - k.from) return false
  const { h, side } = atGoal(k)
  return side < 2.82 && h >= 3.2 && ((h < 3.38 && side < 2.6) || (side > 2.6 && h > 3.38 && h <= 13.1))
}
export function through(k: Kick) {
  if (k.range < LENGTH + END - k.from) return 'Short'
  if (grazes(k)) return 'Good'
  const { x, h, side } = atGoal(k)
  // The ball must clear the twelve-centimeter crossbar at 3.12m.
  if ((Math.abs(h - 3.12) < 0.26 && side < 3.03) || (Math.abs(side - 2.82) < 0.222 && h >= 2.89 && h <= 13.1))
    return 'Off the post'
  if (h < 3.38) return 'Short'
  if (side > 2.6) return x < 0 ? 'Wide left' : 'Wide right'
  return 'Good'
}
