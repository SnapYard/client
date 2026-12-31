import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { dyeOf, type Look, type SlotId } from '../core/look.ts'
import { BODY } from './body.ts'

/** How many small bricks somebody comes apart into, and how many more hop away from their feet when they are back. */
const PIECES = 150,
  HOPS = 26
/** How many can go or come at the same time, before the oldest gives way. */
const MOST = 6
/** Seconds from the first brick that moves to the last that is gone, and to when the figure itself has gone or is there. */
export const LASTS = 0.82,
  TAKEN = 0.36
const HIPS = BODY.hip[1],
  { waist, neck, crown } = BODY
/** What a figure shows, from its feet up: the slot that has the color, from which height to which in meters, and how much of it there is. */
const BANDS: [slot: SlotId, low: number, high: number, share: number, second?: boolean][] = [
  ['boots', 0, 0.28, 3],
  ['trousers', 0.27, HIPS + 0.09, 4],
  ['trousers', HIPS + 0.05, waist, 1, true],
  ['shirt', waist, neck, 7],
  ['shirt', waist + 0.05, neck - 0.06, 1, true],
  ['gloves', BODY.shoulder[1] - BODY.reach - 0.06, BODY.shoulder[1] - BODY.wrist, 1],
  ['skin', neck, crown - 0.05, 3],
  ['hair', crown - 0.08, crown + 0.1, 2],
]

/** A brick of one stud, a meter wide: few enough corners that a hundred of them cost nothing. */
function brick() {
  const box = new THREE.BoxGeometry(1, 0.8, 1).toNonIndexed(),
    stud = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 8).toNonIndexed().translate(0, 0.5, 0)
  const all = mergeGeometries([box, stud])!
  box.dispose()
  stud.dispose()
  return all
}

// `uWay` is 1 for going up and -1 for coming down, which is the same backwards. Each brick begins on the figure, is drawn in to a narrow
// column, and is quickest at the top. A brick with an `aKind` of 1 hops off the ground instead.
const VERTEX = /* glsl */ `
uniform float uTime, uWay;
attribute vec3 aFrom, aTint;
attribute vec4 aSeed;
attribute float aKind;
varying vec3 vTint;
varying float vLit;
mat3 turned(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y,
    c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y);
}
void main() {
  float t = uWay > 0.0 ? uTime : ${(LASTS - 0.34).toFixed(2)} - uTime;
  float k, size;
  vec3 at;
  if (aKind < 0.5) {
    // The head leaves first and the feet last, so that the column reaches up before the ground lets go of it.
    k = clamp((t - (1.0 - aFrom.y / 1.8) * 0.13 - aSeed.x * 0.09) / (0.24 + aSeed.y * 0.05), 0.0, 1.0);
    float up = k * k * (1.4 + aSeed.z * 1.5), drawn = smoothstep(0.0, 0.75, k), turn = k * k * 3.4 + aSeed.x * 0.5;
    vec2 side = mix(aFrom.xz, normalize(aFrom.xz + 1e-4) * (0.07 + 0.2 * aSeed.y), drawn);
    side = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * side;
    at = vec3(side.x, aFrom.y * (1.0 - 0.12 * drawn) + up, side.y);
    size = smoothstep(0.0, 0.16, k) * (1.0 - smoothstep(0.62, 1.0, k)) * mix(0.052, 0.088, aSeed.w);
  } else {
    k = uWay > 0.0 ? 1.0 : clamp((uTime - 0.34 - aSeed.x * 0.05) / (0.3 + aSeed.y * 0.13), 0.0, 1.0);
    float off = 1.0 - (1.0 - k) * (1.0 - k);
    at = vec3(aFrom.x, 0.04 + 0.9 * (0.4 + aSeed.z) * k * (1.0 - k), aFrom.z) + vec3(aFrom.x, 0.0, aFrom.z) * off * (1.2 + aSeed.w * 2.4);
    size = step(0.001, k) * (1.0 - smoothstep(0.55, 1.0, k)) * mix(0.036, 0.06, aSeed.w);
  }
  mat3 r = turned(vec3(aSeed.x * 6.0, aSeed.y * 6.0, aSeed.z * 6.0) * k);
  vec3 n = r * normal;
  // Lit like a toy on a table: from above and a little from one side, and never dark.
  vLit = 1.05 + 0.75 * max(0.0, dot(n, normalize(vec3(0.45, 0.8, 0.35)))) + 0.15 * n.y;
  vTint = aTint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at + r * position * size, 1.0);
}`
const FRAGMENT = /* glsl */ `
varying vec3 vTint;
varying float vLit;
void main() {
  gl_FragColor = vec4(vTint * vLit, 1.0);
}`

/** One figure's worth of bricks, on its way up or down. */
class Column {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  /** Seconds it has gone on, or null while it is not used. */
  age: number | null = null
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array((PIECES + HOPS) * 3), 3)
  private readonly tint = new THREE.InstancedBufferAttribute(new Float32Array((PIECES + HOPS) * 3), 3)
  private readonly uniforms = { uTime: { value: 0 }, uWay: { value: 1 } }

  constructor(shape: THREE.BufferGeometry, material: THREE.ShaderMaterial) {
    const g = new THREE.InstancedBufferGeometry(),
      n = PIECES + HOPS,
      seed = new Float32Array(n * 4).map(() => Math.random()),
      kind = new Float32Array(n).fill(1, PIECES)
    g.setAttribute('position', shape.getAttribute('position'))
    g.setAttribute('normal', shape.getAttribute('normal'))
    g.setAttribute('aFrom', this.from)
    g.setAttribute('aTint', this.tint)
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
    g.instanceCount = n
    const own = material.clone()
    own.uniforms = this.uniforms
    this.mesh = new THREE.Mesh(g, own)
    this.mesh.frustumCulled = this.mesh.visible = false
  }
  start(at: THREE.Vector3, yaw: number, look: Look, up: boolean) {
    const total = BANDS.reduce((n, b) => n + b[3], 0),
      // What is on the head is seen in place of the hair, and bare hands in place of gloves.
      seen = (slot: SlotId): SlotId =>
        slot === 'hair' && look.head[0] !== 'none'
          ? 'head'
          : slot === 'gloves' && look.gloves[0] === 'bare'
            ? 'skin'
            : slot,
      paints = BANDS.map(([slot, , , , second]) => new THREE.Color(dyeOf(seen(slot), look[seen(slot)], second).hex))
    for (let i = 0; i < PIECES + HOPS; i++) {
      let pick = ((i * 0.618) % 1) * total,
        b = 0
      while (pick >= BANDS[b][3] && b < BANDS.length - 1) pick -= BANDS[b++][3]
      if (BANDS[b][0] === 'hair' && look.hair[0] === 'none' && look.head[0] === 'none') b--
      const [slot, low, high] = BANDS[b],
        a = Math.random() * Math.PI * 2,
        // As wide as the body is there, and flatter from front to back.
        wide = slot === 'shirt' || slot === 'gloves' ? 0.33 : slot === 'skin' && high > 1 ? 0.21 : 0.24
      this.from.setXYZ(
        i,
        Math.cos(a) * wide,
        low + Math.random() * (high - low),
        Math.sin(a) * wide * (i < PIECES ? 0.7 : 1),
      )
      const c = paints[b]
      this.tint.setXYZ(i, c.r, c.g, c.b)
    }
    this.from.needsUpdate = this.tint.needsUpdate = true
    this.mesh.position.copy(at)
    this.mesh.rotation.y = yaw
    this.uniforms.uWay.value = up ? 1 : -1
    this.show(0)
  }
  show(age: number | null) {
    this.age = age
    this.mesh.visible = age !== null
    if (age !== null) this.uniforms.uTime.value = age
  }
}

/**
 * Somebody who goes back to the start comes apart into small bricks of their own colors, which rise in a column and are gone; and at the
 * start they come down and are the figure again. The graphics card moves every brick, and nothing is drawn while nobody goes.
 */
export class Columns {
  private readonly all: Column[] = []
  constructor(scene: THREE.Scene) {
    const shape = brick(),
      material = new THREE.ShaderMaterial({ name: 'homeward', vertexShader: VERTEX, fragmentShader: FRAGMENT })
    for (let i = 0; i < MOST; i++) {
      const c = new Column(shape, material)
      this.all.push(c)
      scene.add(c.mesh)
    }
  }
  /** Shown once, far below the ground, while the game starts, so that nothing is made ready in the middle of play. */
  warm(on: boolean) {
    for (const c of this.all) {
      c.mesh.position.y = -999
      c.show(on ? 0 : null)
    }
  }
  /** From somebody's feet up, or down to them. */
  start(at: THREE.Vector3, yaw: number, look: Look, up: boolean) {
    const free = this.all.find(c => c.age === null) ?? this.all.reduce((a, b) => (a.age! > b.age! ? a : b))
    free.start(at, yaw, look, up)
  }
  update(dt: number) {
    for (const c of this.all) if (c.age !== null) c.show(c.age + dt > LASTS ? null : c.age + dt)
  }
}

/** How a body is drawn into its column: `k` is from 0, all there, to 1, gone. It grows thin and a little taller, leaves the ground, and is small before it is gone. */
export function drawIn(body: THREE.Object3D, k: number) {
  const thin = 1 - 0.9 * k * k,
    late = THREE.MathUtils.smoothstep(k, 0.4, 1),
    tall = 1 + 0.16 * Math.sin(k * Math.PI) - 0.86 * late
  body.scale.set(thin, tall, thin)
  // It shrinks toward its middle and not its feet.
  body.position.y += 0.8 * k * k + 0.9 * 0.86 * late
}
/** How it settles once it is back: a small give at the knees, over in a moment. `t` is in seconds. */
export function settle(body: THREE.Object3D, t: number) {
  const give = 0.09 * Math.exp(-13 * t) * Math.sin(t * 26)
  body.scale.set(1 + give * 0.6, 1 - give, 1 + give * 0.6)
}
