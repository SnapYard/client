import * as THREE from 'three'
import { NO_ROOFS, type Roof } from '../../core/calm.ts'
import { hash, smooth } from '../../core/noise.ts'
import type { Sim } from '../../core/sim.ts'
import type { Machine } from '../../core/vehicle.ts'
import { STUD } from '../../core/units.ts'
import { waterHeight } from '../../core/water.ts'
import { shaded, unlit } from './roofs.ts'

const SECTIONS = 76,
  WIDTH = 16,
  STEP = 0.045,
  TRAILS = 8,
  FOAM = 900,
  /** A ship's wake lasts this many times longer than a boat's, and her bow wave stands this high, in meters. */
  LASTING = 2,
  CREST = 0.52
/** Where the wave of an ordinary boat starts ahead of its helm, half its breadth, and how far aft its screw is. */
const BOAT = { ahead: 1.3, wide: 1.34, long: 4.05 }
const hullPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }
const at = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  bow = new THREE.Vector3(),
  acorn = new THREE.Object3D()
const pos = { pos: at, quat: q }
interface Mark {
  x: number
  z: number
  dx: number
  dz: number
  t: number
  power: number
  /** Half the breadth of the hull, and how far aft of the mark its screws are. */
  wide: number
  long: number
  /** Whether it is a ship's, which pushes more water aside. */
  ship: boolean
}
interface History {
  points: Mark[]
  head: Mark
}

/** Seconds that the track of a boat stays on the water. */
const lasts = (p: Mark) => STEP * SECTIONS * (p.ship ? LASTING : 1)

/** The boat leaves its track in world space. The width of each strip grows with
 * age, while the vertices follow the same current swells as the hull. */
export class Wake {
  private traces = new Map<number, History>()
  private stream = new THREE.BufferGeometry()
  private vertex = new THREE.BufferAttribute(new Float32Array(TRAILS * SECTIONS * (WIDTH + 1) * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  )
  private param = new THREE.BufferAttribute(new Float32Array(this.vertex.count * 4), 4).setUsage(THREE.DynamicDrawUsage)
  private foam: THREE.InstancedMesh
  private time = { value: 0 }
  private count = 0
  private roofs: readonly Roof[] = NO_ROOFS
  private drops = 0

  constructor(scene: THREE.Scene, texture: THREE.Texture, roofs: readonly Roof[] = NO_ROOFS) {
    this.stream.setAttribute('position', this.vertex)
    this.stream.setAttribute('mark', this.param)
    const indices: number[] = []
    for (let n = 0; n < TRAILS; n++)
      for (let j = 0; j < SECTIONS - 1; j++)
        for (let i = 0; i < WIDTH; i++) {
          const k = (n * SECTIONS + j) * (WIDTH + 1) + i,
            b = k + WIDTH + 1
          indices.push(k, k + 1, b, b, k + 1, b + 1)
        }
    this.stream.setIndex(indices)
    const shader = new THREE.ShaderMaterial({
      uniforms: { uRipple: { value: texture }, uTime: this.time },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
      vertexShader: `
        attribute vec4 mark; varying vec4 vMark;varying vec2 vXY;
        void main(){vMark=mark; vXY=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        varying vec4 vMark;varying vec2 vXY;
        uniform sampler2D uRipple;uniform float uTime;
        void main(){
          float age=vMark.y;
          vec3 a=texture2D(uRipple,vXY*.086+uTime*.013).xyz-.5;
          float grit=texture2D(uRipple,vXY.yx*.34-uTime*.08+a.xy*.04).z-.5;
          float u=abs(vMark.x)+a.z*.172+grit*.061;
          float outer=1.-smoothstep(.015,.18+age*.06,abs(u-.79));
          float inner=(1.-smoothstep(.025,.27,abs(u-.6)))*.52;
          float froth=(1.-smoothstep(.12,.68,u))*(1.-smoothstep(.13,.86,age));
          float bubbles=smoothstep(-.22,.17,grit*.64+a.z+.12);
          float edge=clamp(outer+inner+froth*.83,0.,1.);
          float fade=smoothstep(.0,.06,age)*(1.-smoothstep(.21,1.,age))*vMark.z;
          float shine=bubbles*.87+.28;
          vec3 col=mix(vec3(.046,.68,.71),vec3(.95,1.12,1.24),smoothstep(.18,1.,shine*edge+.15));
          float solid=fade*edge*shine*(1.-smoothstep(.93,1.,abs(vMark.x)));
          // The wave that a ship pushes up is water all the way down, and not only the foam on it.
          float body=smoothstep(.02,.16,vMark.w)*.93;
          if(body>solid){ col=mix(vec3(.012,.13,.19)*(1.+a.z),col,solid/body); solid=body; }
          ${
            roofs.length
              ? `// Foam is as white as the light on it, and indoors that is little and warm.
          float in_=${shaded(roofs, 'vXY.x', 'vXY.y')}, day=1.-${unlit(roofs, 'vXY.x', 'vXY.y')};
          col=mix(col,dot(col,vec3(.3333))*mix(vec3(.13,.1,.085),vec3(.3,.4,.44),day*day),in_); solid*=1.-.35*in_;`
              : ''
          }
          gl_FragColor=vec4(col,solid);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const mesh = new THREE.Mesh(this.stream, shader)
    mesh.renderOrder = 3
    mesh.frustumCulled = false
    scene.add(mesh)
    this.foam = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshBasicMaterial({ color: 0xc6faff, transparent: true, opacity: 0.84, depthWrite: false }),
      FOAM,
    )
    this.foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.foam.count = 0
    this.foam.frustumCulled = false
    this.foam.renderOrder = 4
    scene.add(this.foam)
  }
  update(s: Sim, time: number, eye: THREE.Vector3) {
    this.time.value = time
    this.roofs = s.terrain.roofs
    this.count = this.drops = 0
    for (const [key, h] of this.traces) if (time < h.head.t || time - h.head.t > lasts(h.head)) this.traces.delete(key)
    for (const m of s.vehicles.machines)
      if (m.marine.length && m.seat && !m.frameLink.group.fixed) this.record(s, m, time, eye)
    for (const h of this.traces.values()) {
      if (this.count >= TRAILS * SECTIONS) break
      this.row(h.head, time)
      for (const p of h.points) this.row(p, time)
      while (this.count % SECTIONS !== 0) this.row(h.points.at(-1) ?? h.head, time)
    }
    this.stream.setDrawRange(0, (this.count / SECTIONS) * (SECTIONS - 1) * WIDTH * 6)
    for (const a of [this.vertex, this.param]) {
      a.clearUpdateRanges()
      if (this.count) {
        a.addUpdateRange(0, this.count * (WIDTH + 1) * a.itemSize)
        a.needsUpdate = true
      }
    }
    this.foam.count = this.drops
    if (this.drops) {
      this.foam.instanceMatrix.clearUpdateRanges()
      this.foam.instanceMatrix.addUpdateRange(0, this.drops * 16)
      this.foam.instanceMatrix.needsUpdate = true
    }
  }
  private record(s: Sim, m: Machine, t: number, eye: THREE.Vector3) {
    const link = m.frameLink,
      id = link.part.id
    const velocity = link.group.body.linvel(),
      speed = Math.hypot(velocity.x, velocity.z)
    if (speed < 0.65) return
    s.build.worldPose(link, pos)
    const ship = m.marine.some(p => p.def.marine === 'hull')
    if (
      eye.distanceToSquared(at) > 155 ** 2 ||
      Math.abs(at.y - waterHeight(at.x, at.z, t, s.terrain.roofs)) > (ship ? 4 : 1.96)
    )
      return
    bow.set(0, 0, m.speed < 0 ? 1 : -1).applyQuaternion(q)
    const dx = bow.x,
      dz = bow.z,
      hull = ship ? this.waterline(s, m, dx, dz) : BOAT,
      x = at.x + dx * hull.ahead,
      z = at.z + dz * hull.ahead
    const power = Math.min(1, speed / 12)
    const head = { x, z, dx, dz, t, power, wide: hull.wide, long: hull.long, ship }
    let h = this.traces.get(id)
    if (!h || Math.hypot(x - h.head.x, z - h.head.z) > 5 || h.head.t < t - 0.25) {
      if (!h && this.traces.size >= TRAILS) return
      h = { points: [], head }
      this.traces.set(id, h)
    }
    if (!h.points.length || t - h.points[0].t >= lasts(head) / SECTIONS) {
      h.points.unshift(head)
      h.points.length = Math.min(h.points.length, SECTIONS - 1)
    }
    h.head = head
    if (eye.distanceToSquared(at) < 48 ** 2) this.spray(head, t, speed)
  }
  /** How far a ship's sections reach ahead of its helm, from end to end and to each side. */
  private waterline(s: Sim, m: Machine, dx: number, dz: number) {
    let ahead = -Infinity,
      astern = Infinity,
      wide = BOAT.wide
    for (const p of m.marine) {
      if (p.def.marine !== 'hull') continue
      const c = s.build.worldPose(p.links[0], hullPose).pos,
        along = (c.x - at.x) * dx + (c.z - at.z) * dz,
        half = (p.def.d * STUD) / 2
      ahead = Math.max(ahead, along + half)
      astern = Math.min(astern, along - half)
      wide = Math.max(wide, (p.def.w * STUD) / 2)
    }
    return { ahead: ahead - 0.9, wide, long: ahead - astern - 1.2 }
  }
  private row(p: Mark, time: number) {
    const old = Math.min(1, Math.max(0, (time - p.t) / lasts(p))),
      // It opens as fast as a boat's, and then takes its time.
      age = p.ship ? old * (LASTING - (LASTING - 1) * old) : old,
      crest = p.ship ? CREST * p.power * smooth(0, 0.045, age) * (1 - smooth(0.05, 0.5, age)) : 0,
      // A ship's bow is as fine as a boat's. The wave opens to its full breadth along its sides.
      width = BOAT.wide + (p.wide - BOAT.wide) * Math.min(1, age / 0.12) + age * (4.1 + 6.5 * p.power)
    let k = this.count++ * (WIDTH + 1)
    for (let j = 0; j <= WIDTH; j++, k++) {
      const u = (j * 2) / WIDTH - 1
      const x = p.x - p.dz * width * u,
        z = p.z + p.dx * width * u
      // It stands highest a little way out from her side, and comes down to the sea at the edge of the strip.
      const rise = crest * Math.exp(-(((Math.abs(u) - 0.74) / 0.2) ** 2)) * (1 - smooth(0.8, 1, Math.abs(u)))
      this.vertex.setXYZ(k, x, waterHeight(x, z, time, this.roofs) + 0.041 + rise, z)
      this.param.setXYZW(k, u, age, p.power, rise)
    }
  }
  private spray(p: Mark, time: number, speed: number) {
    const amp = Math.min(1, (speed - 1) / 12)
    if (amp <= 0) return
    // A ship throws up more of it, higher and in bigger drops, along the whole of her bow.
    const [count, bow, big, high, aftward] = p.ship ? [460, 380, 1.35, 2.6, 2.6] : [172, 116, 1, 1, 1]
    for (let i = 0; i < count && this.drops < FOAM; i++) {
      const age = (time * (1.45 + hash(i, 8)) + hash(i, 5)) % 1,
        dir = i % 2 === 0 ? -1 : 1
      const stem = i < bow,
        aft = age * (1.1 + hash(21, i) * 3.25) + (stem ? hash(i, 12) * 2.08 * aftward : p.long),
        // A ship's side goes on widening behind her stem, and what she throws up flies clear of it.
        side = p.ship ? 0.75 + Math.min(p.wide - 0.6, aft * 0.36) : 1.06,
        span = stem ? side + age * (0.68 + hash(i, 22)) * amp : age * (p.ship ? 2 : 1.13)
      const x = p.x - aft * p.dx + span * p.dz * dir,
        z = p.z - aft * p.dz - span * p.dx * dir
      const h = 4.2 * age * (1 - age) * (0.14 + 0.6 * hash(126, i) ** 3) * amp * high
      acorn.position.set(x, waterHeight(x, z, time, this.roofs) + h, z)
      const size = (1 - age * 0.78) * (0.046 + hash(i, 42) * 0.096) * amp * big
      acorn.scale.set(size, size * 0.62, size)
      acorn.updateMatrix()
      this.foam.setMatrixAt(this.drops++, acorn.matrix)
    }
  }
}
