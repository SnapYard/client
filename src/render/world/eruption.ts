import * as THREE from 'three'
import { hash, smooth } from '../../core/noise.ts'

const item = new THREE.Object3D(),
  color = new THREE.Color()
const ash = new THREE.Color(0x68566b),
  light = new THREE.Color(0xc8c2c7),
  fire = new THREE.Color(0xff6a18)
const white = new THREE.Color(0xecffff),
  spray = new THREE.Color(0x6edadf)
const group = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
  const cloud = new THREE.InstancedMesh(geo, m, n)
  cloud.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  cloud.frustumCulled = false
  return cloud
}
function put(cloud: THREE.InstancedMesh, i: number, c: THREE.Color) {
  item.updateMatrix()
  cloud.setMatrixAt(i, item.matrix)
  cloud.setColorAt(i, c)
}
function fresh(...meshes: THREE.InstancedMesh[]) {
  for (const m of meshes) {
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
}
/** A short spring feeds several channels at different speeds over the basalt lip.
 * One mesh carries the pool, lip and falls. UV.y follows time of flight. */
function falls(t: number, x: number) {
  const reach = 4.82 + 0.46 * Math.sin(x * 2.11) + 0.26 * Math.cos(x * 4.52)
  const source = 0.86 + 0.27 * Math.sin(x * 1.74) + 0.15 * Math.cos(x * 3.44)
  const y = 16.43 + Math.cos(x * 2.8) * 0.072 - 16.68 * Math.max(0, t) ** 2
  return [y, source - reach * t]
}

function curtain(texture: THREE.Texture, time: { value: number }) {
  const g = new THREE.PlaneGeometry(9, 1, 72, 44),
    p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    const u = 1 - uv.getY(i),
      t = u < 0.25 ? (u - 0.25) * 6.4 : (u - 0.25) / 0.75
    const x = p.getX(i)
    const [y, z] = falls(t, x)
    const width = 1 + 0.12 * Math.max(0, t) + 0.1 * Math.sin(z * 1.7) * Math.max(0, -t)
    p.setXYZ(i, x * width, y, t < 0 ? 0.86 - 4.77 * t + (z - 0.86 + 4.77 * t) * Math.max(0, 1 + t) : z)
    uv.setY(i, 1 - t)
  }
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uRipples: { value: texture } },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 v;
      uniform float uTime;
      void main(){
        v=uv;
        vec3 p=position;
        float d=.096*sin(uv.x*49.+uv.y*6.+uTime*3.);
        p.z+=d; p.y+=d*.46;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 v;
      uniform sampler2D uRipples;
      uniform float uTime;
      void main(){
        float down=1.-v.y;
        vec2 u=vec2(v.x,v.y+.544*uTime);
        vec3 grain=texture2D(uRipples,u*vec2(.37,.081)).xyz-.5;
        vec3 flow=texture2D(uRipples,u*vec2(.094,.042)+.023*grain.xy).xyz-.5;
        float x=v.x+grain.r*.032+flow.g*.046;
        float cliff=sin(x*19.+2.)+sin(x*38.)*.41+sin(x*77.)*.32;
        float foam=.48*flow.b+.32*grain.b;
        float lip=1.-smoothstep(.015,.27,abs(down-.06+foam*.4));
        float bottom=1.-smoothstep(.01,.22,v.y+foam*.59+.048*cliff);
        float bank=1.-smoothstep(-.03,.064,min(x,1.-x)+foam*.18);
        float crease=1.-smoothstep(.006,.021,min(abs(x-.29),abs(x-.77)));
        if(down>.06 && (bank>.82||crease+foam*2.1>1.08))discard;
        float ripple=smoothstep(.07,.24,foam+.068*cliff);
        float spray=max(max(lip*.58,bottom),max(.86*bank,crease*.61));
        float depth=.5+.28*cliff+.85*flow.b;
        vec3 blue=mix(vec3(.003,.11,.26),vec3(.011,.558,.71),clamp(depth,.0,1.));
        vec3 c=mix(blue,vec3(.98,1.28,1.52),clamp(spray+ripple*.86,0.,1.));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(g, m)
}

/** Discrete toys in motion, with no screen shake. The plume remains visible across the strait. */
export class Eruption {
  private vent = new THREE.Group()
  private river = new THREE.Group()
  private time = { value: 0 }
  private clouds = group(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 74)
  private spatter = group(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 86)
  private mist = group(new THREE.DodecahedronGeometry(1), new THREE.MeshBasicMaterial(), 109)
  private drops = group(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 76)

  private readonly smokes: boolean
  private readonly pours: boolean
  /** A crater to smoke, a waterfall to pour, or both. */
  constructor(
    scene: THREE.Scene,
    texture: THREE.Texture,
    peak?: { x: number; y: number; z: number },
    falls?: { x: number; z: number },
  ) {
    this.smokes = !!peak
    this.pours = !!falls
    if (peak) {
      this.vent.position.set(peak.x, peak.y, peak.z)
      this.vent.add(this.clouds, this.spatter)
      scene.add(this.vent)
    }
    if (falls) {
      this.river.position.set(falls.x, 0, falls.z)
      this.river.add(curtain(texture, this.time), this.mist, this.drops)
      scene.add(this.river)
    }
  }
  update(t: number, eye: THREE.Vector3) {
    this.time.value = t
    this.vent.visible = this.smokes && eye.distanceTo(this.vent.position) < 845
    this.river.visible = this.pours && eye.distanceTo(this.river.position) < 287
    if (this.vent.visible) this.smoke(t)
    if (this.river.visible) this.cascade(t)
  }
  private smoke(t: number) {
    const period = 13
    for (let i = 0; i < this.clouds.count; i++) {
      const u = (t * (0.042 + 0.018 * hash(i, 12)) + hash(96, i)) % 1
      const a = t * 0.32 + i * 2.43
      const r = (1.89 + u * 9.5) * hash(i, 1),
        w = 1.4 + u * 4.81
      const width = w * (0.68 + hash(i, 19) * 0.75) * (1 - smooth(0.69, 1, u)) * smooth(0, 0.062, u)
      item.position.set(
        2 + u * u * 31 + r * Math.cos(a),
        -1.04 + u * 53.5,
        u * 6.8 + r * Math.sin(a) + Math.sin(t * 0.36 + u * 5) * u * 4,
      )
      item.rotation.set(i + u * 1.46, u * 1.75, i * 0.79 + u * 1.6)
      item.scale.set(width * 1.36, width, width * 1.22)
      color.copy(ash).lerp(light, Math.min(1, 0.96 * u * u + hash(i, 17) * 0.11))
      color.lerp(fire, (1 - smooth(0.05, 0.27, u)) * 0.66)
      put(this.clouds, i, color)
    }
    for (let i = 0; i < this.spatter.count; i++) {
      const slow = i < 41
      // A brief taller fountain every thirteen seconds, above a constantly boiling core.
      const u = slow ? ((t + hash(i, 15) * 1.08) % period) / 4.17 : (t * (0.63 + hash(i, 45) * 0.49) + hash(i, 7)) % 1
      const a = i * 2.417,
        r = (1.18 + u * (slow ? 18 : 6)) * (0.47 + 0.57 * hash(i, 10))
      const size = (slow ? 0.81 : 0.441) * (0.34 + hash(i, 47)) * (1 - smooth(0.67, 0.987, u))
      const h = (slow ? 13 : 3.1) * (1 + hash(i, 61) * 1.17)
      item.position.set(r * Math.cos(a), -0.94 + 4 * u * Math.max(0, 1 - u) * h, r * Math.sin(a))
      item.rotation.set(i + u * 5, a, t)
      item.scale.set(size, size * 1.42, size)
      color
        .copy(fire)
        .lerp(white, 0.33 * hash(i, 8))
        .multiplyScalar(3.4)
      put(this.spatter, i, color)
    }
    fresh(this.clouds, this.spatter)
  }

  private cascade(t: number) {
    for (let i = 0; i < this.mist.count; i++) {
      const jet = i > 59,
        u = (t * (jet ? 0.81 : 1.65) + hash(i, 1)) % 1
      const x = hash(i, 5) * 9.8 - 4.9,
        z = hash(i, 99)
      const r = (jet ? 0.107 : 0.55) * (0.64 + hash(i, 91)) * Math.sin(u * Math.PI)
      item.position.set(x, 0.21 + 4 * u * (1 - u) * (jet ? z * 2.3 : 0.59), -3.65 - z * 1.2 - u * (jet ? 2.4 : 1.4))
      item.rotation.set(i, t + i, u)
      item.scale.set(r, r, r)
      color.copy(spray).lerp(white, hash(i, 4) * 0.79 + 0.21)
      put(this.mist, i, color)
    }
    for (let i = 0; i < this.drops.count; i++) {
      const u = (t * (0.491 + hash(i, 9) * 0.173) + hash(i, 8)) % 1
      const x = (hash(i, 20) - 0.5) * 8.9
      const [y, z] = falls(u, x)
      item.position.set(x * (1 + 0.12 * u), y, z - 0.09 - hash(i, 12) * 0.52 * u)
      item.rotation.set(Math.atan2(4.78, Math.max(0.01, u * 33.2)), 0, 0)
      item.scale.set(0.03 + hash(i, 7) * 0.107, (0.32 + hash(i, 5) * 1.1) * (0.12 + u), 0.068)
      color.copy(white).lerp(spray, hash(7, i) * 0.63)
      put(this.drops, i, color)
    }
    fresh(this.mist, this.drops)
  }
}
