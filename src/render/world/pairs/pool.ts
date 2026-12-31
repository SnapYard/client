import * as THREE from 'three'
import { sizeOf } from '../../../core/puzzles.ts'
import type { Progress } from '../../../core/solving.ts'
import { STUD } from '../../../core/units.ts'
import { eye, falling, lightOf, watchEye } from './look.ts'
import { BURST, CALM, ease, stoneLight } from './timing.ts'

const f = (n: number) => n.toFixed(4)
/** How far into the room it reaches, and past each end of the wall, in meters. */
const DEEP = 6.5,
  PAST = 2.2,
  /** How far out the niche goes that the wall stands in. */
  NICHE = 0.72

/** Four flat pieces: the floor, both sides of the niche and the underside of its lintel. Each corner knows how far along the wall and how far from it it is, and how much light is thrown there. */
function sheets(w: number, h: number, from: number) {
  const at: number[] = [],
    where: number[] = [],
    index: number[] = [],
    flat = (corners: number[][], places: number[][]) => {
      const n = at.length / 3
      at.push(...corners.flat())
      where.push(...places.flat())
      index.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  flat(
    [
      [-PAST, 0.014, from + DEEP],
      [w + PAST, 0.014, from + DEEP],
      [w + PAST, 0.014, from],
      [-PAST, 0.014, from],
    ],
    [
      [-PAST, DEEP, 1],
      [w + PAST, DEEP, 1],
      [w + PAST, 0, 1],
      [-PAST, 0, 1],
    ],
  )
  for (const x of [0.012, w - 0.012]) {
    const corners = [
      [x, 0, from],
      [x, 0, NICHE],
      [x, h, NICHE],
      [x, h, from],
    ]
    flat(
      x < 1 ? corners : corners.toReversed(),
      corners.map(([, , z]) => [x, z - from + 0.2, 0.55]),
    )
  }
  flat(
    [
      [0, h - 0.012, from],
      [w, h - 0.012, from],
      [w, h - 0.012, NICHE],
      [0, h - 0.012, NICHE],
    ],
    [
      [0, 0.2, 0.55],
      [w, 0.2, 0.55],
      [w, NICHE - from + 0.2, 0.55],
      [0, NICHE - from + 0.2, 0.55],
    ],
  )
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('where', new THREE.Float32BufferAttribute(where, 3))
  g.setIndex(index)
  return g
}

/** The colors of the paths that are lit, on the floor in front of the wall and around the niche it is in. */
export class Pool {
  readonly mesh: THREE.Mesh
  private readonly wall: Progress
  private readonly middle: (cell: number) => [number, number]
  /** For each pair, its place along the wall and how far it spreads, how brightly it shines, and its color. */
  private readonly places: THREE.Vector3[]
  private readonly wave = { value: 0 }

  constructor(wall: Progress, middle: (cell: number) => [number, number], from: number) {
    this.wall = wall
    this.middle = middle
    this.places = wall.pairs.map(() => new THREE.Vector3(0, 1, 0))
    const [w, h] = sizeOf(wall.spec).map(n => n * STUD),
      most = wall.pairs.length,
      hues = wall.pairs.map(p => lightOf(p.color))
    this.mesh = new THREE.Mesh(
      sheets(w, h, from),
      falling({
        name: 'pool',
        side: THREE.DoubleSide,
        uniforms: { uPlace: { value: this.places }, uHue: { value: hues }, uWave: this.wave, uEye: eye },
        vertexShader: `attribute vec3 where; varying vec3 vAt; void main() { vAt = where; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uPlace[${most}], uHue[${most}]; uniform float uWave, uEye; varying vec3 vAt;
          void main() {
            vec3 light = vec3(0.0); float all = 0.0;
            for (int i = 0; i < ${most}; i++) {
              float d = (vAt.x - uPlace[i].x) / (uPlace[i].y + vAt.y * 0.22), k = uPlace[i].z * exp(-d * d);
              light += uHue[i] * k; all += k;
            }
            // Where many meet they would make white. Some of that is left out, so that the floor is colored.
            light -= 0.85 * min(light.r, min(light.g, light.b));
            light = light / (1.0 + 0.3 * all) + vec3(1.0, 0.56, 0.16) * uWave;
            float ends = smoothstep(-${f(PAST)}, 0.6, vAt.x) * smoothstep(${f(w + PAST)}, ${f(w - 0.6)}, vAt.x);
            float reach = (0.6 * exp(-vAt.y / 0.8) + 0.95 * exp(-vAt.y / 3.0)) * smoothstep(${f(DEEP)}, ${f(DEEP * 0.45)}, vAt.y) * (vAt.z < 0.9 ? 1.0 : ends) * vAt.z;
            float bright = max(light.r, max(light.g, light.b));
            // What is lit in one color gives back less of the others, so the stone goes a little darker under it.
            gl_FragColor = vec4(light * reach * 0.8 * uEye, 1.0 - 0.62 * min(bright * reach, 1.0));
          }`,
      }),
    )
    this.mesh.renderOrder = 1
    this.mesh.frustumCulled = false
    this.mesh.onBeforeRender = watchEye
  }
  update(time: number) {
    const { pairs, solvedAt } = this.wall,
      t = time - solvedAt
    let any = 0
    this.wave.value = t < CALM ? 0.8 * ease(BURST + 0.5, BURST + 1.6, t) * (1 - ease(BURST + 1.8, CALM - 0.3, t)) : 0
    pairs.forEach((p, n) => {
      const to = this.places[n],
        level = 1.15 * (stoneLight(this.wall, p, 0, time) - 0.17)
      any = Math.max(any, level)
      to.z = Math.max(0, level)
      if (!p.way) return
      const xs = p.way.map(c => this.middle(c)[0]),
        mean = xs.reduce((a, b) => a + b, 0) / xs.length,
        apart = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length)
      to.x = mean
      to.y = 0.5 + 0.55 * apart
    })
    this.mesh.visible = any > 0.01 || this.wave.value > 0.01
  }
}
