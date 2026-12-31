import { BEAT, DANCE_SECONDS } from '../core/emotes.ts'
import { PALM } from './figure/hands.ts'

/** `wrist` turns the palm in, as in PALM of figure/hands.ts, and `bend` lays the hand back from it. */
export type Arm = [lift: number, spread: number, wrist?: number, bend?: number]
/** Two palms that meet flat in front of the chest. */
export const CLAP = { spread: -0.66, bend: 0.5 }
type Mark = [count: number, left: Arm, right: Arm, twist: number, bend: number]

// The recording starts on the kick. Whole counts are footfalls. The bass answers just after each half count.
// Mark the contacts rather than sampling the music live so silent players dance in step too.
const low: Arm = [-0.29, 0.31, 1.2],
  scoop: Arm = [0.83, 0.44, 1.2],
  jab: Arm = [1.64, 0.17, 1.8],
  reach: Arm = [2.94, 0.63, 2.3],
  open: Arm = [1.5, 1.26, 1.33],
  pull: Arm = [1.06, -0.09, 0.92],
  clap: Arm = [1.47, CLAP.spread, PALM.carry, CLAP.bend],
  high: Arm = [2.48, 0.9, 2.1]
const marks: Mark[] = [
  // A diagonal punch and a low sweep. Answer on the other side.
  [0, low, reach, 0.44, 0.06],
  [0.53, scoop, high, 0.18, 0.02],
  [1, jab, pull, -0.4, -0.2],
  [1.53, pull, scoop, -0.12, -0.04],
  [2, low, jab, 0.43, -0.17],
  [2.51, scoop, pull, 0.17, -0.08],
  [3, open, low, -0.53, -0.26],
  [3.5, high, scoop, -0.3, -0.06],
  [3.76, high, scoop, -0.51, -0.135],
  [4, reach, low, -0.44, 0.06],
  [4.28, reach, low, -0.49, 0.01],
  [4.52, high, scoop, -0.18, 0.02],
  [5, pull, jab, 0.4, -0.2],
  [5.5, scoop, pull, 0.12, -0.04],
  [6, jab, low, -0.43, -0.17],
  [6.58, pull, scoop, -0.17, -0.08],
  [7, low, open, 0.53, -0.26],
  [7.52, scoop, high, 0.32, -0.06],

  // Catch the four recorded claps. Separate the hands between each pair.
  [8, high, high, 0, 0.11],
  [8.62, open, open, -0.12, -0.04],
  [9, clap, clap, -0.3, -0.18],
  [9.5, scoop, scoop, -0.23, -0.01],
  [10, low, low, 0.11, -0.28],
  [10.62, open, open, 0.16, 0.02],
  [11, clap, clap, 0.32, -0.19],
  [11.5, open, high, 0.09, 0],
  [11.78, open, high, 0.16, -0.091],
  [12, high, high, 0, 0.11],
  [12.31, high, high, -0.1, -0.015],
  [12.52, open, open, -0.12, -0.04],
  [13, clap, clap, -0.29, -0.18],
  [13.5, scoop, scoop, -0.25, -0.06],
  [14, low, low, 0.06, -0.32],
  // The two little snare pickups land at 7.27 / 7.39, then again at 15.27 / 15.39.
  [14.55, open, high, 0.15, 0.03],
  [14.78, open, open, 0.085, -0.015],
  [15, clap, clap, 0.27, -0.18],
  [15.5, scoop, scoop, 0.12, -0.36],

  // Side-to-side disco points with a double hit on the offbeat.
  [16, high, reach, 0.39, 0.09],
  [17, low, jab, 0.56, -0.17],
  [17.5, low, reach, 0.18, 0.1],
  [18, low, high, 0.24, -0.035],
  [18.5, low, reach, 0.44, 0.08],
  [19, pull, pull, 0.16, -0.3],
  [19.5, open, scoop, -0.14, -0.11],
  [20, reach, high, -0.39, 0.09],
  [21, jab, low, -0.56, -0.17],
  [21.5, reach, low, -0.18, 0.1],
  [22, high, low, -0.24, -0.035],
  [22.5, reach, low, -0.44, 0.08],
  [23, pull, pull, -0.16, -0.3],
  [23.5, scoop, open, 0.14, -0.11],

  // Wind up, turn on one foot, jump and hold the last backbeat.
  [24, open, open, 0.29, -0.05],
  [25, reach, low, -0.58, -0.14],
  [25.6, open, high, -0.37, -0.2],
  [26, open, open, 0.15, -0.03],
  [26.7, pull, pull, 0.31, 0.07],
  [27.25, scoop, scoop, 0.18, 0.07],
  [28, open, open, -0.16, -0.12],
  [28.5, high, high, 0.05, 0.1],
  [29, low, low, 0, -0.39],
  [29.5, reach, reach, 0, 0.1],
  [30, high, high, -0.18, -0.19],
  [30.55, scoop, open, -0.22, 0.03],
  [30.78, scoop, high, 0.08, -0.065],
  [31, low, reach, 0.44, 0.06],
]

// Signed swing of the free foot. A negative angle flicks the heel back.
const steps = [
  0.56, -0.4, 0.83, 0.42, -0.52, 0.55, 0.37, 0.91, 0.28, 0.66, -0.38, 0.8, 0.25, 0.76, -0.39, 0, 0.86, -0.4, 0.33,
  -0.56, -0.38, 0.84, -0.52, 0.41, 0.73, -0.32, 0, 0, 0.58, 0, 0.88, 0,
]
const { sin, cos, PI } = Math
const smooth = (u: number) => u * u * (3 - 2 * u)
const first = steps.map((_, i) => marks.findLastIndex(([count]) => count <= i))
const _left: Arm = [0, 0, 0, 0],
  _right: Arm = [0, 0, 0, 0]
const _out = {
  left: _left,
  right: _right,
  bend: 0,
  tilt: 0,
  glance: 0,
  lean: 0,
  twist: 0,
  nod: 0,
  jump: 0,
  kickL: 0,
  kickR: 0,
  stride: 0.13,
  shift: 0,
  turn: 0,
}
function lerpArm(a: Arm, b: Arm, k: number, out: Arm) {
  out[0] = a[0] + k * (b[0] - a[0])
  out[1] = a[1] + k * (b[1] - a[1])
  out[2] = (a[2] ?? 0) * (1 - k) + (b[2] ?? 0) * k
  out[3] = (a[3] ?? 0) * (1 - k) + (b[3] ?? 0) * k
  return out
}

export function dance(clock: number, age: number) {
  const count = (clock % DANCE_SECONDS) / BEAT
  const i = Math.floor(count),
    u = count - i
  let j = first[i]
  while (j + 1 < marks.length && marks[j + 1][0] <= count) j++
  const a = marks[j],
    b = marks[j + 1] ?? a
  const k = a === b ? 0 : smooth((count - a[0]) / (b[0] - a[0]))
  const twist = a[3] + k * (b[3] - a[3])
  const release = 1 - cos(2 * PI * u)
  const left = i % 2 === 0
  const lift = steps[i] * sin(PI * u)
  const shift = steps[i] ? (left ? 1 : -1) * 0.039 * release : 0
  const pivot = count >= 26 && count < 28 ? (count - 26) / 2 : 0
  const jump = i === 29 ? 4 * u * (1 - u) : 0
  const hit = 0.5 - 0.5 * cos(PI * count)
  const hold = i === 31 ? 1 - 0.41 * release : 1
  // Enter on the shortest arc to the pose at the end of the initial blend.
  const wrap = count + Math.max(0, 0.28 - age) / BEAT > 27 ? 1 : 0
  lerpArm(a[1], b[1], k, _left)
  lerpArm(a[2], b[2], k, _right)
  _out.bend = a[4] + k * (b[4] - a[4]) + release * 0.039 * hold
  _out.tilt = 0.24 * twist + shift
  _out.glance = -0.47 * twist
  _out.lean = -1.48 * shift + 0.2 * twist
  _out.twist = twist
  _out.nod = (-0.07 - 0.08 * hit + 0.09 * release) * hold
  _out.jump = 0.25 * jump
  _out.kickL = (left ? lift : 0) + 0.75 * jump - 0.57 * sin(PI * pivot)
  _out.kickR = (left ? 0 : lift) - 0.39 * jump
  _out.shift = shift
  _out.turn = pivot ? 2 * PI * (smooth(pivot) - wrap) : 0
  return _out
}
