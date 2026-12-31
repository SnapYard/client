import { MathUtils } from 'three'
import { LIE, RISE, SLIDE } from '../../core/football/low.ts'
import { touchdown, type Field } from '../../core/football/field.ts'
import { neutral, type Stance } from './technique.ts'

// Going to ground on purpose and getting up again: the feet-first slide of a runner, lying on the ball after a dive and scrambling
// up with it, and the hand a defender puts on whoever lies there.

/** Seconds after the whistle when they get up, and how long it takes. */
const STAYS = 1.25,
  STANDS = 0.6
/** Nobody lies around after a touchdown. */
const stays = (s: Field) => (touchdown(s) ? 0.33 : STAYS)
/** From the pose of a layout to lying on the ball. */
const LANDS = 0.2
const KEYS = Object.keys(neutral()) as (keyof Stance)[]
const smooth = (v: number, from: number, to: number) => MathUtils.smoothstep(v, from, to)
function toward(a: Stance, to: Partial<Stance>, k: number) {
  for (const n of KEYS) if (to[n] !== undefined) a[n] += (to[n] - a[n]) * k
}
const FREE = (s: Field, up: number, out: number): Partial<Stance> =>
  s.tuck < 0 ? { right: up, spreadR: out, crossR: 0 } : { left: up, spreadL: -out, crossL: 0 }

/** Sitting back on the turf, one leg out in front along the ground and the other knee up, with the ball at the chest. */
function slide(a: Stance, s: Field, t: number, stop: number) {
  const down = smooth(t, 0, 0.17),
    up = smooth(stop, STAYS, STAYS + STANDS),
    k = down * (1 - up),
    // He lies back into it, and sits up as he comes to a stop.
    back = 0.72 - 0.34 * smooth(t, 0.42, 0.85)
  toward(
    a,
    {
      lean: -back,
      lift: -0.61,
      hip: 0,
      twist: 0.12 * s.tuck,
      tilt: 0,
      // He goes down on one hip, his legs out to the side of the ball.
      roll: 0.5 * s.tuck,
      legL: 1.44,
      legR: 1.24,
      kneeL: 0.02,
      kneeR: 0.46,
      wide: 0.13,
      nod: 0.42,
      scan: 0,
      cock: 0,
      ...FREE(s, -0.55, 0.62),
    },
    k,
  )
  // Up again over the bent leg, chest first.
  a.lean += 1.1 * up * (1 - up) * 2
  a.hip += 0.5 * up * (1 - up)
}
/** Face down over the ball. `k` runs from 0, flat on the turf, over one knee and a hand, to 1, away at a run. */
function prone(a: Stance, s: Field, since: number, k: number) {
  const land = smooth(since, 0, LANDS),
    knee = smooth(k, 0.05, 0.5),
    run = smooth(k, 0.5, 1)
  const at: Partial<Stance> = {
    dive: 1 - knee,
    lean: 1.5 - 0.42 * knee,
    // The hips stay low until the knee is under them.
    lift: -0.16 * knee * (1 - knee),
    hip: 0.36 * knee,
    twist: 0,
    tilt: -0.12 * (1 - knee) + 0.14 * s.tuck * knee,
    roll: 0,
    nod: 0.36 - 0.1 * knee,
    scan: 0,
    cock: 0,
    legL: MathUtils.lerp(-0.1, 1.02, knee),
    legR: MathUtils.lerp(-0.22, -0.78, knee),
    kneeL: 0.34 * knee,
    kneeR: 0.3 * Math.sin(Math.PI * knee),
    wide: 0.14,
    left: MathUtils.lerp(3.16, 1.3, land),
    right: MathUtils.lerp(3.17, 1.3, land),
    // The hand without the ball goes down to push off.
    ...(knee > 0 ? FREE(s, MathUtils.lerp(1.3, 1.02, knee), 0.24) : {}),
  }
  toward(a, at, 1 - run)
}
/** A long step and a hand down to the back of whoever lies there. */
function tag(a: Stance, t: number) {
  const k = smooth(t, 0, 0.13) * (1 - smooth(t, 0.5, 0.95))
  toward(
    a,
    { lean: 0.98, hip: 0.3, legL: 0.72, legR: -0.66, right: 1.42, left: -0.5, spreadL: -0.5, nod: 0.12, twist: 0.34 },
    k,
  )
}
/** `stop` is how many seconds ago the whistle went. */
export function turf(a: Stance, s: Field, i: number, stop: number) {
  const { move, action } = s.players[i],
    up = stays(s)
  if (move === 'slide') slide(a, s, SLIDE - action + stop, stop)
  else if (move === 'tag') tag(a, 0.5 - action + stop)
  else if (move === 'grounded') prone(a, s, LIE - action + stop, smooth(stop, up, up + STANDS))
  else if (move === 'rise')
    // Whoever is touched on the way up goes back down, and gets up in his own time.
    prone(a, s, 1, Math.max((1 - action / RISE) * (1 - smooth(stop, 0, 0.25)), smooth(stop, up, up + STANDS)))
}
