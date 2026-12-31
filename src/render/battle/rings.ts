import * as THREE from 'three'

/** Rings on the ground. There is a fixed number of them, taken anew each frame: begin, a ring for each thing that has one, and end. */
export class Rings {
  readonly meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]
  /** How many are in use this frame. */
  private used = 0

  constructor(count: number, scene: THREE.Scene) {
    // A ring on the ground: its edge, how much of the inside is filled, and how strong it is.
    this.meshes = Array.from({ length: count }, () => {
      const m = new THREE.ShaderMaterial({
        name: 'ring',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -30,
        uniforms: { uC: { value: new THREE.Color() }, uA: { value: 1 }, uF: { value: 0 }, uW: { value: 0.1 } },
        vertexShader:
          'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 uC; uniform float uA, uF, uW; varying vec2 vP; void main() { float r = length(vP); float a = smoothstep(1.0, 0.97, r) * (smoothstep(1.0 - uW, 1.0, r) * 0.9 + uF * (0.4 + 0.6 * r)); if (a < 0.01) discard; gl_FragColor = vec4(uC * 1.5, a * uA); }',
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m)
      mesh.visible = false
      mesh.renderOrder = 4
      scene.add(mesh)
      return mesh
    })
  }
  begin() {
    this.used = 0
  }
  /** `a` is how strong it is, `fill` how much of the inside is filled, and `width` that of its edge. */
  ring(at: THREE.Vector3, r: number, c: THREE.Color, a: number, fill: number, width = 0.1) {
    const o = this.meshes[this.used++]
    if (!o) return
    o.visible = true
    o.position.set(at.x, at.y + 0.16, at.z)
    o.scale.setScalar(r)
    const u = o.material.uniforms
    u.uC.value.copy(c)
    u.uA.value = a
    u.uF.value = fill
    u.uW.value = width
  }
  end() {
    for (let i = this.used; i < this.meshes.length; i++) this.meshes[i].visible = false
  }
}
