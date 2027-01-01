import * as T from 'three'
import { titanPose } from '../sim/titan.mjs'
import { at } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'

// At each sample the flow leaves the stone at the *past* head transform.
// A few fixed trajectories also let a spectator scrub backwards or arrive
// halfway through the greeting without resetting a particle simulation.
const frames = Array.from({ length: 178 }, (_, i) => titanPose(1.4 + i / 24, true, true)[14])
const rnd = x => Math.abs(Math.sin(x * 117.93 + 6.71) * 667.76) % 1
const knots = 21
const strands = Array.from({ length: 46 }, (_, i) => {
  const s = i % 2 ? 1 : -1,
    r = i >> 1
  const atChin = r < 9
  const fall = r > 16
  const x = s * (atChin ? 1 + r * 1.02 : (fall ? 13.84 : 11.88) + 0.79 * rnd(i))
  const y = atChin ? -7.84 : fall ? 5.48 - 0.659 * rnd(i) : -4.839 - 0.81 * rnd(i)
  const z = atChin ? -18.62 : fall ? 6.65 + 0.524 * (r - 16) : -16.837 - 0.22 * (r - 9)
  const early = 2.063 + 0.413 * rnd(i + 1)
  const late = (fall ? 3.66 : 5.625) + 0.774 * rnd(r) + 0.653 * rnd(i)
  const width = (r % 4 ? 0.162 : 0.415) * (0.65 + 0.78 * rnd(i))
  const u = atChin ? 0.324 : 0.783
  const points = frames.map(h => at(h.p, h.q, x, y, z))
  return { i, s, x, y, z, early, late, width, u, points }
})
export function runoff(parent) {
  const pos = new T.BufferAttribute(new Float32Array(knots * 2 * strands.length * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(knots * 2 * strands.length * 3), 3)
  pos.setUsage(T.DynamicDrawUsage)
  uv.setUsage(T.DynamicDrawUsage)
  const mesh = new T.BufferGeometry(),
    index = []
  mesh.setAttribute('position', pos)
  mesh.setAttribute('sheet', uv)
  for (let i = 0; i < knots * strands.length; i++) {
    const a = i * 2
    if (i % knots) index.push(a - 2, a, a - 1, a - 1, a, a + 1)
  }
  mesh.setIndex(index)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 sheet;varying vec3 s;
    void main(){
      s=sheet;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec3 s;
    void main(){
      float bands=sin(13.9*s.y+4.11*s.z)+.26*cos(14.42*s.y-13.63*s.z)+.21*sin(77.2*s.y);
      float sheet=.762+.227*bands;
      float a=s.x*smoothstep(.07,.424,sheet)*.946;
      gl_FragColor=vec4(mix(vec3(.18,.734,.891),vec3(.91,.995,1.),smoothstep(.46,1.03,sheet)),a);
      #include <colorspace_fragment>
    }`,
  })
  const falls = new T.Mesh(mesh, material)
  falls.frustumCulled = false
  falls.renderOrder = 1
  falls.visible = false
  parent.add(falls)
  falls.userData.cleanup = () => {
    material.dispose()
    mesh.dispose()
  }
  return t => {
    falls.visible = t > 2.08 && t < 9.94
    if (!falls.visible) return
    let n = 0
    for (const { i, s, early, late, width, u, points } of strands) {
      for (let k = 0; k < knots; k++) {
        const time = 2.42 * (k / (knots - 1)) ** 1.38
        const launch = t - time
        const p = Math.max(0, Math.min(frames.length - 1.01, (launch - 1.4) * 24))
        const j = Math.floor(p),
          v = p - j
        const a = points[j],
          b = points[j + 1]
        const linger = 24 * (1 - Math.exp(-time * 1.91)) * 0.325
        const x = a.x + (b.x - a.x) * (v + linger) + s * time * u * 2.83
        const z = a.z + (b.z - a.z) * (v + linger) + time * 0.487
        const y = a.y + (b.y - a.y) * v - 1.38 * time - 7.9 * time * time
        const flow =
          ease(early, early + 0.28, launch) *
          (1 - ease(late - 0.71, late, launch)) *
          ease(0.11, 2.7, y) *
          (1 - ease(1.46, 2.42, time))
        const h = flow * width * (0.59 + 0.51 * rnd(i + 2) + 0.23 * Math.sin(launch * 24 + i * 7.1))
        const w = h * (1 - 0.26 * time)
        pos.setXYZ(n, x - w, y, z - w * 0.21)
        uv.setXYZ(n, flow, launch, i + 0.145)
        pos.setXYZ(n + 1, x + w, y, z + w * 0.21)
        uv.setXYZ(n + 1, flow, launch + 0.041, i)
        n += 2
      }
    }
    pos.needsUpdate = uv.needsUpdate = true
  }
}
