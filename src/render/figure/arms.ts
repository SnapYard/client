// The arms of somebody on foot: they swing from the chest against the legs, with bent elbows.
import { Quaternion, Vector3 } from 'three'
import { BODY } from '../body.ts'
import { turn } from './foot.ts'
import { bendArm, type Bones } from './limb.ts'
import { ease, mix } from './math.ts'

const SIDES = ['L', 'R'] as const,
  /** Undoes the lean that the arms are modeled with. */
  HANG = [1, -1].map(s => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), s * BODY.splay)),
  STAND = HANG.map(q => q.clone().invert()),
  _q = new Quaternion()

/** What the arms and the chest have to know of the legs: the swing, which boot carries, how much of a sprint, and how much of a gait. */
export interface Flow {
  swing: number
  carry: number
  sprint: number
  work: number
}
/** How fast it runs, how far it leans into a bend, and how far its legs are drawn up in the air. */
interface Body {
  stride: { run: number }
  bank: number
  tuck: number
}

/** Swings an arm from the chest as it is turned, `k` of the way there from how it hangs. In the air it bends by `all`. */
export function swingArm(
  b: Bones,
  i: number,
  { swing, sprint }: Flow,
  { stride: { run }, bank, tuck }: Body,
  chest: Quaternion,
  forward: number,
  k: number,
  all: number,
  clock: number,
) {
  const s = i ? 1 : -1,
    pump = swing * s,
    // Ahead as the leg on that side goes back. The wrist trails a little.
    lift = -pump * mix(0.36, 0.72 + 0.16 * sprint, run) - 0.13 - 0.05 * run - forward * 0.6,
    curl = 0.28 + (0.78 + 0.14 * sprint) * run - pump * 0.2 + 0.03 * Math.sin(clock * 2.1 + s),
    out = 0.2 + 0.05 * run + 0.3 * Math.abs(bank),
    bent = Math.max(k, all * tuck)
  turn(_q, -s * 0.06, lift, s * out)
    .premultiply(chest)
    .multiply(HANG[i])
  b[`arm${SIDES[i]}`].quaternion.slerp(_q, k)
  if (bent < 1e-4) return
  turn(
    _q,
    (s * mix(0.05, 0.22 * (1 - ease(-0.4, 0.5, pump)), run) * k) / bent,
    Math.max(k * curl, all * tuck * 0.55) / bent,
    0,
  )
  bendArm(b, SIDES[i], _q.premultiply(STAND[i]).multiply(HANG[i]), bent)
}
