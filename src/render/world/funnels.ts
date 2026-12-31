import * as THREE from 'three'
import { hash, smooth } from '../../core/noise.ts'
import type { Sim } from '../../core/sim.ts'
import type { Machine } from '../../core/vehicle.ts'
import { PLATE } from '../../core/units.ts'
import { puffs } from './puffs.ts'
import { sparks } from './sparks.ts'

/** How many puffs and embers there are at once, over all the ships, how long they last, in seconds, and how often one leaves a funnel. */
const PUFFS = 120,
  EMBERS = 24,
  LIFE = 2.8,
  EVERY = 0.11,
  /** How thick the smoke is at most. The helm is behind the funnels, and has to see through it. */
  THICK = 0.4
/** How long an ember glows, how soon the air has stopped it, in seconds, and how fast it falls once it has cooled. */
const GLOWS = 1.25,
  STOPS = 0.45,
  FALLS = 1.5
const color = new THREE.Color(),
  ash = new THREE.Color(0x3c393c),
  pale = new THREE.Color(0x8d898c),
  fire = new THREE.Color(0xff6a18),
  pose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
  top = new THREE.Vector3()
interface Puff {
  x: number
  y: number
  z: number
  /** When it left, how hard the ship was steaming, and a number of its own. */
  t: number
  power: number
  seed: number
  /** The ship's way as it left. An ember is thrown out with it, and the air stops it. */
  east: number
  south: number
}
/** How hard a ship steams: from 0 at rest to 1. */
export const steaming = (m: Machine) =>
  m.marine.length && m.seat ? THREE.MathUtils.clamp((Math.abs(m.speed) - 0.8) / 7, 0, 1) : 0

/** Smoke and a few embers from a ship's funnels under way. Each puff stays where it left the funnel and drifts up. */
export class Funnels {
  private readonly clouds = puffs(PUFFS)
  private readonly embers = sparks(EMBERS)
  private puffs: Puff[] = []
  private readonly last = new Map<number, number>()
  private seed = 0

  constructor(scene: THREE.Scene) {
    for (const m of [this.clouds, this.embers]) {
      m.frustumCulled = false
      // After the sea and the wake, which it is seen against.
      m.renderOrder = 5
      scene.add(m)
    }
  }
  update(s: Sim, time: number, eye: THREE.Vector3) {
    for (const m of s.vehicles.machines) {
      const power = steaming(m)
      if (power <= 0) continue
      for (const p of m.parts) {
        if (p.def.mesh !== 'ironclad_funnel') continue
        const was = this.last.get(p.id)
        if (was !== undefined && time >= was && time - was < EVERY / (0.45 + 0.55 * power)) continue
        s.build.worldPose(p.links[0], pose)
        if (eye.distanceToSquared(pose.pos) > 130 ** 2) continue
        this.last.set(p.id, time)
        // The throat of the funnel, which leans aft.
        top
          .set(0, (p.def.h + 0.3) * PLATE, 0.41)
          .applyQuaternion(pose.quat)
          .add(pose.pos)
        const { x: east, z: south } = p.links[0].group.body.linvel()
        this.puffs.push({ x: top.x, y: top.y, z: top.z, t: time, power, seed: this.seed++ % 997, east, south })
      }
    }
    if (this.puffs.length) this.puffs = this.puffs.filter(p => time >= p.t && time - p.t < LIFE).slice(-PUFFS)
    else this.last.clear()
    const { geometry } = this.clouds,
      at = geometry.getAttribute('aAt'),
      tint = geometry.getAttribute('aTint')
    geometry.instanceCount = this.puffs.length
    this.embers.geometry.instanceCount = 0
    if (!this.puffs.length) return
    this.puffs.forEach((p, i) => {
      const u = (time - p.t) / LIFE,
        a = p.seed * 2.4,
        out = u * (0.25 + 0.55 * hash(p.seed, 3)),
        wide = (0.42 + 1.5 * u) * (0.75 + 0.5 * hash(p.seed, 7)) * (0.6 + 0.4 * p.power),
        thick = THICK * (0.4 + 0.6 * p.power) * smooth(0, 0.1, u) * (1 - u) ** 1.2
      at.setXYZW(i, p.x + Math.cos(a) * out, p.y + (1 - (1 - u) ** 1.6) * 2.9, p.z + Math.sin(a) * out, wide)
      color.copy(ash).lerp(pale, u * 0.85 + hash(p.seed, 5) * 0.15)
      color.lerp(fire, (1 - smooth(0.02, 0.2, u)) * 0.5)
      tint.setXYZW(i, color.r, color.g, color.b, thick)
    })
    at.needsUpdate = tint.needsUpdate = true
    this.glow(time)
  }
  /** An ember flies with each puff, and is out sooner. */
  private glow(time: number) {
    const { geometry } = this.embers,
      at = geometry.getAttribute('aAt'),
      way = geometry.getAttribute('aWay')
    let n = 0
    for (const p of this.puffs.slice(-EMBERS)) {
      const t = time - p.t
      if (t >= GLOWS) continue
      const a = p.seed * 4.1,
        out = 0.35 + 0.75 * hash(p.seed, 4),
        up = 2.1 + 2.3 * hash(p.seed, 2),
        // What is left of the throw, and how far it has carried.
        left = Math.exp(-t / STOPS),
        gone = STOPS * (1 - left),
        east = Math.cos(a) * out,
        south = Math.sin(a) * out,
        stir = 0.07 * Math.sin(t * 7 + a) * t
      at.setXYZW(
        n,
        p.x + (p.east + east) * gone + stir,
        p.y + up * gone - (FALLS / 2) * t * t,
        p.z + (p.south + south) * gone - stir,
        t / GLOWS,
      )
      // As they are seen from the ship.
      way.setXYZW(
        n++,
        (p.east + east) * left - p.east,
        up * left - FALLS * t,
        (p.south + south) * left - p.south,
        (0.009 + 0.016 * hash(p.seed, 9) ** 2) * (1 - 0.45 * (t / GLOWS)),
      )
    }
    geometry.instanceCount = n
    at.needsUpdate = way.needsUpdate = true
  }
}
