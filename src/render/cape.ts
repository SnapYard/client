import * as THREE from 'three'
import { dyeOf, itemOf, type Look } from '../core/look.ts'
import { BODY } from './body.ts'
import { canvasTexture } from './dress.ts'
import { drawCape, sheet } from './prints.ts'

export const COLS = 11,
  ROWS = 14
const N = COLS * ROWS,
  /** The longest step the cloth takes, and the shortest worth taking, in seconds. */
  STEP = 1 / 80,
  LEAST = 1 / 500,
  /** How strongly the cloth is kept level with the shoulders. */
  LEVEL = 60,
  /** How strongly it is kept from swinging about that. */
  CALM = 25,
  /** The weight of the cloth, and how strongly the air holds it back. */
  WEIGHT = 16,
  AIR = 2.19,
  /** On foot, how strongly it goes along with whoever wears it, and how strongly the air over it keeps it from rising. */
  ALONG = 8,
  COVER = 25,
  /** How many times more strongly in the moment when they land from a glide, and how quickly that is over. */
  LANDED = 10,
  OVER = 12,
  /** How quickly it feels that they go faster or slower. */
  NOTICE = 60,
  /** How much of its weight a fall takes off it at most. */
  LIFT = 0.25
/** Half width at the shoulders and at the hem, and length, in meters. */
export const CUT: Record<string, [number, number, number]> = {
  cape: [0.205, 0.36, 0.98],
  knightcape: [0.205, 0.34, 0.98],
  royal: [0.215, 0.46, 1.07],
  vampire: [0.21, 0.46, 1.04],
  ragged: [0.205, 0.38, 1.0],
  stars: [0.21, 0.42, 1.05],
  dust: [0.215, 0.44, 1.02],
  split: [0.2, 0.32, 0.98],
  short: [0.205, 0.31, 0.58],
}
const [TOP, BEHIND] = BODY.nape,
  HIP = BODY.hip[1]

/** How high the back of a seat reaches on somebody who sits in it. */
const SEAT = BODY.sat.back - (BODY.sat.crown - BODY.crown)
/** Where the skirt of a robe begins to spread, and how far back it does for each meter down. */
const SKIRT = [0.7, 0.185]
/** How far the cloth keeps off a boot, for what lies between two of its threads. */
const CLEAR = 0.045

/** How far behind the middle of the body the cloth stays at a height, both measured in the body's own space, which leans as it does. */
export function behind(y: number, body: Body) {
  if (body.sit > 0.5) return y < SEAT ? 0.34 : BEHIND + (TOP - y) * 1.1
  if (y > HIP) return BODY.back + (body.tall ? 0.012 : 0)
  // Along the leg to its foot, and straight down from there.
  const leg = Math.min(Math.tan(body.leg) * (HIP - y), Math.sin(body.leg) * HIP)
  let z = Math.max(BODY.back, BODY.heel / Math.cos(body.leg)) + leg + (body.tall ? SKIRT[1] * (SKIRT[0] - y) : 0)
  // From the hips down to each corner of a boot, and straight down from there.
  const { boots } = body
  for (let i = 0; i < boots.length; i += 2) {
    const down = Math.max(0.04, HIP - boots[i]),
      far = boots[i + 1] + CLEAR
    z = Math.max(z, down <= HIP - y ? far : BODY.back + ((far - BODY.back) * (HIP - y)) / down)
  }
  return z
}

/** Where the cloth hangs at rest, in the figure's own space. */
function drape(id: string, out: Float32Array) {
  const [w0, w1, len] = CUT[id]
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const v = j / (ROWS - 1),
        u = (i / (COLS - 1)) * 2 - 1,
        w = w0 + (w1 - w0) * v ** 0.8,
        k = (j * COLS + i) * 3
      out[k] = u * w
      out[k + 1] = TOP - v * len + (1 - v) * 0.015 * (1 - u * u)
      out[k + 2] = BEHIND + 0.02 * (1 - u * u) + v * 0.1 + Math.cos(u * Math.PI * 2.5) * 0.02 * v
    }
}
export interface Body {
  /** How far back the rearmost leg is turned at the hip, in radians, up to 1. */ leg: number
  /** The height of each corner of the boots, and of a skirt, and how far back it is, one after the other. */
  boots: ArrayLike<number>
  /** 0 standing, 1 seated. */ sit: number
  /** Whether there is ground at the foot of the figure, to keep it above. */ ground: boolean
  tall: boolean
  /** 1 on foot, or in a jump from there. 0 when something else carries the figure: a glider, a seat, a creature they ride, water. */ foot: number
}

/** A cape: cloth held at the shoulders, with a printed outside and a plain lining. */
export class Cape {
  readonly mesh = new THREE.Group()
  readonly outside = new THREE.MeshPhysicalMaterial({
    name: 'cape',
    roughness: 0.62,
    sheen: 0.5,
    sheenRoughness: 0.5,
    alphaTest: 0.5,
  })
  readonly lining = new THREE.MeshPhysicalMaterial({
    name: 'cape-lining',
    roughness: 0.62,
    side: THREE.BackSide,
    alphaTest: 0.5,
  })
  private readonly geometry = new THREE.BufferGeometry()
  private readonly rest = new Float32Array(N * 3)
  private readonly now = new Float32Array(N * 3)
  private readonly was = new Float32Array(N * 3)
  private readonly links: Float32Array
  private readonly canvas = document.createElement('canvas')
  private readonly map = canvasTexture(this.canvas)
  private id = ''
  private left = 0
  /** How long the last step was. */
  private beat = STEP
  private heading = 0
  /** From 1 to 0 after they are set down on their feet. */
  private landed = 0
  private foot = 1
  /** How fast the wearer goes, without the small jolts of a step. */
  private readonly going = new THREE.Vector3()
  private readonly pins = new Float32Array(COLS * 3)
  private readonly home = new THREE.Vector3(1e9, 0, 0)
  private readonly inverse = new THREE.Matrix4()
  private readonly upright = new THREE.Matrix4()
  private readonly p = new THREE.Vector3()
  private readonly across = new THREE.Vector3()
  private readonly roll = new THREE.Vector3()

  constructor() {
    const uv: number[] = [],
      idx: number[] = [],
      links: number[] = []
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const a = j * COLS + i
        uv.push(1 - i / (COLS - 1), 1 - j / (ROWS - 1))
        if (i < COLS - 1 && j < ROWS - 1) idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1)
        for (const [x, y, stiff] of [
          [1, 0, 1],
          [0, 1, 1],
          [1, 1, 0.5],
          [-1, 1, 0.5],
          [2, 0, 0.35],
          [0, 2, 0.35],
        ])
          if (i + x >= 0 && i + x < COLS && j + y < ROWS) links.push(a, a + y * COLS + x, stiff, 0)
      }
    this.links = new Float32Array(links)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.now, 3).setUsage(THREE.DynamicDrawUsage))
    this.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    this.geometry.setIndex(idx)
    this.outside.map = this.map
    this.lining.alphaMap = null
    this.lining.map = this.map
    // The lining borrows the outside's cut but not its print.
    this.lining.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor.a *= texture2D(map, vMapUv).a;',
      )
    }
    this.lining.userData.edit = this.lining.onBeforeCompile
    this.lining.customProgramCacheKey = () => 'cape-lining'
    for (const m of [this.outside, this.lining]) {
      const o = new THREE.Mesh(this.geometry, m)
      o.frustumCulled = false
      o.receiveShadow = true
      o.castShadow = m === this.outside
      this.mesh.add(o)
    }
    this.outside.shadowSide = THREE.DoubleSide
    this.mesh.visible = false
  }
  wear(l: Look) {
    const id = itemOf('back', l.back[0])?.cape ? l.back[0] : ''
    if (id && id !== this.id) {
      drape(id, this.rest)
      this.home.x = 1e9
      const r = this.rest,
        k = this.links
      for (let i = 0; i < k.length; i += 4) {
        const a = k[i] * 3,
          b = k[i + 1] * 3
        k[i + 3] = Math.hypot(r[a] - r[b], r[a + 1] - r[b + 1], r[a + 2] - r[b + 2])
      }
    }
    this.id = id
    if (!id) return
    sheet(1000, 1000, 0.768, g => drawCape(g, l), false, this.canvas)
    this.map.needsUpdate = true
    const a = dyeOf('back', l.back),
      b = dyeOf('back', l.back, true)
    this.outside.metalness = a.finish === 'metal' ? 0.85 : 0
    this.outside.roughness = a.finish === 'metal' ? 0.38 : 0.62
    this.outside.emissive.set(a.finish === 'glow' ? a.hex : 0)
    this.lining.color.set(b.hex)
    this.lining.emissive.set(b.finish === 'glow' ? b.hex : 0)
  }
  /** The figure disposes of the materials along with its own. */
  dispose() {
    this.map.dispose()
    this.geometry.dispose()
  }
  /** Whether any of the cloth, where it is drawn now, passes this test. It is tried at every other point. */
  some(test: (at: THREE.Vector3) => boolean) {
    if (!this.mesh.visible) return false
    for (let i = 0; i < N; i += 2) if (test(this.p.fromArray(this.now, i * 3))) return true
    return false
  }
  /** Hangs still, for a picture. */
  pose() {
    this.now.set(this.rest)
    this.mesh.visible = !!this.id
    this.finish()
  }
  private finish() {
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.computeVertexNormals()
  }

  /** `lean` is the space of the body as it leans, swims and turns, and `root` that of the ground it is on. */
  update(
    torso: THREE.Matrix4,
    lean: THREE.Matrix4,
    root: THREE.Matrix4,
    body: Body,
    dt: number,
    time: number,
    shown: boolean,
  ) {
    this.mesh.visible = shown && !!this.id
    if (!this.id) return
    const { now, was, rest, p } = this,
      e = lean.elements
    const jump = Math.hypot(e[12] - this.home.x, e[13] - this.home.y, e[14] - this.home.z)
    const heading = Math.atan2(e[8], e[10])
    // Network corrections and short teleports can be smaller than a car's normal step.
    // Discard displacement that a running figure could not cover in this frame.
    const placed = jump > (body.sit > 0.5 ? 2.5 : Math.max(0.57, Math.min(0.96, dt * 23)))
    if (placed) {
      for (let i = 0; i < N; i++) {
        p.fromArray(rest, i * 3).applyMatrix4(lean)
        p.toArray(now, i * 3)
      }
      was.set(now)
    } else {
      // Carry the cloth through sudden turns. A half turn in one frame otherwise swaps
      // the pins through the neck and launches the hem over the figure's head.
      const angle = heading - this.heading,
        delta = Math.atan2(Math.sin(angle), Math.cos(angle)),
        lag = Math.min(0.09, Math.max(0, dt) * 3)
      if (Math.abs(delta) > lag) {
        const carry = delta - Math.sign(delta) * lag,
          c = Math.cos(carry),
          s = Math.sin(carry)
        // Rotate both samples about the last position to preserve linear velocity.
        for (const cloth of [now, was])
          for (let i = 0; i < cloth.length; i += 3) {
            const x = cloth[i] - this.home.x,
              z = cloth[i + 2] - this.home.z
            cloth[i] = this.home.x + c * x + s * z
            cloth[i + 2] = this.home.z + c * z - s * x
          }
      }
    }
    this.heading = heading
    // A step can cover several meters of driving, so the shoulders move there bit by bit. Every frame is divided evenly:
    // steps of a fixed length would come one and two to a frame in turn, and shake the cloth at the collar.
    this.left = Math.min(0.05, this.left + dt)
    const steps = this.left < LEAST ? 0 : Math.ceil(this.left / STEP - 1e-6),
      beat = steps ? this.left / steps : 0
    if (steps) this.left = 0
    const pins = this.pins
    for (let i = 0; i < COLS; i++) {
      p.fromArray(rest, i * 3)
      p.y -= BODY.waist
      p.applyMatrix4(torso).toArray(pins, i * 3)
    }
    if (dt > 0 && !placed) {
      p.set(e[12], e[13], e[14]).sub(this.home).divideScalar(dt)
      this.going.lerp(p, 1 - Math.exp(-NOTICE * dt))
    }
    this.home.set(e[12], e[13], e[14])
    if (!this.foot && body.foot) this.landed = 1
    this.landed *= Math.exp(-OVER * dt)
    this.foot = body.foot
    this.inverse.copy(lean).invert()
    this.upright.copy(root).invert()
    for (let s = 0; s < steps; s++) {
      this.step(pins, lean, root, body, time + s * beat, 1 / (steps - s), beat)
      // Leaving a spawn point changes the whole collision surface in one step.
      // Settle against the armor before measuring any velocity.
      if (placed && !s) was.set(now)
    }
    if (!steps) for (let i = 0; i < COLS * 3; i++) now[i] = pins[i]
    this.finish()
  }
  private step(
    pins: Float32Array,
    lean: THREE.Matrix4,
    root: THREE.Matrix4,
    body: Body,
    time: number,
    part: number,
    beat: number,
  ) {
    const { now, was, links, p } = this,
      up = this.upright.elements,
      r = root.elements,
      // With the weight below, it leans well out behind somebody at a run, and does not lie flat on the air.
      drag = Math.exp(-AIR * beat) * (beat / this.beat),
      { foot } = body,
      l = lean.elements,
      // Somebody small wears a small cape.
      size = 1 + (Math.fround(Math.hypot(l[4], l[5], l[6])) - 1) * foot,
      // Somebody on foot takes some of the air along. Without that a start, a turn or a landing cracks the cape like a whip.
      firm = foot * (1 + LANDED * this.landed) * beat,
      along = 1 - Math.exp(-ALONG * firm),
      cover = 1 - Math.exp(-COVER * firm),
      most = LIFT * WEIGHT * beat * beat,
      going = this.going
    this.beat = beat
    const gust = 0.9 + 0.7 * Math.sin(time * 0.9) + 0.5 * Math.sin(time * 2.3),
      wx = Math.sin(time * 0.31) * gust,
      wz = Math.cos(time * 0.23) * gust
    // Air under a real cape keeps it from rolling up edge on: each row is drawn level with the shoulders, gently.
    const across = this.across
        .fromArray(pins, (COLS - 1) * 3)
        .sub(p.fromArray(pins))
        .normalize(),
      roll = this.roll
    for (let i = COLS; i < N; i++) {
      const k = i * 3,
        flutter = Math.sin(time * 7 + now[k] * 6 + now[k + 1] * 4) * 0.5
      const column = i % COLS
      if (!column) {
        const far = k + (COLS - 1) * 3
        for (let c = 0; c < 3; c++) {
          const wide = now[far + c] - now[k + c]
          roll.setComponent(c, wide * LEVEL * beat * beat + (wide - was[far + c] + was[k + c]) * CALM * beat)
        }
        roll.addScaledVector(across, -roll.dot(across))
      }
      for (let c = 0; c < 3; c++) {
        let v = (now[k + c] - was[k + c]) * drag
        if (foot) {
          // A fall lets it billow, but does not turn it up over the head.
          if (c === 1) v -= Math.max(0, v - v / Math.exp(-AIR * beat) - most) * foot
          const off = going.getComponent(c) * beat - v
          // It rises against the air that lies on it, and sinks more easily.
          v += off * (c === 1 && off < 0 ? cover : along)
        }
        was[k + c] = now[k + c]
        now[k + c] +=
          v -
          roll.getComponent(c) * (column / (COLS - 1) - 0.5) +
          (c === 1 ? -WEIGHT : (c ? wz : wx) * (1 + flutter)) * beat * beat
      }
    }
    for (let i = 0; i < COLS * 3; i++) {
      was[i] = now[i]
      now[i] += (pins[i] - now[i]) * part
    }
    for (let pass = 0; pass < 7; pass++) {
      for (let n = 0; n < links.length; n += 4) {
        const ia = links[n],
          ib = links[n + 1],
          a = ia * 3,
          b = ib * 3,
          x = now[b] - now[a],
          y = now[b + 1] - now[a + 1],
          z = now[b + 2] - now[a + 2],
          d = Math.sqrt(x * x + y * y + z * z) || 1e-6
        const f = ((d - links[n + 3] * size) / d) * links[n + 2],
          wa = ia < COLS ? 0 : ib < COLS ? 1 : 0.5,
          wb = ib < COLS ? 0 : 1 - wa
        now[a] += x * f * wa
        now[a + 1] += y * f * wa
        now[a + 2] += z * f * wa
        now[b] -= x * f * wb
        now[b + 1] -= y * f * wb
        now[b + 2] -= z * f * wb
      }
      if (pass % 3 === 0)
        for (let i = COLS; i < N; i++) {
          // Keep it behind the body, the legs and, when driving, the back of the seat.
          const k = i * 3
          p.fromArray(now, k).applyMatrix4(this.inverse)
          const z = behind(p.y, body),
            wide = Math.abs(p.x) < (p.y > BODY.waist ? 0.42 : 0.5)
          let hit = false
          if (wide && p.z < z && p.z > -0.35) {
            p.z = z
            hit = true
          }
          p.applyMatrix4(lean)
          if (body.ground) {
            const under = 0.02 - (up[1] * p.x + up[5] * p.y + up[9] * p.z + up[13])
            if (under > 0) {
              // A long one spreads out behind somebody on foot, and does not curl in under their boots.
              const aside = under * foot
              p.x += r[4] * under + r[8] * aside
              p.y += r[5] * under + r[9] * aside
              p.z += r[6] * under + r[10] * aside
              hit = true
            }
          }
          if (hit) {
            // Project inward velocity out of the contact normal. Pushing a vertex out
            // of the armor must not create an outward impulse on the next step.
            const dx = p.x - now[k],
              dy = p.y - now[k + 1],
              dz = p.z - now[k + 2],
              vx = now[k] - was[k],
              vy = now[k + 1] - was[k + 1],
              vz = now[k + 2] - was[k + 2],
              into = Math.min(0, (vx * dx + vy * dy + vz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12))
            was[k] = p.x - vx + into * dx
            was[k + 1] = p.y - vy + into * dy
            was[k + 2] = p.z - vz + into * dz
            now[k] = p.x
            now[k + 1] = p.y
            now[k + 2] = p.z
          }
        }
    }
  }
}
