import * as THREE from 'three'
import type { Progress } from '../../../core/solving.ts'
import { PLATE } from '../../../core/units.ts'
import { eye, falling, watchEye } from '../pairs/look.ts'
import { lightOfMetal } from './metal.ts'
import type { Pools } from './pool.ts'

const { atan2, cos, exp, hypot } = Math
/** How far beyond the board the light of the crucibles is drawn, in meters, and how finely it is worked out. */
const ROUND = 1.75,
  FINE = 16
/** How far the tops of the pins in the sand stand out from the board, in meters. */
const PINS = 0.052

const ease = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** What falls on the floor beside a crucible: none under its belly, most just outside its rim, in soft bars from the slots around it. */
function fallen(x: number, y: number) {
  const d = hypot(x, y),
    bars = 1 + 0.2 * cos(atan2(y, x) * 24) * ease(0.6, 0.75, d) * exp(-(((d - 0.8) / 0.3) ** 2))
  return (0.25 + 0.75 * ease(0.42, 0.72, d)) * exp(-((Math.max(0, d - 0.66) / 0.52) ** 2)) * ease(ROUND, 1.1, d) * bars
}

/**
 * The light that the crucibles throw on the sand, on the plates and on the floor around the board. They never move, so it is
 * worked out once, into one small picture, and laid over whatever lies on each cell. With it goes the light of the metal in
 * the molds, which falls on what is beside them for as long as they are full.
 */
export class Spill {
  readonly mesh: THREE.Mesh
  private readonly wall: Progress
  private readonly heights: THREE.BufferAttribute
  private readonly pools: Pools
  /** The light of each mold, as bright as it is now. */
  readonly glows: THREE.Color[]
  private readonly hues: THREE.Color[]

  constructor(
    wall: Progress,
    cells: readonly [number, number],
    side: number,
    middle: (cell: number) => [number, number],
    pools: Pools,
  ) {
    const [w, h] = cells,
      low = middle(w * (h - 1)).map(v => v - side / 2),
      high = middle(w - 1).map(v => v + side / 2),
      from = low.map(v => v - ROUND),
      size = high.map((v, i) => v + ROUND - from[i]),
      [across, up] = size.map(v => Math.ceil(v * FINE)),
      data = new Uint16Array(across * up * 4),
      pots = wall.pairs.map(p => ({ at: middle(p.ends[0]), hue: lightOfMetal(p.color).clone() })),
      sum = new THREE.Color()
    for (let j = 0; j < up; j++)
      for (let i = 0; i < across; i++) {
        const x = from[0] + ((i + 0.5) / across) * size[0],
          y = from[1] + ((j + 0.5) / up) * size[1]
        let all = 0
        sum.setRGB(0, 0, 0)
        for (const { at, hue } of pots) {
          const light = fallen(x - at[0], y - at[1])
          all += light
          sum.r += hue.r * light
          sum.g += hue.g * light
          sum.b += hue.b * light
        }
        data.set(
          [sum.r, sum.g, sum.b, all].map(v => THREE.DataUtils.toHalfFloat(v)),
          (j * across + i) * 4,
        )
      }
    const map = new THREE.DataTexture(data, across, up, THREE.RGBAFormat, THREE.HalfFloatType)
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.needsUpdate = true

    const points: number[] = [],
      uv: number[] = [],
      index: number[] = [],
      sheet = (x0: number, y0: number, x1: number, y1: number, z: number) => {
        const n = points.length / 3
        for (const [x, y] of [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ]) {
          points.push(x, y, z)
          uv.push((x - from[0]) / size[0], (y - from[1]) / size[1])
        }
        index.push(n, n + 1, n + 2, n, n + 2, n + 3)
      }
    for (let cell = 0; cell < w * h; cell++) {
      const [x, y] = middle(cell)
      sheet(x - side / 2, y - side / 2, x + side / 2, y + side / 2, 0)
    }
    // Round the board is its frame, and then the floor that it is let into, both level with a plate on the board.
    const top = wall.proud[0] - (wall.over[0] ? 0 : PLATE) + PLATE + 0.004,
      [x0, y0] = from,
      [x1, y1] = [x0 + size[0], y0 + size[1]]
    sheet(x0, y0, x1, low[1], top)
    sheet(x0, high[1], x1, y1, top)
    sheet(x0, low[1], low[0], high[1], top)
    sheet(high[0], low[1], x1, high[1], top)
    this.wall = wall
    this.pools = pools
    this.hues = wall.pairs.map(p => lightOfMetal(p.color).clone())
    this.glows = wall.pairs.map(() => new THREE.Color(0, 0, 0))
    this.heights = new THREE.Float32BufferAttribute(points, 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', this.heights)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    this.mesh = new THREE.Mesh(
      g,
      falling({
        name: 'crucible-light',
        uniforms: { uEye: eye, uLight: { value: map }, uRects: { value: pools.rects }, uGlows: { value: this.glows } },
        vertexShader:
          'varying vec2 vAt, vOn; void main() { vAt = uv; vOn = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uEye; uniform sampler2D uLight; uniform vec4 uRects[${pots.length}]; uniform vec3 uGlows[${pots.length}]; varying vec2 vAt, vOn;
          void main() {
            vec4 light = texture2D(uLight, vAt);
            // Beside a pool: strongest against its brim, and gone within a cell.
            vec3 pool = vec3(0.0);
            for (int k = 0; k < ${pots.length}; k++) {
              float d = length(max(abs(vOn - uRects[k].xy) - uRects[k].zw, 0.0));
              pool += uGlows[k] * exp(-d / 0.24) * smoothstep(1.4, 0.7, d) * (d > 0.0 ? 1.0 : 0.4);
            }
            float much = max(pool.r, max(pool.g, pool.b));
            if (light.a + much < 0.004) discard;
            gl_FragColor = vec4((light.rgb * 0.12 + pool * 0.16) * uEye, 1.0 + light.a * 0.5 + much * 0.9);
          }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.onBeforeRender = watchEye
  }
  /** Lays it on what is built now, and lights what is beside a mold that is full. */
  update() {
    for (let k = 0; k < this.glows.length; k++) this.glows[k].copy(this.hues[k]).multiplyScalar(this.pools.shine[k])
    const { proud, over } = this.wall
    let moved = false
    for (let cell = 0; cell < proud.length; cell++) {
      const z = Math.fround(over[cell] ? proud[cell] + 0.003 : proud[cell] - PLATE + PINS)
      if (this.heights.getZ(cell * 4) === z) continue
      moved = true
      for (let k = 0; k < 4; k++) this.heights.setZ(cell * 4 + k, z)
    }
    if (moved) this.heights.needsUpdate = true
  }
}
