import * as THREE from 'three'
import { beaconsOf } from '../../core/models.ts'
import type { Site } from '../../core/terrain/sites.ts'

/**
 * The glow around a lamp that is meant to be found from far away, by the packs' `beacons`. It takes no haze, and never looks smaller
 * than `LEAST`: so it stands out where the rock under it is only a shade of the sky. It is steady, day and night. All of them are one draw call.
 */
/** Half the width of a glow, in radii of its lamp, and what it is at least, as a part of its distance. */
const WIDE = 5,
  LEAST = 0.034,
  /** Meters within which there is only the lamp itself, and from where on the glow is whole. */
  NEAR = 50,
  WHOLE = 260

export class Beacons {
  readonly mesh?: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  constructor(scene: THREE.Scene, sites: readonly Site[]) {
    const up = new THREE.Vector3(0, 1, 0),
      lamps = sites.flatMap(s =>
        beaconsOf(s.key).flatMap(([x, y, z, radius]) => {
          const at = new THREE.Vector3(x, y, z).multiplyScalar(s.scale).applyAxisAngle(up, s.yaw)
          return [at.x + s.x, at.y + s.y, at.z + s.z, radius * s.scale]
        }),
      )
    if (!lamps.length) return
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(lamps), 4))
    const m = new THREE.ShaderMaterial({
      name: 'beacons',
      transparent: true,
      depthWrite: false,
      // It covers a little of what is behind it as well as shining, or it would be lost against a bright sky.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 aLamp; varying vec2 vAt; varying float vShown;
        void main() {
          vAt = position.xy;
          vec4 p = viewMatrix * vec4(aLamp.xyz, 1.0);
          float far = length(p.xyz), r = max(aLamp.w * ${WIDE.toFixed(1)}, far * ${LEAST});
          vShown = smoothstep(${NEAR.toFixed(1)}, ${WHOLE.toFixed(1)}, far);
          // Drawn before the lamp's own cage and roof, and still behind any rock that hides them.
          p.xyz *= 1.0 - min(0.5, aLamp.w * 4.0 / far);
          p.xy += position.xy * r;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        varying vec2 vAt; varying float vShown;
        void main() {
          float d = length(vAt);
          if (d >= 1.0 || vShown <= 0.0) discard;
          float rim = 1.0 - d, heart = exp(-d * d * 60.0), halo = rim * rim * exp(-d * 1.6);
          vec3 light = vec3(3.4, 2.1, 0.85) * heart + vec3(1.5, 0.68, 0.17) * halo;
          gl_FragColor = vec4(light, min(1.0, heart + 0.85 * halo)) * vShown;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.name = 'beacons'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    scene.add(this.mesh)
  }
}
