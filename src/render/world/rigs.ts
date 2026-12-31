import * as THREE from 'three'
import { rigIn, type RigStyle } from '../../core/models.ts'
import type { Hoist, Hoists } from '../../core/puzzles/hoists.ts'
import { needle, riderAt, type Finger } from '../../core/puzzles/looks.ts'
import { LASTS, pressed, shift } from '../../core/puzzles/rig.ts'
import { STUD } from '../../core/units.ts'
import type { Assets } from '../assets.ts'
import { Spill } from './spill.ts'

const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)),
  RAD = Math.PI / 180,
  UP = new THREE.Vector3(0, 1, 0),
  OUT = new THREE.Vector3(0, 0, 1),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _roll = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _way = new THREE.Vector3(),
  _one = new THREE.Vector3(1, 1, 1)
/** How far a lever swings each way from upright, in radians, and for how many seconds it is down when that was no good. */
const SWING = 0.42,
  DOWN = 0.9
/** How much of its length a chain hangs down in the middle while nothing pulls on it, and how much of that is left once there is enough lift. */
const SLACK = 0.13,
  LEFT = 0.45
/** Radians that a finger is turned out of the way, and how thick it is: turned around, it has to come that much forward again. */
const AWAY = 1.45,
  THICK = 0.04,
  /** How high over its pin a finger's back is, where its spring stands. */
  BACK = 0.1
/** Meters from its rail within which a hoist's fittings are drawn. */
const SEEN = 80

interface Chain {
  from: THREE.Vector3
  to: THREE.Vector3
  links: number
  /** The number of its first link among all of them. */
  first: number
}
/** One hoist's own fittings, and what they showed last. */
interface Fitted {
  hoist: Hoist
  style: RigStyle
  /** What goes with the thing that is raised. */
  with: THREE.Group
  arm: THREE.Group
  hand: THREE.Group
  rider: THREE.Group | null
  /** From the frame of the rail, x along it, y up from its top and z out from its back edge, to the world. */
  rail: THREE.Matrix4
  fingers: { at: Finger; latch: boolean; n: number; spring: number }[]
  chains: Chain[]
  spill?: Spill
  /** The hand's angle, the rider's place along the rail and how tight the chains are, as drawn now. */
  shown: { hand: number; rider: number; tight: number }
  /** When it was first seen all the way up. */
  topped: number
  /** What the chains and fingers were drawn for last. */
  key: string
}

/**
 * What hoists are made with whose files name a style: the stand of the lever with its dial, the rider of the balance, chains, stops and
 * latches. All of it shows how the rig stands and changes nothing. The dial and the balance follow each piece as it goes on the rail.
 */
export class Rigs {
  private readonly scene: THREE.Scene
  private readonly assets: Assets
  private readonly nature: THREE.Material
  private readonly hoists: Hoists
  private readonly all: Fitted[] = []
  private links: THREE.InstancedMesh | null = null
  private fingers: THREE.InstancedMesh | null = null
  private springs: THREE.InstancedMesh | null = null
  private time = 0
  constructor(scene: THREE.Scene, assets: Assets, hoists: Hoists, nature: THREE.Material) {
    this.scene = scene
    this.assets = assets
    this.hoists = hoists
    this.nature = nature
    this.landed()
  }
  private made(model: string, shade = true) {
    const group = new THREE.Group()
    for (const { geometry } of this.assets.scenery.get(model) ?? []) {
      const mesh = new THREE.Mesh(geometry, this.nature)
      mesh.receiveShadow = true
      mesh.castShadow = shade
      mesh.layers.set(4)
      group.add(mesh)
    }
    return group
  }
  private many(model: string, count: number) {
    const [piece] = this.assets.scenery.get(model) ?? []
    if (!piece || !count) return null
    const mesh = new THREE.InstancedMesh(piece.geometry, this.nature, count)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.layers.set(4)
    // They are spread over every hoist there is.
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }
  /** Makes them once their models are here: those of a destination come after the start. */
  landed() {
    if (this.all.length) return
    const styled = this.hoists.list.filter(h => {
      const style = h.spec.looks && rigIn(h.spec.looks.style)
      return style && this.assets.scenery.has(style.lever)
    })
    if (!styled.length) return
    let links = 0,
      fingers = 0,
      springs = 0
    const plates: THREE.Matrix4[] = [],
      brackets: THREE.Matrix4[] = []
    for (const hoist of styled) {
      const it = this.fit(hoist, links, fingers, springs)
      links += it.chains.reduce((n, c) => n + c.links, 0)
      fingers += it.fingers.length
      for (const { at, latch } of it.fingers) {
        const m = it.rail.clone().multiply(_m.makeTranslation(at[0], at[1], at[2]))
        plates.push(m)
        if (!latch) brackets.push(m)
      }
      springs = brackets.length
      this.all.push(it)
    }
    // Every hoist of a world is made in one style as far as chains and stops go: that of the first.
    const { style } = this.all[0]
    this.links = this.many(style.link, links)
    this.fingers = this.many(style.finger, fingers)
    this.springs = this.many(style.spring, springs)
    const fixed = this.many(style.catch, plates.length),
      over = this.many(style.buffer, brackets.length)
    plates.forEach((m, n) => fixed?.setMatrixAt(n, m))
    brackets.forEach((m, n) => over?.setMatrixAt(n, m))
  }
  private fit(hoist: Hoist, link: number, finger: number, spring: number): Fitted {
    const { rig, spec } = hoist,
      looks = spec.looks!,
      style = rigIn(looks.style)!,
      group = new THREE.Group(),
      stand = this.made(style.lever),
      arm = this.made(style.arm),
      hand = this.made(style.hand, false),
      rider = spec.center === undefined ? null : this.made(style.rider, false),
      corner = rig.studs[0]
        .clone()
        .addScaledVector(rig.right, -STUD / 2)
        .addScaledVector(rig.out, -STUD / 2),
      rail = new THREE.Matrix4().compose(corner, rig.quat, _one)
    stand.position.copy(rig.lever)
    stand.quaternion.copy(rig.quat)
    arm.position.fromArray(style.pivot)
    hand.position.fromArray(style.dial)
    stand.add(arm, hand)
    if (rider) {
      rider.quaternion.copy(rig.quat)
      group.add(rider)
    }
    if (looks.stands) this.scene.add(stand)
    else group.add(stand)
    this.scene.add(group)
    const chains = (looks.chains ?? []).map(c => {
      const from = new THREE.Vector3(c[0], c[1], c[2]),
        to = new THREE.Vector3(c[3], c[4], c[5]),
        links = Math.max(2, Math.round(from.distanceTo(to) / style.long)),
        first = link
      link += links
      return { from, to, links, first }
    })
    const fingers = [
      ...(looks.stops ?? []).map(at => ({ at, latch: false, n: finger++, spring: spring++ })),
      ...(looks.latches ?? []).map(at => ({ at, latch: true, n: finger++, spring: -1 })),
    ]
    const spill = looks.light ? new Spill(rig, looks.light) : undefined
    if (spill) this.scene.add(spill.mesh)
    return {
      hoist,
      style,
      spill,
      with: group,
      arm,
      hand,
      rider,
      rail,
      fingers,
      chains,
      shown: { hand: -style.sweep, rider: style.home, tight: 0 },
      topped: hoist.solved ? -Infinity : Infinity,
      key: '',
    }
  }
  update(eye: THREE.Vector3, time: number) {
    if (!this.all.length) return
    const dt = Math.max(0, Math.min(0.1, time - this.time))
    this.time = time
    let any = false
    for (const it of this.all) {
      const near = eye.distanceTo(it.hoist.at) < SEEN
      it.with.visible = near
      if (!near) {
        if (it.spill) it.spill.mesh.visible = false
        continue
      }
      it.spill?.update(time)
      any = true
      this.read(it, time, dt)
      this.lay(it, time)
    }
    for (const m of [this.links, this.fingers, this.springs]) if (m) m.visible = any
  }
  /** The lever, the dial and the balance, as the rig stands. */
  private read(it: Fitted, time: number, dt: number) {
    const { hoist, style, shown, arm, hand, rider } = it,
      { rig, spec, solved } = hoist,
      { play } = rig,
      t = play ? time - play.at : Infinity,
      up = play?.outcome === 'up'
    // What raised it is not on the rail any more, and the instruments go on showing what that was.
    const lift = solved ? (up ? play.lift : (spec.load + spec.most) / 2) : rig.lift,
      off = solved ? (up ? play.off : 0) : rig.off,
      ease = 1 - Math.exp(-dt * 7),
      to = riderAt(spec, lift, off) ?? style.home
    shown.hand += (needle(spec, lift, style.enough, style.sweep) - shown.hand) * ease
    shown.rider += (to - shown.rider) * ease
    hand.rotation.z = -shown.hand * RAD
    rider?.position.set(shown.rider, style.rule[0], style.rule[1]).applyMatrix4(it.rail)
    // The lever comes back when that was no good, and stays down when the thing has gone up.
    const back = solved ? 0 : smooth((t - DOWN) / 0.5),
      pulled = solved && !up ? 1 : t < DOWN + 0.5 || solved ? smooth(t / 0.18) * (1 - back) : 0
    arm.rotation.x = SWING * (2 * pulled - 1)
    // Chains tighten a little with every piece, and all the way when the lever is pulled.
    const lasts = play && !up ? LASTS[play.outcome as keyof typeof LASTS] : Infinity,
      pull = solved ? 1 : t < lasts ? smooth(t / 0.25) * (1 - smooth((t - lasts + 0.5) / 0.5)) : 0,
      hung = (1 - LEFT) * Math.min(1, lift / spec.load)
    shown.tight += (Math.max(pull, hung) - shown.tight) * (pull > hung ? 1 : ease)
    if (!solved) it.topped = Infinity
    else if ((rig.door?.open ?? 1) >= 1 && it.topped === Infinity) it.topped = time
  }
  /** What moves with the load, and what holds it. */
  private lay(it: Fitted, time: number) {
    const { hoist, rail, shown, fingers, chains } = it,
      { rig, solved } = hoist
    shift(rig, time, it.with.position, it.with.quaternion)
    const { position: p, quaternion: q } = it.with,
      off = solved ? smooth(rig.play ? (time - rig.play.at) / 0.18 : 1) : 0,
      on = smooth((time - it.topped) / 0.3),
      press = Math.min(it.style.tall * 0.7, pressed(rig, time)),
      key = [p.x, p.y, p.z, q.x, q.y, q.z, shown.tight, off, on, press].map(v => v.toFixed(4)).join()
    if (key === it.key) return
    it.key = key
    it.with.updateMatrix()
    for (const { at, latch, n, spring } of fingers) {
      const [x, y, z, way] = at,
        turn = way * (latch ? (on - 1) * AWAY : off * AWAY)
      _q.setFromAxisAngle(OUT, turn)
      if (way < 0) _q.multiply(_roll.setFromAxisAngle(UP, Math.PI))
      _m.compose(_p.set(x, y + (latch ? 0 : press), z + (way < 0 ? THICK : 0)), _q, _one)
      this.fingers?.setMatrixAt(n, _m.premultiply(rail))
      if (latch) continue
      const { tall } = it.style
      _m.makeScale(1, (tall - press) / tall, 1).setPosition(x, y + BACK + press, z + THICK / 2)
      this.springs?.setMatrixAt(spring, _m.premultiply(rail))
    }
    for (const { from, to, links, first } of chains) {
      const long = from.distanceTo(to),
        sag = SLACK * long * (1 - shown.tight)
      for (let i = 0; i < links; i++) {
        const k = (i + 0.5) / links
        _p.copy(from).lerp(to, k)
        _p.y -= 4 * sag * k * (1 - k)
        _way.copy(to).sub(from)
        _way.y -= 4 * sag * (1 - 2 * k)
        _q.setFromUnitVectors(UP, _way.normalize()).multiply(_roll.setFromAxisAngle(UP, (i % 2) * (Math.PI / 2)))
        _m.compose(_p, _q, _one).premultiply(rail).premultiply(it.with.matrix)
        this.links?.setMatrixAt(first + i, _m)
      }
    }
    if (this.links) this.links.instanceMatrix.needsUpdate = true
    if (this.fingers) this.fingers.instanceMatrix.needsUpdate = true
    if (this.springs) this.springs.instanceMatrix.needsUpdate = true
  }
}
