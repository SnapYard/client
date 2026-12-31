import * as THREE from 'three'
import type { Figure } from './figure.ts'

type Shader = THREE.WebGLProgramParametersWithUniforms

/** Drawn after the ghosts of pieces, which are at 10 and 11: they show through it. */
const ORDER = 20

/** Only depth, so that a glass figure is one clean outside and not every face within. */
const mask = () =>
  new THREE.MeshBasicMaterial({
    colorWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
/** Next to nothing where it faces you, and a little light at the outline. */
const glass = (strength: { value: number }) =>
  new THREE.ShaderMaterial({
    name: 'figure-veil',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    uniforms: { uStrength: strength },
    vertexShader: `
      #include <common>
      #include <batching_pars_vertex>
      varying vec3 vN, vV;
      void main() {
        #include <batching_vertex>
        mat4 at = modelViewMatrix;
        #ifdef USE_BATCHING
          at = modelViewMatrix * batchingMatrix;
        #endif
        vec4 v = at * vec4(position, 1.0);
        vN = mat3(at) * normal; vV = -v.xyz;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform float uStrength; varying vec3 vN, vV;
      void main() {
        float rim = 1.0 - min(abs(dot(normalize(vN), normalize(vV))), 1.0);
        gl_FragColor = vec4(vec3(0.82, 0.92, 1.0), (0.04 + 0.28 * rim * rim) * uStrength);
      }`,
  })

/**
 * Lets a figure be seen through. More and more of its dots are left out, so nothing of it has to be sorted or blended, and a
 * shape of faint glass comes in its place, which says where it stands. Its shadow stays whole.
 */
export class Veil {
  /** The share of the figure's dots that are drawn. At 1 it looks exactly as it does without this. */
  private readonly drawn = { value: 1 }
  private readonly strength = { value: 0 }
  private readonly materials = [mask(), glass(this.strength)]
  private readonly group = new THREE.Group()
  private readonly figure: Figure
  /** The shapes that the glass was made for, and where each of them is now. */
  private shapes: THREE.BufferGeometry[] = []
  private at: THREE.Matrix4[] = []
  private batches: THREE.BatchedMesh[] = []

  /** Call before the stage adopts the figure's materials. */
  constructor(figure: Figure, scene: THREE.Scene) {
    this.figure = figure
    for (const m of figure.materials) this.thin(m)
    const [cloth] = figure.cape.mesh.children as THREE.Mesh[]
    this.materials.forEach((m, i) => {
      const cape = new THREE.Mesh(cloth.geometry, m)
      cape.frustumCulled = false
      cape.renderOrder = ORDER + i
      this.group.add(cape)
    })
    this.follow()
    this.group.visible = false
    scene.add(this.group)
  }
  private thin(m: THREE.Material) {
    const edit = m.userData.edit as ((s: Shader) => void) | undefined,
      key = m.customProgramCacheKey
    m.userData.edit = (s: Shader) => {
      edit?.(s)
      s.uniforms.uDrawn = this.drawn
      // The dots lie still on the screen, in no pattern that the eye picks out.
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', 'uniform float uDrawn;\n#include <common>')
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (uDrawn < 1.0 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= uDrawn) discard;`,
        )
    }
    m.customProgramCacheKey = () => `veil ${key.call(m)}`
  }
  /** From 0, solid, to 1, only the glass. */
  set(k: number) {
    this.drawn.value = 1 - k
    this.strength.value = k
  }
  /** The share of the figure that is drawn. */
  get share() {
    return this.drawn.value
  }
  /** Once the figure has its pose for this frame. */
  pose() {
    this.group.visible = this.strength.value > 0 && this.figure.root.visible
    if (this.group.visible) this.follow()
  }
  private follow() {
    const { shapes, at } = this
    let n = 0,
      same = true
    this.figure.some((shape, world) => {
      same &&= shapes[n] === shape
      shapes[n] = shape
      at[n++] = world
      return false
    })
    if (!same || n !== shapes.length) {
      shapes.length = at.length = n
      this.make()
    }
    for (const b of this.batches) at.forEach((m, i) => b.setMatrixAt(i, m))
    for (const o of this.group.children)
      if (!(o instanceof THREE.BatchedMesh)) o.visible = this.figure.cape.mesh.visible
  }
  /** Other clothes are other shapes. */
  private make() {
    const all = [...new Set(this.shapes)],
      sum = (of: (g: THREE.BufferGeometry) => number) => all.reduce((n, g) => n + of(g), 0)
    for (const b of this.batches) {
      this.group.remove(b)
      b.dispose()
    }
    this.batches = this.materials.map((m, i) => {
      const b = new THREE.BatchedMesh(
          this.shapes.length,
          sum(g => g.attributes.position.count),
          sum(g => g.index?.count ?? g.attributes.position.count),
          m,
        ),
        ids = new Map(all.map(g => [g, b.addGeometry(g)]))
      for (const g of this.shapes) b.addInstance(ids.get(g)!)
      b.perObjectFrustumCulled = b.sortObjects = b.frustumCulled = false
      b.renderOrder = ORDER + i
      this.group.add(b)
      return b
    })
  }
}
