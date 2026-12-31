import * as THREE from 'three'
import { COLORS } from '../../../core/catalog.ts'
import type { Pair } from '../../../core/solving.ts'
import { eye, watchEye } from '../pairs/look.ts'
import { pourLight } from './timing.ts'

/** One sign: whose number it shows, and where it is in the board's own measures, with its face to the last of these. */
export interface Sign {
  pair: Pair
  at: THREE.Vector3
  across: THREE.Vector3
  up: THREE.Vector3
  /** The length of its side, in meters. */
  size: number
}
/**
 * Which of nine places hold a pip for each number, from the top left along the rows. They are those of dice, so that a
 * number reads the same from every side of a floor: a numeral would not, and a 6 would be a 9 from the far side.
 */
const PLACES = [0, 16, 257, 273, 325, 341, 365, 381, 495, 511]

/** The number of every crucible, as pips: pale on a dark plate with a rim of the mold's color. They are told apart by their count, and not by any color. */
export class Pips {
  readonly mesh: THREE.InstancedMesh
  private readonly signs: Sign[]
  private readonly lit: THREE.InstancedBufferAttribute

  constructor(signs: Sign[]) {
    const n = signs.length,
      g = new THREE.PlaneGeometry(1, 1),
      each = (list: number[], size: number) => new THREE.InstancedBufferAttribute(new Float32Array(list), size),
      own = new THREE.Color()
    this.signs = signs
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute(
      'count',
      each(
        signs.map(s => s.pair.count ?? 0),
        1,
      ),
    )
    g.setAttribute(
      'hue',
      each(
        signs.flatMap(s => own.set(COLORS[s.pair.color].hex).toArray()),
        3,
      ),
    )
    g.setAttribute('lit', this.lit)
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        name: 'mold-pips',
        transparent: true,
        depthWrite: false,
        uniforms: { uEye: eye },
        vertexShader: `attribute float count, lit; attribute vec3 hue; varying vec2 vAt; varying vec3 vHue; varying float vLit; varying float vCount;
          void main() { vAt = position.xy * 2.0; vHue = hue; vLit = lit; vCount = count; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uEye; varying vec2 vAt; varying vec3 vHue; varying float vLit; varying float vCount;
          const int PLACES[10] = int[10](${PLACES.join(', ')});
          void main() {
            // A plate with round corners. Its edge is at 0, and inside it is below that.
            vec2 q = abs(vAt) - 0.78; float plate = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.18;
            float cover = smoothstep(0.02, -0.02, plate); if (cover < 0.01) discard;
            int places = PLACES[clamp(int(vCount + 0.5), 0, 9)]; float d = 9.0;
            for (int i = 0; i < 9; i++)
              if (((places >> i) & 1) == 1) d = min(d, length(vAt - vec2(float(i % 3) - 1.0, 1.0 - float(i / 3)) * 0.5) - 0.175);
            float soft = max(fwidth(d), 0.012), pip = smoothstep(soft, -soft, d), rim = smoothstep(0.045, 0.02, abs(plate + 0.075));
            const vec3 pale = vec3(1.0, 0.93, 0.78);
            // Poured, the pips shine and throw a little of their light on the plate.
            vec3 c = vec3(0.012, 0.011, 0.01) + vHue * rim * 0.42 + pale * vLit * 0.1 * exp(-max(d, 0.0) * 9.0);
            c = mix(c, pale * (0.72 + 0.55 * vLit), pip);
            gl_FragColor = vec4(c * uEye, cover * 0.95);
          }`,
      }),
      n,
    )
    const m = new THREE.Matrix4()
    signs.forEach((s, i) => {
      const face = s.across.clone().cross(s.up)
      m.makeBasis(s.across, s.up, face)
        .scale(new THREE.Vector3(s.size, s.size, 1))
        .setPosition(s.at)
      this.mesh.setMatrixAt(i, m)
    })
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.onBeforeRender = watchEye
  }
  update(time: number) {
    this.signs.forEach(({ pair }, i) => this.lit.setX(i, pair.way ? Math.min(1, pourLight(time - pair.since, 0)) : 0))
    this.lit.needsUpdate = true
  }
}
