import * as THREE from 'three'
import type { Beam } from '../../core/models.ts'
import type { Site } from '../../core/terrain/sites.ts'

/** Sheets of light across a beam each way, and specks of dust in it. */
const SHEETS = 8,
  MOTES = 70
const FADE = /* glsl */ `
  /** Soft at the sides, and at both ends. */
  float inside(vec3 at) {
    vec2 side = smoothstep(0.0, 0.2, at.xy) * smoothstep(0.0, 0.2, 1.0 - at.xy);
    return side.x * side.y * smoothstep(0.0, 0.05, at.z) * smoothstep(0.0, 0.6, 1.0 - at.z);
  }`

/** One beam as a block of thin sheets that lie along the sun's way. `at` runs from 0 to 1 across, across and along. */
function sheets([x0, x1, y, z0, z1, long]: Beam, down: THREE.Vector3) {
  const at: number[] = [],
    across: number[] = [],
    position: number[] = [],
    index: number[] = []
  for (const way of [0, 1])
    for (let n = 0; n < SHEETS; n++) {
      const k = (n + 0.5) / SHEETS,
        first = at.length / 3
      for (const [a, t] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        const u = way ? k : a,
          v = way ? a : k
        at.push(u, v, t)
        across.push(way ? 1 : 0, way ? 0 : 1)
        position.push(
          x0 + (x1 - x0) * u + down.x * long * t,
          y + down.y * long * t,
          z0 + (z1 - z0) * v + down.z * long * t,
        )
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('across', new THREE.Float32BufferAttribute(across, 2))
  g.setIndex(index)
  return g
}
function motes([x0, x1, y, z0, z1, long]: Beam) {
  const g = new THREE.BufferGeometry(),
    seed = (n: number) => (n * 0.618034) % 1,
    at = Array.from({ length: MOTES }, (_, n) => [seed(n + 0.3), seed(n * 7 + 0.1), seed(n * 13 + 0.7)]).flat()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  return { g, from: new THREE.Vector3(x0, y, z0), size: new THREE.Vector3(x1 - x0, long, z1 - z0) }
}

/** Sunlight seen in the dusty air under the openings in a landmark's roof. It is still: only the dust drifts. */
export class Shafts {
  private readonly groups: { site: Site; group: THREE.Group }[] = []
  private readonly time = { value: 0 }
  constructor(
    scene: THREE.Scene,
    detail: THREE.Texture,
    color: THREE.Color,
    sun: THREE.Vector3,
    sites: { site: Site; beams: Beam[]; dust?: number }[],
  ) {
    for (const { site, beams, dust = 1 } of sites) {
      const group = new THREE.Group(),
        down = sun
          .clone()
          .negate()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), -site.yaw),
        shared = {
          uTime: this.time,
          uColor: { value: color.clone().multiplyScalar(dust) },
          uDetail: { value: detail },
        },
        look = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }
      for (const beam of beams) {
        const haze = new THREE.ShaderMaterial({
          ...look,
          name: 'shaft',
          uniforms: shared,
          vertexShader: `attribute vec3 at; attribute vec2 across; varying vec3 vAt, vHere, vN; varying vec2 vAcross;
            void main() {
              vAt = at; vAcross = across; vHere = (modelMatrix * vec4(position, 1.0)).xyz;
              vec3 along = ${`vec3(${down.toArray().map(v => v.toFixed(5))})`};
              vN = normalize(mat3(modelMatrix) * cross(along, vec3(across.y, 0.0, across.x)));
              gl_Position = projectionMatrix * viewMatrix * vec4(vHere, 1.0);
            }`,
          fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform sampler2D uDetail;
            varying vec3 vAt, vHere, vN; varying vec2 vAcross; ${FADE}
            void main() {
              vec3 look = vHere - cameraPosition; float far = length(look), face = dot(look / far, normalize(vN));
              // Seen along a sheet there is nothing, and the sheets that lie the other way take over.
              float dust = texture2D(uDetail, vHere.xy * 0.021 + vec2(uTime * 0.0021, uTime * 0.0013)).z
                + texture2D(uDetail, vHere.zy * 0.034 - vec2(uTime * 0.0017, 0.0)).z;
              float light = inside(vAt) * face * face * smoothstep(0.4, 2.5, far) * (0.35 + 0.65 * dust);
              gl_FragColor = vec4(uColor * light * ${(0.55 / SHEETS).toFixed(5)}, 1.0);
            }`,
        })
        const { g, from, size } = motes(beam),
          dust = new THREE.ShaderMaterial({
            ...look,
            name: 'motes',
            uniforms: { ...shared, uFrom: { value: from }, uSize: { value: size }, uDown: { value: down } },
            vertexShader: `uniform float uTime; uniform vec3 uFrom, uSize, uDown; varying float vLight; ${FADE}
              void main() {
                vec3 at = position; float n = position.x * 37.0;
                at.xy = fract(at.xy + vec2(sin(uTime * 0.11 + n), cos(uTime * 0.09 + n * 1.7)) * 0.06 + uTime * 0.004);
                at.z = fract(at.z + uTime * 0.0035);
                vec4 v = viewMatrix * modelMatrix * vec4(uFrom + vec3(at.x * uSize.x, 0.0, at.y * uSize.z) + uDown * at.z * uSize.y, 1.0);
                vLight = inside(at) * (0.6 + 0.4 * sin(uTime * 0.7 + n * 3.0)) * smoothstep(0.5, 1.5, -v.z);
                gl_Position = projectionMatrix * v;
                gl_PointSize = clamp(26.0 / -v.z, 1.5, 6.0);
              }`,
            fragmentShader: `uniform vec3 uColor; varying float vLight;
              void main() { gl_FragColor = vec4(uColor * vLight * 0.5 * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }`,
          })
        const block = new THREE.Mesh(sheets(beam, down), haze),
          specks = new THREE.Points(g, dust)
        for (const o of [block, specks]) {
          o.layers.set(4)
          o.frustumCulled = false
          group.add(o)
        }
      }
      group.position.set(site.x, site.y, site.z)
      group.rotation.y = site.yaw
      group.visible = false
      scene.add(group)
      this.groups.push({ site, group })
    }
  }
  update(time: number, eye: THREE.Vector3) {
    this.time.value = time
    for (const { site, group } of this.groups) group.visible = Math.hypot(site.x - eye.x, site.z - eye.z) < 70
  }
}
