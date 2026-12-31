/** How the players hold themselves: before the snap, hand to hand, at what each of them does, and after the whistle. */
import { neutral, finish, type Stance } from './technique.ts'
import { beside } from '../../core/football/hash.ts'
import { back, clamp, lineman, pos, qb, team, type Field } from '../../core/football/field.ts'

const pi = Math.PI
export const STANCE = Object.keys(neutral()) as (keyof Stance)[]
export const smooth = (n: number) => ease(n) ** 2 * (3 - 2 * ease(n))
/** Has `a` start out as `from` and get to where it is by the time `t` is 1. */
export function blend(a: Stance, from: Stance, t: number) {
  const k = smooth(t)
  for (const n of STANCE) a[n] = from[n] + (a[n] - from[n]) * k
}
export const ease = (n: number) => clamp(n, 0, 1)
export function preSnap(a: Stance, s: Field, i: number, breath: number, set: number) {
  const off = team(i) === s.offense,
    n = pos(i),
    edge = i % 2 === 0 ? 1 : -1
  a.legL = 0.22 * edge
  a.legR = -a.legL
  a.lean = 0.19
  a.wide = 0.17
  a.hip = 0.06
  if (lineman(s, i)) {
    const low = !off || n === 8 || n === 7 || n === 9
    a.hip = low ? 0.18 : 0.117
    a.lean = (low ? 1.014 : 0.53) + 0.041 * breath
    a.legL = edge * 0.35
    a.legR = -a.legL
    a.wide = 0.23
    a.left = low && edge < 0 ? -0.56 : 0.63
    a.right = low && edge > 0 ? -0.56 : 0.66
    if (n === 8 && off) {
      a.right = -0.21
      a.crossR = 0.28
    }
    a.nod = 0.058
    a.scan = 0.1 * edge * breath
  } else if (!off) {
    // Linebackers rock on their toes, safeties read the backfield, corners open their hips.
    a.lean = n < 7 ? 0.42 : 0.29
    a.right = 0.54 + 0.18 * breath
    a.left = 0.52 - 0.15 * breath
    a.scan = 0.42 * Math.sign(beside(s, s.players[i].x)) * -1 + 0.12 * breath
    a.wide = n < 7 ? 0.26 : 0.17
    a.hip = n < 7 ? 0.13 : 0.06
    if (n === 7 || n === 10) a.twist = -0.31 * Math.sign(beside(s, s.players[i].x))
  } else if (i === qb(s)) {
    a.lean = 0.12
    a.hip = 0.018
    const clap = set > 0 ? Math.sin(ease((1.33 - set) * 4.1) * pi) : 0
    a.right = 1.02 + 0.39 * clap
    a.left = 0.97 + 0.43 * clap
    a.crossL = -0.36 - 0.36 * clap
    a.crossR = 0.36 + 0.36 * clap
    a.scan = breath * 0.55
    if (set > 1.1) {
      a.left = 1.89
      a.crossL = 0.71
    }
  } else if (i === back(s)) {
    a.lean = 0.47
    a.wide = 0.23
    a.hip = 0.14
    a.left = 0.6
    a.right = 0.65
    a.legL = 0.42
    a.legR = -0.38
  } else {
    a.lean = 0.49 + 0.09 * breath
    a.right = -edge * 0.51 + 0.34
    a.left = edge * 0.67 + 0.18
    a.scan = 0.54 * Math.sign(beside(s, s.players[i].x))
    a.twist = edge * 0.24
    a.legL = 0.57 * edge
    a.legR = -0.45 * edge
  }
}
export function engage(a: Stance, s: Field, i: number, t: number, wave: number) {
  const p = s.players[i],
    off = team(i) === team(s.carrier)
  const push = p.action > 0 ? Math.sin(pi * ease(p.action / 0.32)) : 0
  const step = Math.sin(t * 17 + i) * 0.19
  a.lean = (off ? 0.28 : 0.32) + wave * 0.065 + push * 0.19
  a.hip = 0.14
  a.twist = 0.13 * wave + (off ? -0.1 : 0.1) - push * 0.38
  a.left = (off ? 1.12 : 0.88) + 0.19 * wave + push * 0.37
  a.right = (off ? 0.92 : 1.18) - 0.19 * wave + push * 0.31
  a.spreadL = -0.13
  a.spreadR = 0.13
  a.palmL = 1
  a.palmR = 1
  a.wide = 0.23
  a.legL = 0.31 + step
  a.legR = -0.31 - step
  a.lift = 0.016 * Math.abs(step)
  a.nod = 0.09
}
export function bigPlay(a: Stance, i: number, t: number, ball: boolean) {
  const k = (i * 7) % 5,
    wave = Math.sin(t * 7.5 + i)
  a.lean = 0.04
  a.hip = 0
  a.wide = 0.17
  a.left = k === 0 ? 0.62 : 2.79 + 0.26 * wave
  a.right = k === 1 && !ball ? 1.47 : 2.84
  a.spreadL = -0.31
  a.spreadR = 0.33
  a.tilt = (k === 2 ? 0.19 : 0.047) * wave
  a.twist = k === 1 ? 0.81 * wave : 0.14 * wave
  a.scan = wave * 0.27
  a.legL = a.legR = 0
  if (k === 3) {
    a.left = 1.61
    a.right = 1.76
    a.crossL = -0.69 + 0.18 * wave
    a.crossR = 0.69 - 0.18 * wave
  }
  if (k === 0 || k === 4 || ball) {
    const hop = Math.max(0, Math.sin(t * 6.1 + i))
    a.lift = 0.44 * hop
    a.legR = -hop * 0.75
    a.legL = hop * 0.34
  }
}

export function action(a: Stance, s: Field, i: number, life: number, reach: number, wave: number) {
  const p = s.players[i],
    dir = Math.sign(p.vx || 1)
  if (p.ask > 0) {
    a.left = 2.78
    a.spreadL = -0.43 + 0.31 * wave
    a.scan = dir * 0.65
  }
  if (p.move === 'throw') {
    // Once the arm comes forward it is a pass. Until then the ball can be knocked loose, and the arm is only drawn back.
    const phase = s.passed ? ease(1 - life / 0.45) : 0,
      release = ease(phase * 2)
    a.right = 3.42 - 2.74 * phase
    a.left = 1.35 - phase * 1.22
    a.twist = 0.84 - 1.4 * release
    a.crossR = 0.3 + release * 0.41
    a.lean = 0.03 + 0.34 * Math.sin(phase * pi)
    a.legL = 0.41
    a.legR = -0.38
  } else if (p.move === 'give' || (s.exchange && (i === qb(s) || i === back(s)))) {
    const side = Math.sign(s.players[back(s)].x - s.players[qb(s)].x) || 1
    a.lean = 0.21
    a.twist = -side * (i === qb(s) ? 0.3 : -0.25)
    a.left = 1.39
    a.right = 1.43
    a.crossL = -0.5
    a.crossR = 0.51
    a.scan = -side * 0.2
  } else if (p.move === 'block') {
    a.right = 1.41
    a.left = 1.27
    a.lean = 0.35
    a.hip = 0.079
    a.palmL = 1
    a.palmR = 1
  } else if (p.move === 'shed') {
    const k = ease(1 - life / 0.43)
    a.right = 1 + 2.2 * Math.sin(pi * k)
    a.twist = 1.08 - 1.99 * k
    a.left = 0.67
    a.tilt = 0.19 * Math.sin(pi * k)
  } else if (p.move === 'spin') {
    a.roll = Math.sin(pi * ease(life / 0.32)) * 1.95
    a.tilt = -0.27
    a.left = 1.32
    a.spreadL = -0.54
  }
  if (reach > 0 && p.move !== 'down') {
    a.left += (2.31 - a.left) * reach
    a.right += (2.24 - a.right) * reach
    a.crossL = -0.49 * reach
    a.crossR = 0.61 * reach
    a.nod = 0.25 * reach
  }
  finish(a, s, i, life)
}
/** Standing around, to be looked at. */
export function onShow(a: Stance, i: number, wave: number, held: boolean, lost: boolean) {
  a.scan = wave * 0.16
  a.left = 0.11 + 0.074 * wave
  a.right = held ? 1.24 : 0.18 + 0.089 * wave
  a.lift = 0.006 * (1 + wave)
  a.twist = 0.07 * wave
  a.wide = 0.13
  if (!held && i % 3 === 1) {
    a.left = 0.31
    a.spreadL = -0.31
    a.spreadR = 0.31
  }
  if (!held && i % 3 === 2) {
    a.right = 0.77
    a.crossR = 0.55
  }
  if (lost) {
    a.nod = -0.29
    a.lean = 0.13
    a.scan = 0.37 * wave
  }
}
