import { back, clamp, lineman, pos, team, throwing, touchdown, type Field } from '../../core/football/field.ts'
import { pace } from './coast.ts'
import { PLANTS, punting } from './punt.ts'
import type { Stance } from './technique.ts'

const ease = (n: number) => clamp(n, 0, 1)
/** What has the legs of a player to itself. Anything else is done over legs that walk or run. */
const POSED = [
  'throw',
  'kick',
  'holder',
  'kneel',
  'spike',
  'down',
  'dive',
  'layout',
  'pancake',
  'slide',
  'grounded',
  'tag',
]
const LEAPS = ['jump', 'swat', 'high', 'toes', 'stumble', 'churn', 'wrap']
/** Whether the gait has somebody's legs, `stop` seconds after the whistle. */
export function onFoot(s: Field, i: number, stop: number, falls: boolean) {
  const { move, action } = s.players[i]
  // The leg goes back for a punt while the last step is still on its way.
  if (punting(s, i) && s.kick!.elapsed > PLANTS && s.kick!.elapsed < 0) return false
  if (move === 'rise' && action > (stop ? 0 : 0.14)) return false
  if (falls || POSED.includes(move) || (LEAPS.includes(move) && action > stop)) return false
  if (s.hold && stop < 0.86 && (i === s.carrier || move === 'wrap')) return false
  // Planted wide, looking for somebody to throw to.
  if (throwing(s, i) && pace(s, i) < 1.2) return false
  return !(s.phase === 'dead' && touchdown(s) && stop > (team(i) === team(s.carrier) ? 0.43 : 9))
}
/** The swing of a leg and what the gait would do with the arms: see figure/walk.ts. */
interface Stride {
  /** How far the left leg and the right arm are ahead, from -1 to 1. */
  phase: number
  /** How much of a full stride it is. */
  rate: number
  run: number
  /** How much of the legs the gait has, and how far the arms are left to swing. */
  legs: number
  free: number
  /** How far the arm without the ball stays in front, for a carrier who has only just got it or is about to be hit. */
  ready: number
}
export function driveFeet(
  a: Stance,
  s: Field,
  i: number,
  { phase, rate, run, legs, free, ready }: Stride,
  wave: number,
) {
  const p = s.players[i],
    off = team(i) === s.offense,
    n = pos(i)
  const pocket = throwing(s, i),
    line = lineman(s, i)
  const reverse = (!off && !s.passed && n >= 4 && p.vy > 0.12) || (pocket && p.vy < 0)
  const strideLength = line ? 0.64 : pocket ? 0.61 : i === back(s) ? 0.84 : 1
  const swing = phase * rate * strideLength
  a.legL = swing
  a.legR = -swing
  // Whoever goes backward sinks over their toes.
  a.lean = reverse ? -0.09 + 0.24 * legs * rate : rate * (p.boost > 0 ? 0.39 : 0.235)
  a.lift = (Math.abs(swing) * 0.083 + 0.008 * (1 + wave)) * (1 - legs)
  a.left = 0.16 - swing
  a.right = 0.16 + swing
  a.twist = swing * 0.13
  a.scan = wave * 0.097
  if (pocket) {
    a.right = 1.28
    a.left = 1.11
    a.crossL = -0.69
    a.crossR = 0.32
    a.twist = 0.45
    a.scan = 0.42 * wave
    a.wide = 0.165
    a.hip = 0.035
    if (rate < 0.22) {
      a.legL = 0.26
      a.legR = -0.26
    }
  } else if (line && !s.passed) {
    a.left = 1.02 + 0.34 * swing
    a.right = 1.12 - 0.29 * swing
    a.wide = 0.237
    a.hip = 0.085
    a.lean = off ? 0.23 : 0.45
    a.step = 0.045 * Math.cos(Math.asin(phase)) * (1 - legs)
  } else if (reverse) {
    a.left = 0.74 + swing * 0.43
    a.right = 0.61 - swing * 0.39
    a.spreadL = -0.25
    a.spreadR = 0.25
    a.legL *= 0.67
    a.legR *= 0.67
    a.hip = 0.055
    a.scan = 0.31 * Math.sign(-p.x)
  } else if (p.boost > 0) {
    a.left += 0.39 * (1 - free)
    a.right += 0.39 * (1 - free)
  }
  if (free) {
    // Bent at the elbow, and against the legs.
    const wide = 0.16 + 0.03 * run,
      reach = 0.4 + 0.5 * run,
      hang = 0.6 * a.lean - 0.13,
      curl = 0.28 + 1.02 * run
    a.left += (hang - swing * reach - a.left) * free
    a.right += (hang + swing * reach - a.right) * free
    a.spreadL += (-wide - a.spreadL) * free
    a.spreadR += (wide - a.spreadR) * free
    a.elbowL = (curl - swing * 0.2) * free
    a.elbowR = (curl + swing * 0.2) * free
  }
  if (s.carrier === i && !s.flight && !pocket) {
    if (s.tuck < 0) {
      a.left = 1.24 - 0.1 * swing
      a.elbowL = 0
      a.crossL = -0.255
      a.spreadL = -0.08
    } else {
      a.right = 1.24 + 0.1 * swing
      a.elbowR = 0
      a.crossR = 0.255
      a.spreadR = 0.08
    }
    if (s.tuck < 0) {
      a.right += (1.2 - a.right) * ready
      a.crossR += 0.35 * ready
    } else {
      a.left += (1.2 - a.left) * ready
      a.crossL -= 0.35 * ready
    }
    a.twist *= 0.54
    if (n === 5) {
      a.lean += 0.145
      a.hip = 0.07
      if (s.tuck < 0) a.right += 0.15
      else a.left += 0.15
    }
  } else if (s.flight?.target === i && !s.flight.away) {
    a.scan = 0.79 * Math.sign(p.x || 1)
    a.nod = 0.24
    a.twist = 0.35 * Math.sign(p.x || 1)
    if (p.move === 'setJump' || p.move === 'setDive') {
      const load = ease(1 - p.action / 0.3)
      a.hip += load * 0.13
      a.lean += load * (p.move === 'setDive' ? 0.38 : 0.12)
      a.left -= load * 0.45
      a.right -= load * 0.45
    }
  }
}
