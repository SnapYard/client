import { clamp, type Field } from '../../core/football/field.ts'
export type Stance = ReturnType<typeof neutral>
export function neutral() {
  return {
    lean: 0,
    tilt: 0,
    twist: 0,
    roll: 0,
    /** The pitch of the head on top of what it makes good of the lean: positive looks up, negative looks down. */
    nod: 0,
    scan: 0,
    cock: 0,
    hip: 0,
    step: 0,
    lift: 0,
    left: 0.1,
    right: 0.1,
    spreadL: -0.09,
    spreadR: 0.09,
    crossL: 0,
    crossR: 0,
    /** How far each elbow is bent. */
    elbowL: 0,
    elbowR: 0,
    legL: 0,
    legR: 0,
    /** How far each knee is drawn up, from 0 to 1, besides what crouching bends it. */
    kneeL: 0,
    kneeR: 0,
    wide: 0.095,
    /** How far each palm is laid against somebody, from 0 to 1. */
    palmL: 0,
    palmR: 0,
    dive: 0,
  }
}

/** Catches and escapes share the ball timing used in the contact test. A catch runs on into the stride under it. */
export function finish(a: Stance, s: Field, i: number, left: number) {
  const on = ['reach', 'pin', 'snag', 'high', 'toes'].includes(s.players[i].move) ? clamp(left / 0.07, 0, 1) : 1,
    stride = { ...a }
  technique(a, s, i, left)
  if (on < 1) for (const k of Object.keys(a) as (keyof Stance)[]) a[k] = stride[k] + (a[k] - stride[k]) * on
}
function technique(a: Stance, s: Field, i: number, left: number) {
  const p = s.players[i],
    move = p.move,
    dir = Math.sign(p.vx || 1),
    // Whoever hardly goes to either side with a catch leans to neither. A step the other way must not throw them over.
    way = clamp(p.vx / 2, -1, 1)
  const k = (t: number) => clamp(1 - left / t, 0, 1),
    wave = (t: number) => Math.sin(Math.PI * k(t))
  if (move === 'swim') {
    const v = k(0.48),
      arc = wave(0.48),
      outer = dir > 0
    a.roll = dir * (0.77 - 1.49 * v)
    a.twist = dir * (0.58 - 1.54 * v)
    a.cock = dir * arc * 0.33
    a.lean = 0.31 + arc * 0.21
    a.tilt = dir * 0.33 * arc
    const high = 1.24 + 2.22 * Math.sin(Math.PI * Math.pow(v, 0.81))
    a.left = outer ? high : 1.19 - 0.97 * v
    a.right = outer ? 1.19 - 0.97 * v : high
    a.crossL = outer ? -0.73 * arc : -0.6
    a.crossR = outer ? 0.6 : 0.73 * arc
    a.palmL = arc
    a.palmR = arc
    a.hip = 0.12 * (1 - v)
    a.wide = 0.33 - 0.21 * v
  } else if (move === 'cut' || move === 'fill' || move === 'rip') {
    const burst = wave(move === 'cut' ? 0.47 : move === 'rip' ? 0.23 : 0.34)
    a.lean = 0.3 + burst * 0.38
    a.hip = 0.09 + burst * 0.05
    a.tilt = 0.19 * dir * burst
    a.left = move === 'rip' ? 1.56 : 0.91 - 0.76 * burst
    a.right = 1.36 + burst * 0.55
    a.twist = -dir * 0.44 * burst
    a.wide = move === 'rip' ? 0.3 : 0.16
  } else if (move === 'punch' || move === 'press') {
    const jab = wave(move === 'punch' ? 0.46 : 0.36)
    a.lean = 0.27 + jab * 0.33
    a.wide = 0.34
    a.hip = 0.12
    a.left = 1.3 + jab * 0.52
    a.right = 1.21 + jab * 0.53
    a.palmL = 1
    a.palmR = 1
    a.crossL = -0.21
    a.crossR = 0.24
  } else if (move === 'pin' || move === 'snag' || move === 'toes') {
    const progress = k(move === 'toes' ? 0.33 : move === 'snag' ? 0.31 : 0.29),
      pull = 1 - progress
    const side = Math.sign(p.x) || 1
    if (move === 'toes') {
      a.tilt = -side * (0.48 * pull + 0.09)
      a.lean = 0.27
      a.legL = 0.37 * pull
      a.legR = -0.28 * pull
      a.left = 0.75
      a.spreadL = -1.12 * pull
      a.right = 1.41 + 0.71 * pull
      a.crossR = -0.23 * side
      a.wide = 0.023 + progress * 0.063
      a.twist = side * 0.19
      a.lift = 0.074 * pull
      a.nod = -0.21 * pull
    } else if (move === 'snag') {
      a.right = 1.36 + 1.14 * pull
      a.crossR = -0.49 * pull + 0.23
      a.left = 0.72 - 0.33 * pull
      a.spreadL = -0.76 * pull
      a.lean = 0.18
      a.tilt = -0.49 * pull
      a.twist = -0.52 * pull
      a.lift = 0.19 * pull
      a.nod = 0.4 * pull
    } else {
      a.left = 1.34 + 0.65 * pull
      a.right = 1.35 + 0.72 * pull
      a.crossL = -0.71 + 0.15 * pull
      a.crossR = 0.62
      a.lean = 0.17 + 0.39 * progress
      a.hip = 0.11
      a.nod = -0.23
      const d = s.players[s.catch?.opponent ?? -1]
      a.twist = (d ? Math.sign(d.x - p.x) : way) * 0.63 * progress
    }
  } else if (move === 'reach') {
    const stretch = 1 - k(0.21)
    a.left = 0.28 + stretch * 0.73
    a.right = 1.29 + 0.97 * stretch
    a.crossR = 0.45 - 0.42 * stretch
    a.spreadL = -0.47 * stretch
    a.lean = 0.15 + stretch * 0.09
    a.tilt = way * 0.21 * stretch
    a.nod = 0.23 * stretch
    if (s.moment?.star === i && s.moment.kind === 'Toe tap') {
      a.spreadL = -0.94
      a.legL = 0.23
      a.legR = -0.14
      a.wide = 0.07
      a.tilt = -Math.sign(p.x) * 0.38
    }
  } else if (move === 'high' || move === 'swat' || move === 'jump') {
    const swat = move === 'swat',
      land = move === 'high'
    const high = land ? Math.cos(k(0.28) * Math.PI * 0.5) : wave(swat ? 0.47 : 0.52)
    a.lift = (swat ? 0.93 : 0.92) * high
    a.hip = 0
    const tuck = land ? k(0.28) : 0
    a.left = swat ? 1.09 : 2.7 - tuck * 1.64
    a.right = (swat ? 3.12 : 2.83) - 1.54 * tuck
    a.legL = 1.02 * high
    a.legR = -0.56 * high
    a.crossL = swat ? -0.21 : -0.62
    a.crossR = swat ? 0.08 : 0.53
    a.spreadR = swat ? 0.33 : -0.14
    a.spreadL = swat ? -0.83 : 0.13
    a.lean = -0.12 + tuck * 0.31
    a.tilt = -0.13 * way * high
    a.twist = 0.26 * way * high
    a.nod = 0.42 * high
  } else if (move === 'layout') {
    const v = k(0.49),
      reach = clamp(v * 4, 0, 1)
    a.dive = reach
    a.twist *= 1 - reach
    a.lean = 1.5 * reach
    a.nod = 0.42 * reach
    a.legL = -0.36 * reach
    a.legR = -0.06 * reach
    a.hip = 0
    a.left = 2.89 + 0.27 * reach
    a.right = 3.01 + 0.16 * reach
    a.spreadL = 0.19
    a.spreadR = 0.14
    a.crossL = a.crossR = 0
    a.cock = 0.12 * reach
    a.lift = wave(0.49) * 0.72
    a.tilt = -0.1 * reach
  }
}
