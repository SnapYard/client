import { BODY } from '../body.ts'

// Where a seated spectator bends and where its prints lie, in meters from the seat. The body is the figure's own, sitting DROP
// lower than it stands. blender/supporters.py models it with the same numbers: tests/supporters.test.ts compares the two.
const DROP = 0.525
type Print = [y: number, w: number, h: number]

export const SEATED = {
  drop: DROP,
  /** How far out the arms turn, and how high. */
  shoulder: [BODY.shoulder[0], BODY.shoulder[1] - DROP],
  neck: BODY.neck - DROP,
  hip: BODY.hip[1] - DROP,
  /** How high the knees are, and how far in front of the hips. */
  knee: [0.075, 0.26],
  /** How high the middle of each print is, how wide it is and how tall. */
  face: [0.78, 0.428, 0.335] as Print,
  shirt: [0.398, 0.288, 0.288] as Print,
  badge: [1.0, 0.117, 0.117] as Print,
  scarf: [1.025, 0.75, 0.188] as Print,
  foam: [1.05, 0.239, 0.239] as Print,
  flag: [1.328, 0.413, 0.283] as Print,
  /** The foam hand and the pole of the flag: how far to the right, and how far in front. The cloth hangs inward from the pole. */
  mitt: [0.4, 0.13],
  pole: [0.4, 0.25],
}

const f = (n: number) => n.toFixed(4)
/** The place in a print, from its middle, `x` to the right. */
const on = ([y, w, h]: Print, x = 0) => `(position.xy-vec2(${f(x)},${f(y)}))/vec2(${f(w)},${f(h)})`

/** The same for the shader. */
export const GLSL = {
  shoulder: `vec3(${f(SEATED.shoulder[0])}*side,${f(SEATED.shoulder[1])},0.)`,
  neck: `vec2(${f(SEATED.neck)},0.)`,
  hip: `vec3(0.,${f(SEATED.hip)},0.)`,
  knee: `vec2(${SEATED.knee.map(f).join()})`,
  face: on(SEATED.face),
  shirt: on(SEATED.shirt),
  badge: on(SEATED.badge),
  scarf: on(SEATED.scarf),
  foam: on(SEATED.foam, SEATED.mitt[0]),
  flag: on(SEATED.flag, SEATED.pole[0] - SEATED.flag[1] / 2),
  /** The front of the foam hand, where its print is. */
  palm: f(SEATED.mitt[1] + 0.015),
  pole: f(SEATED.pole[0]),
}
