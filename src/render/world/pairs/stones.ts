import * as THREE from 'three'
import { signsOf, type PairsSpec } from '../../../core/puzzles/pairs.ts'
import type { Pair, Progress } from '../../../core/solving.ts'
import { patch, plastic } from '../../shaders.ts'
import { eye, falling, lightOf, watchEye } from './look.ts'
import { SIGNED } from './signs.ts'
import { raysOf, stoneLight } from './timing.ts'

/** How far the rays of a stone reach over the wall around it, in cells from its middle. */
const REACH = 1.55
type Middle = (cell: number) => [number, number]

/** Turned on a lathe, with its foot at 0 and its top toward the room. */
function turned(points: [r: number, z: number][], round: number) {
  const g = new THREE.LatheGeometry(
    points.map(([r, z]) => new THREE.Vector2(r, z)),
    round,
  ).rotateX(Math.PI / 2)
  // Pieces keep how shaded a corner is in their color. Nothing here is.
  g.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3),
  )
  return g
}
/** A smooth jewel, a quarter flatter than half a ball. */
const jewel = (r: number) =>
  turned(
    Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * (Math.PI / 2)
      return [Math.max(0.0001, r * Math.cos(a)), 0.02 + r * 0.6 * Math.sin(a)]
    }),
    32,
  )
/** The gold ring it is set in, with a step on the outside. */
const setting = (r: number) =>
  turned(
    [
      [r * 1.42, 0],
      [r * 1.42, 0.022],
      [r * 1.38, 0.028],
      [r * 1.22, 0.028],
      [r * 1.2, 0.05],
      [r * 1.15, 0.064],
      [r * 1.06, 0.064],
      [r * 1.0, 0.05],
      [r * 0.97, 0.02],
    ],
    32,
  )

/** The stones of one wall: the light around each, and a jewel on it where its piece has no glow of its own. */
export class Stones {
  readonly meshes: THREE.Mesh[] = []
  readonly materials: THREE.Material[] = []
  private readonly wall: Progress
  private readonly each: { pair: Pair; end: 0 | 1 }[]
  private readonly lit: THREE.InstancedBufferAttribute

  constructor(
    wall: Progress,
    side: number,
    middle: Middle,
    foot: number,
    heart: number | undefined,
    detail: THREE.Texture,
  ) {
    this.wall = wall
    this.each = wall.pairs.flatMap(pair => ([0, 1] as const).map(end => ({ pair, end })))
    const n = this.each.length
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)
    const hues = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    this.each.forEach(({ pair }, i) => lightOf(pair.color).toArray(hues.array, i * 3))
    // Just over the top of the jewel, whoever made it.
    this.lights(side, middle, foot, heart ? 0.024 + heart * 0.6 : 0.002, hues)
    if (heart) this.jewels(heart, middle, foot, hues, detail)
  }
  /** The light on and around each, the rays it throws as it catches, and the sign in its heart. */
  private lights(side: number, middle: Middle, foot: number, high: number, hues: THREE.InstancedBufferAttribute) {
    const half = side * REACH,
      flat = new THREE.PlaneGeometry(2 * half, 2 * half),
      g = new THREE.InstancedBufferGeometry(),
      signs = signsOf(this.wall.spec as PairsSpec),
      each = (list: number[], size: number) => new THREE.InstancedBufferAttribute(new Float32Array(list), size)
    g.index = flat.index
    g.setAttribute('position', flat.attributes.position)
    g.setAttribute(
      'cell',
      each(
        this.each.flatMap(({ pair, end }) => [...middle(pair.ends[end]), foot + high]),
        3,
      ),
    )
    g.setAttribute('hue', hues)
    g.setAttribute('lit', this.lit)
    g.setAttribute(
      'sign',
      each(
        this.each.map(({ pair }) => signs[pair.n]),
        1,
      ),
    )
    g.instanceCount = this.each.length
    const m = new THREE.Mesh(
      g,
      falling({
        name: 'stone-light',
        uniforms: { uEye: eye },
        vertexShader: `attribute vec3 cell, hue; attribute vec2 lit; attribute float sign; varying vec2 vAt, vLit; varying vec3 vHue; varying float vSign;
          void main() { vAt = position.xy; vHue = hue; vLit = lit; vSign = sign; gl_Position = projectionMatrix * modelViewMatrix * vec4(cell + position, 1.0); }`,
        fragmentShader: `uniform float uEye; varying vec2 vAt, vLit; varying vec3 vHue; varying float vSign;
          ${SIGNED}
          void main() {
            float r = length(vAt), lit = vLit.x, k = vLit.y; if (r > ${half.toFixed(4)}) discard;
            const vec3 warm = vec3(1.0, 0.9, 0.72);
            // The jewel is lit through. Its gold bezel only shines, and stays gold.
            float gem = smoothstep(0.212, 0.185, r), spill = smoothstep(0.24, 0.3, r) * exp(-(r - 0.24) / 0.16);
            vec3 light = vHue * lit * (gem * 0.2 + spill * 0.045);
            float lift = 1.0 + lit * (gem * 0.9 + (1.0 - gem) * 0.22 * exp(-max(r - 0.21, 0.0) / 0.12));
            if (k >= 0.0) {
              // Eight long rays and eight short ones run out from it and are gone.
              float a = atan(vAt.y, vAt.x), grown = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k), far = 0.26 + 0.68 * grown;
              float long_ = pow(0.5 + 0.5 * cos(a * 8.0), 9.0) * smoothstep(far, far * 0.25, r), short_ = pow(0.5 - 0.5 * cos(a * 8.0), 12.0) * smoothstep(far * 0.7, far * 0.2, r);
              float left = smoothstep(0.0, 0.1, k) * pow(1.0 - k, 1.5);
              light += mix(vHue, warm, 0.2) * (long_ + 0.7 * short_) * left * smoothstep(0.15, 0.21, r) * 1.2;
              light += vHue * left * 0.14 * exp(-pow((r - far * 0.8) / 0.09, 2.0));
            }
            // The sign is cut into a cabochon in the middle: dark glass of its color, with light coming up through the cut.
            vec2 p = vAt / 0.126; float q = length(p), cover = smoothstep(1.03, 0.95, q);
            if (cover > 0.0) {
              vec2 cut = p * 1.12; float d = signed_(int(vSign + 0.5), cut), soft = max(fwidth(d) * 0.75, 0.015), sign_ = smoothstep(soft, -soft, d);
              vec2 slope = vec2(signed_(int(vSign + 0.5), cut + vec2(0.03, 0.0)) - d, signed_(int(vSign + 0.5), cut + vec2(0.0, 0.03)) - d) / 0.03;
              float lip = smoothstep(0.11, 0.0, abs(d - 0.03)) * dot(slope, vec2(0.45, -0.8));
              float glass = 0.5 + 0.5 * dot(p, vec2(0.35, -0.6)), rim = smoothstep(0.72, 1.0, q), glint = exp(-dot(p - vec2(-0.42, 0.5), p - vec2(-0.42, 0.5)) * 26.0);
              float up = min(lit, 1.3);
              vec3 deep = vHue * mix(vHue, vec3(1.0), 0.25) * ((0.035 + 0.3 * up) * (0.55 + 0.9 * glass) + 0.3 * up * exp(-max(d, 0.0) * 5.0) + rim * (0.05 + 0.25 * up));
              vec3 fire = mix(vHue, warm, 0.16 + 0.54 * min(lit, 1.0)) * (0.24 + 1.4 * up);
              vec3 stone = mix(deep + (0.03 + 0.12 * up) * lip * mix(vHue, warm, 0.5), fire, sign_) + warm * glint * 0.2;
              light = mix(light, stone, cover); lift *= 1.0 - cover;
            }
            gl_FragColor = vec4(light * uEye, lift);
          }`,
      }),
    )
    m.frustumCulled = false
    m.renderOrder = 4
    m.onBeforeRender = watchEye
    this.meshes.push(m)
  }
  private jewels(r: number, middle: Middle, foot: number, hues: THREE.InstancedBufferAttribute, detail: THREE.Texture) {
    const n = this.each.length,
      gem = plastic({ name: 'jewel', detail, roughness: 0.06, wear: 0.15 }),
      gold = plastic({ name: 'jewel-setting', detail, color: 0xffc21c, metalness: 0.25, roughness: 0.27, wear: 0.5 }),
      made = gem.userData.edit as (s: THREE.WebGLProgramParametersWithUniforms) => void
    patch(gem, 'jewel', s => {
      made(s)
      s.uniforms.uEye = eye
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 hue; attribute vec2 lit; varying vec3 vHue; varying float vLit;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHue = hue; vLit = lit.x;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uEye; varying vec3 vHue; varying float vLit;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            // Light gathers at the rim, as in glass.
            float facing = clamp(dot(normalize(vViewPosition), normalize(normal)), 0.0, 1.0);
            totalEmissiveRadiance += uEye * vLit * vHue * (0.42 + 0.75 * pow(1.0 - facing, 2.5));
          }`,
        )
    })
    for (const [m, g] of [
      [gem, jewel(r)],
      [gold, setting(r)],
    ] as const) {
      const mesh = new THREE.InstancedMesh(g, m, n),
        at = new THREE.Matrix4(),
        own = new THREE.Color()
      this.each.forEach(({ pair, end }, i) => {
        mesh.setMatrixAt(i, at.makeTranslation(...middle(pair.ends[end]), foot))
        if (m === gem) mesh.setColorAt(i, own.copy(lightOf(pair.color)).multiplyScalar(0.3))
      })
      if (m === gem) {
        g.setAttribute('hue', hues)
        g.setAttribute('lit', this.lit)
        mesh.onBeforeRender = watchEye
      }
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.meshes.push(mesh)
      this.materials.push(m)
    }
  }
  update(time: number) {
    this.each.forEach(({ pair, end }, i) =>
      this.lit.setXY(i, stoneLight(this.wall, pair, end, time), raysOf(pair, end, time)),
    )
    this.lit.needsUpdate = true
  }
}
