import * as THREE from 'three'
import type { Person } from '../core/character.ts'
import { waterAt } from '../core/character/water.ts'
import { carried } from '../core/person.ts'
import type { Sim } from '../core/sim.ts'
import { itemOf, type Item, type Look } from '../core/look.ts'
import type { Assets } from './assets.ts'
import { BODY } from './body.ts'
import { Cape } from './cape.ts'
import { CARRY } from './carry.ts'
import { Performance, restEmote } from './emotes.ts'
import { reach, type Gesture } from './figure/companion.ts'
import { Swim } from './swim.ts'
import { Gait } from './gait.ts'
import {
  Prints,
  faceGeometry,
  faceShows,
  finishes,
  gear,
  printMaterial,
  shirtGeometry,
  shirtShows,
  skeleton,
  worn,
  type Worn,
} from './dress.ts'
import { Clothes } from './figure/clothes.ts'
import { seeThrough } from './figure/fade.ts'
import { PALM, palmTurn, release } from './figure/hands.ts'
import { drive, hang, haul, jockey, LOOK_UP, SAT, settle } from './figure/riding.ts'
import { Under } from './figure/ground.ts'
import { Walk, type Going, type Lent } from './figure/walk.ts'
import { Wing } from './figure/wing.ts'
import { canBlink } from './prints.ts'

const _lean = new THREE.Matrix4(),
  _into = new THREE.Matrix4()
const _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _off = new THREE.Vector3(),
  _corner = new THREE.Vector3(),
  _euler = new THREE.Euler(),
  _UP = new THREE.Vector3(0, 1, 0)

/** The nozzles of the packs in blender/wardrobe_back.py, from the waist. */
export const NOZZLES: Record<string, THREE.Vector3[]> = {
  jetpack: [new THREE.Vector3(-0.112, -0.163, 0.262), new THREE.Vector3(0.112, -0.163, 0.262)],
  rocket: [new THREE.Vector3(0, -0.205, 0.288)],
}
/** How far down the arm from the wrist a winch's rope comes out, and how far in front of it: `gear/winch` in blender/gliders.py. */
const TIP = [BODY.reach - BODY.wrist + 0.34, 0.01]
/** The corners of a boot that a cape may lie on, up from the ankle and back: above the heel, the heel and the toe. */
const CORNERS = [
  [0.121, BODY.heel],
  [-BODY.ankle, BODY.heel],
  [-BODY.ankle, -0.221],
] as const
/** At a full run the arms swing back through where wings spread, so these fold behind them and lift, in radians. */
const TUCK = 0.55,
  LIFT = 0.16

/** The player's figure: rigid toy pieces posed in code, drawn in one BatchedMesh per finish. */
export class Figure {
  gesture?: Gesture
  private reaching = false
  readonly root = new THREE.Group()
  private readonly body: THREE.Group
  readonly bone: Record<string, THREE.Group>
  private readonly assets: Assets
  private readonly scene: THREE.Scene
  private readonly finish: ReturnType<typeof finishes>
  private readonly face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  private readonly shirt: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>
  private readonly prints: Prints
  private sheets?: ReturnType<Prints['wear']>
  readonly cape = new Cape()
  private readonly clothes: Clothes
  private readonly wing: Wing
  private look: Look | null = null
  /** What is in the hands, and whether there is a long robe, looked up once when it is put on. */
  private held?: Item
  private robe = false
  /** How settled into hanging from the glider, and how settled into riding a worm. */
  private open = 0
  private ride = 0
  /** How settled into an eagle's saddle. */
  private astride = 0
  /** Holds the glider open to be looked at. */
  showing = false
  /** Changes the pose last of all, for fighting. */
  over: ((bone: Record<string, THREE.Group>, body: THREE.Object3D) => void) | null = null
  /** What such a pose leaves to the gait, set anew whenever that changes. Without it, all of the figure is posed. */
  lent: Lent | null = null
  private shown = 1
  private lit = 0
  private blinks = true
  private nextBlink = 2
  private readonly performance = new Performance()
  private carry = 0
  private readonly rest: Record<string, THREE.Vector3> = {}
  readonly swim = new Swim()
  readonly gait = new Gait()
  private readonly walk = new Walk()
  private under?: Under
  private speed = 0
  private lean = 0
  private squash = 0
  private place = 0
  private air = 0
  private sit = 0
  /** From 0 to 1: nothing else carries it. */
  private foot = 0
  /** Where these are now, and how far back a skirt goes: each as a height and a distance. */
  private boots = new Float32Array(CORNERS.length * 4)
  private time = 0

  constructor(assets: Assets, scene: THREE.Scene, prints = new Prints()) {
    this.prints = prints
    this.assets = assets
    this.scene = scene
    this.finish = finishes(assets)
    const { root, bone } = skeleton()
    this.body = root
    this.bone = bone
    this.clothes = new Clothes(scene, bone, this.finish, (this.wing = new Wing(bone.glider)))
    for (const n in bone) this.rest[n] = bone[n].position.clone()
    this.face = new THREE.Mesh(faceGeometry(), printMaterial('figure-face'))
    this.shirt = new THREE.Mesh(shirtGeometry(), printMaterial('figure-shirt'))
    for (const m of [this.face, this.shirt]) {
      m.receiveShadow = true
      m.frustumCulled = false
    }
    bone.head.add(this.face)
    bone.torso.add(this.shirt)
    // Turned first and tipped after, so that `rotation.y` is always the way they face.
    this.root.rotation.order = 'YXZ'
    this.root.add(this.body)
    scene.add(this.root, this.cape.mesh)
  }
  /** The meshes it is drawn with, and which of its bones each piece in them goes with. */
  get batches() {
    return this.clothes.batches
  }
  /** What it has on. */
  get wears() {
    return this.look
  }
  /** Undoes what `over` may have done to its shape. */
  unbent() {
    this.body.scale.setScalar(1)
  }
  /** For the sun's shadows. */
  get materials() {
    return [...Object.values(this.finish), this.face.material, this.shirt.material, this.cape.outside, this.cape.lining]
  }

  /** Whether any of it that is drawn passes this test. */
  some(test: (shape: THREE.BufferGeometry, world: THREE.Matrix4) => boolean) {
    return this.clothes.some(test)
  }
  /** Changes clothes. */
  wear(l: Look, kit: Worn[] = []) {
    this.performance.reset(l)
    this.look = l
    this.held = itemOf('held', l.held[0])
    this.robe = !!itemOf('legs', l.legs[0])?.robe
    this.wing.wear(l.glider[0])
    this.clothes.wear([...worn(this.assets, l, true), ...gear(this.assets), ...kit])
    this.boots = new Float32Array(CORNERS.length * 4 + (this.clothes.back?.length ?? 0))
    this.face.visible = faceShows(l)
    this.shirt.visible = shirtShows(l)
    const sheets = this.prints.wear(l)
    this.sheets?.release()
    this.sheets = sheets
    this.face.material.map = sheets.faces[0]
    this.shirt.material.map = sheets.shirt
    this.blinks = canBlink(l)
    this.cape.wear(l)
    this.sync()
  }
  dispose() {
    this.performance.dispose()
    this.clothes.dispose()
    this.scene.remove(this.root, this.cape.mesh)
    this.sheets?.release()
    this.sheets = undefined
    for (const m of this.materials) m.dispose()
    for (const p of [this.face, this.shirt]) p.geometry.dispose()
    this.cape.dispose()
  }
  /** Where the jets of a jet pack or rocket point out, if one is on. */
  get jets() {
    return (this.sit <= 0.4 && NOZZLES[this.look?.back[0] ?? '']) || []
  }

  /** Whether wings, or a tall canopy held up to be looked at, need more room. */
  get wide() {
    if (!this.look) return false
    return !!itemOf('back', this.look.back[0])?.wide || (this.showing && this.wing.furled)
  }
  /** Where a winch's rope leaves it. */
  muzzle(side: number, out: THREE.Vector3) {
    return out
      .set(side * Math.sin(BODY.splay) * TIP[0], -Math.cos(BODY.splay) * TIP[0], -TIP[1])
      .applyMatrix4((side < 0 ? this.bone.handL : this.bone.handR).matrixWorld)
  }
  /** Reaches out when placing or removing a part. */
  reach() {
    this.place = 1
  }

  /** Whether a sword that goes with a bow is out. Away from battles it always is. */
  sword = true
  /** The string for an equipped ranger is drawn between the two hands in battle. */
  get liveBow() {
    return !this.performance.active && !!this.over && this.look?.held[0] === 'hunter'
  }
  /** Lights the whole figure up for a moment, from 0 to 1, when a blow lands. */
  flash(k: number) {
    if (k === this.lit) return
    this.lit = k
    for (const m of [
      this.finish.plastic,
      this.finish.metal,
      this.face.material,
      this.shirt.material,
    ] as THREE.MeshPhysicalMaterial[])
      m.emissive.setScalar(k * 0.75)
  }
  /** Puts a bright edge around the figure, or takes it off. */
  edged(on: boolean) {
    this.clothes.edged(on && this.root.visible)
  }
  /** Makes the whole figure see-through. */
  fade(k: number) {
    if (k === this.shown) return
    this.shown = k
    seeThrough(
      [
        this.finish.plastic,
        this.finish.metal,
        this.cape.outside,
        this.cape.lining,
        this.face.material,
        this.shirt.material,
      ],
      k,
    )
  }
  /** Hides everything while somebody else stands in for it. */
  rest_() {
    this.clothes.hide()
    this.cape.mesh.visible = false
  }
  private sync() {
    const riding = this.ride > 0.3
    this.root.updateMatrixWorld(true)
    this.clothes.follow(this.root.visible, {
      sat: this.sit > 0.4,
      riding,
      busy:
        this.swim.active ||
        this.performance.active ||
        riding ||
        this.astride > 0.3 ||
        (this.open > 0.05 && !this.showing),
      gliding: this.wing.out > 0,
      sword: this.sword,
      bow: this.look?.held[0] === 'hunter',
      drawn: this.liveBow,
    })
  }

  /** Where they are this frame. The view looks from here, so it has to be known before the camera is placed. */
  stand(c: Person, sim: Sim, fitting = false) {
    const seat = c.seat && sim.build.parts.get(c.seat.id) // it may have been taken away since the last step
    if (seat) {
      const l = seat.links[0]
      sim.bodyPose(l.group, _p, _q)
      this.root.position.copy(l.pos).add(_off.copy(SAT).applyQuaternion(l.quat)).applyQuaternion(_q).add(_p)
      this.root.quaternion.copy(_q).multiply(l.quat)
      c.yaw = _euler.setFromQuaternion(this.root.quaternion, 'YXZ').y
    } else {
      this.root.position.lerpVectors(c.prev, c.pos, sim.alpha)
      this.root.quaternion.setFromAxisAngle(_UP, c.yaw)
      if (!fitting && carried(c)) this.root.quaternion.premultiply(_q.setFromUnitVectors(_UP, c.normal))
    }
  }
  /** How far the arms swing at this speed: 1 at a full run. */
  private get stride() {
    return (Math.min(1, this.speed / 2.5) * (0.62 + Math.min(1, this.speed / 7) * 0.32) * (1 - this.air)) / 0.94
  }
  private idle(dt: number) {
    const b = this.bone,
      tuck = this.stride
    // Wings beat in the air and breathe on the ground; the key winds as you go.
    const beat =
      Math.sin(this.time * (this.air > 0.2 ? 11 : 1.6)) * (this.air > 0.2 ? 0.42 : 0.07) +
      0.08 -
      this.sit * 0.3 -
      tuck * TUCK
    b.wingR.rotation.y = beat
    b.wingL.rotation.y = -beat
    b.wingR.rotation.z = tuck * LIFT
    b.wingL.rotation.z = -tuck * LIFT
    b.key.rotation.z -= dt * (0.5 + this.speed * 1.6)
    if (this.blinks) {
      this.nextBlink -= dt
      if (this.nextBlink < -0.13) this.nextBlink = 1.6 + Math.random() * 3.4
    }
  }
  private reachForCompanion(c: Person) {
    if (!this.gesture || this.performance.active || this.over || this.speed >= 1) return
    if (c.seat || c.saddle || carried(c) || c.swimming || this.swim.active || c.flying || c.gliding) return
    reach(this.bone, this.body, this.root, this.gesture)
    this.reaching = true
  }
  /** Poses the figure as its cast wants it, with as much of the gait as that leaves room for. */
  private posed(sim: Sim, dt: number) {
    const { walk, over, lent, bone } = this
    over?.(bone, this.body)
    if (!over || !lent) {
      walk.own()
      return
    }
    // In the water nobody is on their feet. Whoever is down, or in the middle of a leap, stays as they are posed.
    if (this.swim.active && lent.legs > 0.5) {
      walk.weight = 0
      walk.own()
      this.swim.pose(bone, this.body)
      return
    }
    this.under ??= new Under(sim)
    walk.lend(bone, this.body, this.root, lent, this.robe, dt, this.time, this.under)
    if (dt && walk.weight) this.gait.follow(walk.swing, walk.stride.plant)
  }
  /** Hangs the cape from the shoulders as they now are. */
  private drape(c: Person, dt: number, still: boolean) {
    const b = this.bone
    // Standing on the back of a creature is on foot too. It comes at once with the ground: a landing is over in a few pictures.
    const foot = !(c.seat || c.swimming || c.flying || c.gliding || c.roost?.riding || c.perch?.riding || c.saddle)
    this.foot = THREE.MathUtils.clamp(this.foot + (foot ? (c.grounded ? 30 : 5) : -5) * dt, 0, 1)
    const back = Math.max(-b.legL.rotation.x, -b.legR.rotation.x, this.walk.back * this.walk.weight, 0) * (1 - this.sit)
    _lean.multiplyMatrices(this.body.matrixWorld, this.walk.spine)
    // The back of a swimmer lies level. Which way it faces is lost if it rolls as well, and the cape flies over their head.
    if (this.swim.roll) _lean.multiply(_into.makeRotationY(-this.swim.roll))
    if (this.foot) {
      _into.copy(_lean).invert()
      let n = 0
      for (const side of ['L', 'R'])
        for (const [up, far] of CORNERS) {
          _corner.set(0, up, far).applyMatrix4(b[`boot${side}`].matrixWorld).applyMatrix4(_into)
          this.boots[n++] = _corner.y
          this.boots[n++] = _corner.z
        }
      const { back } = this.clothes
      if (back)
        for (let i = 0; i < back.length; i += 2) {
          _corner
            .set(0, back[i], back[i + 1])
            .applyMatrix4(b.hips.matrixWorld)
            .applyMatrix4(_into)
          this.boots[n++] = _corner.y
          this.boots[n++] = _corner.z
        }
    }
    this.cape.update(
      b.torso.matrixWorld,
      _lean,
      this.root.matrixWorld,
      {
        // How far a leg turns says little of one with a bent knee, so on foot the cape goes by the boots themselves.
        leg: Math.min(1, back) * (1 - this.foot),
        boots: this.foot ? this.boots : [],
        sit: this.sit,
        ground: !c.seat && (c.grounded || still),
        tall: this.robe && !c.seat,
        foot: this.foot,
      },
      dt,
      this.time,
      this.root.visible,
    )
  }
  /** What the legs have to know of the rest. Whatever poses the whole figure, or carries it, has them to itself. */
  private going(c: Person, sim: Sim, still: boolean, busy: boolean): Going {
    return {
      walking: !this.over && !busy && !this.showing && !c.seat && !c.swimming && !c.flying && !c.gliding && !carried(c),
      grounded: c.grounded || still,
      rising: c.vel.y,
      squash: this.squash,
      arms: [1, 1],
      robe: this.robe,
      wish: c.vel,
      sure: c === sim.character,
      aside: c !== sim.character || sim.character.face !== null,
      pitch: 0,
    }
  }
  /** Moves on whoever is in the water, up to the waist or all of them. */
  private bathe(c: Person, sim: Sim, dt: number, pitch: number, { walking, arms, robe }: Going, fitting: boolean) {
    const { x, y, z } = this.root.position,
      swimming = c.swimming && !c.seat && !fitting,
      afoot = walking && c.grounded && !fitting,
      depth = swimming || afoot || this.swim.active ? (waterAt(sim.build, x, z, sim.time) - y) / this.root.scale.y : 0
    this.swim.step(c, { swimming, depth, afoot, arms, robe, dt, pitch })
  }
  /** Takes the next step, over ground that may itself be moving. */
  private onFoot(c: Person, sim: Sim, going: Going, dt: number, fitting: boolean) {
    const { walk } = this,
      at = this.root.position
    if (this.over && this.lent) return
    if (fitting) walk.weight = 0
    if (fitting || (!going.walking && !walk.weight)) return
    this.under ??= new Under(sim)
    const drift = dt && c.grounded ? this.under.drift(at, dt) : null
    if (drift) walk.stride.carry(...drift)
    walk.move(this.root, going, dt, this.under.at, spot => this.under!.room(spot))
    if (dt && walk.weight > 0.5) this.gait.follow(walk.swing, walk.stride.plant)
  }
  update(
    c: Person,
    sim: Sim,
    dt: number,
    aimPitch: number,
    building: boolean,
    steer: number,
    pose: 'play' | 'paused' | 'wardrobe' = 'play',
    player: number | null = null,
  ) {
    const still = pose !== 'play',
      fitting = pose === 'wardrobe'
    this.time += dt
    const b = this.bone,
      damp = (k: number) => 1 - Math.exp(-k * dt)
    if (this.reaching) {
      restEmote(b, this.body)
      this.reaching = false
    }
    release(b)
    this.walk.rest(b, this.body)
    this.swim.rest(b)
    const move = !still && player !== null ? sim.emotes.playing.get(player) : undefined
    this.performance.prepare(
      b,
      this.body,
      move,
      sim.time,
      !still && !this.over && c.grounded && !c.seat && !c.swimming && !carried(c),
    )
    const seated = !!c.seat,
      riding = !!c.perch?.riding,
      pull = riding ? c.perch!.worm.pull : 0
    this.ride += ((riding ? 1 : 0) - this.ride) * damp(9)
    this.open += ((c.gliding || this.showing ? 1 : 0) - this.open) * damp(c.gliding ? 9 : 16)
    this.wing.move(c.gliding || this.showing, dt)
    const bird = c.roost?.riding ? c.roost : c.saddle
    this.astride += ((bird ? 1 : 0) - this.astride) * damp(8)
    this.sit += ((seated ? 1 : 0) - this.sit) * damp(12)
    this.stand(c, sim, fitting)
    const flat = seated ? 0 : Math.hypot(c.vel.x, c.vel.z)
    this.speed += (flat - this.speed) * damp(12)
    this.air +=
      ((c.grounded || (still && !c.flying) || seated || c.swimming || c.gliding ? 0 : c.flying ? 0.3 : 1) - this.air) *
      damp(10)
    if (c.landed > 1.5) this.squash = Math.min(1, c.landed / 9)
    this.squash *= Math.exp(-9 * dt)
    this.place *= Math.exp(-7 * dt)
    if (c.gliding) this.speed *= Math.exp(-14 * dt)
    // Pausing can freeze a stride at full speed. The fitting pose must not consume or change that motion.
    if (fitting) {
      this.speed = this.air = this.squash = this.place = 0
      this.sit = this.ride = this.astride = 0
      if (!this.showing) this.open = this.wing.out = 0
    }
    const otherRate = c.flying ? 0.5 : c.swimming ? 2.2 : seated || riding || bird || c.gliding ? 3.1 : 0
    this.gait.advance(this.speed, dt, c.grounded && flat > 0.4 && !still, otherRate)
    const going = this.going(c, sim, still, !!move)
    this.onFoot(c, sim, going, still ? 0 : dt, fitting)
    const { swing: swingPhase, rise } = this.gait
    const l = this.look!,
      robe = this.robe,
      held = CARRY[l.held[0]] ?? 0,
      shield = this.held?.shield
    this.carry += ((held && !seated ? 1 : 0) - this.carry) * damp(12)
    const run = Math.min(1, this.speed / 7),
      swing = swingPhase * 0.94 * this.stride
    const idle = fitting ? 0 : Math.sin(this.time * 1.7) * 0.02 * (1 - Math.min(1, this.speed))
    if (fitting) this.lean = 0
    else this.lean += (run * 0.16 - this.lean) * damp(8)
    this.body.position.x = this.body.position.z = 0
    this.body.position.y =
      rise * Math.min(1, this.speed / 3) * (1 - this.air) -
      this.squash * 0.1 +
      (!fitting && c.flying ? Math.sin(this.time * 2.2) * 0.04 : 0)
    this.body.rotation.set(-this.lean * (1 - this.sit), 0, swingPhase * 0.035 * Math.min(1, this.speed / 3))
    // Legs that swing further than this come through a robe.
    const step = robe ? 0.35 : 1,
      loose = 1 - this.carry * 0.75
    b.legL.rotation.x = step * swing + this.air * 0.5 * step
    b.legR.rotation.x = step * -swing - this.air * 0.35 * step
    settle(b, this.sit)
    const hold = building && !seated ? 0.55 : 0
    b.armL.rotation.x =
      (-swing * 0.9 * (shield ? loose : 1) + idle + (shield ? this.carry * 0.35 : 0)) * (1 - this.sit) +
      this.sit * (1.1 + steer * 0.3) +
      this.air * 0.9 * (shield ? loose : 1)
    b.armR.rotation.x =
      (swing * 0.9 * loose - idle + held * this.carry) * (1 - this.sit) * (1 - hold) +
      this.sit * (1.1 - steer * 0.3) +
      this.air * 0.9 * loose +
      hold * (1 + aimPitch * 0.8) +
      this.place * 1.1
    b.armL.rotation.y = b.armR.rotation.y = 0
    // Reaching for something can stretch them.
    b.armL.scale.y = b.armR.scale.y = 1
    b.armL.rotation.z = -this.air * 0.5
    b.armR.rotation.z = this.air * 0.5
    this.wing.pose()
    hang(b, this.body, this.open, c, this.showing, this.time, step)
    if (!this.showing) this.wing.trim(this.body.rotation.x, c.nose)
    haul(b, this.body, this.ride, pull, this.time, c.perch?.riding ? c.perch.since : 0)
    b.legL.rotation.z = b.legR.rotation.z = 0
    const mount = c.roost?.riding ? c.roost.eagle : c.saddle
    jockey(b, this.body, this.astride, mount?.bank ?? 0, mount?.nose ?? 0, this.time)
    drive(b.armL, b.handL, -1, this.sit, steer)
    drive(b.armR, b.handR, 1, this.sit, steer)
    b.torso.rotation.y = swing * 0.12 * (this.over && this.lent ? 1 : 1 - this.walk.weight) - this.place * 0.2
    b.head.rotation.set(
      (seated ? 0 : aimPitch * 0.45) + this.lean * 0.7 + idle + (this.showing ? 0 : this.open * LOOK_UP),
      -swing * 0.1 - steer * this.sit * 0.35,
      0,
    )
    b.head.position.y = this.rest.head.y + idle * 0.3
    // Whatever carries them has its wheel, bar or winches across the hands as they are modeled, and a glider's bar the other way around.
    const free = 1 - Math.max(this.sit, this.open, this.ride, this.astride)
    const over = PALM.over * this.open
    palmTurn(1, THREE.MathUtils.lerp(PALM.in, PALM.carry, this.carry) * free + over, b.handR.quaternion)
    palmTurn(-1, (this.held?.both ? PALM.carry : PALM.in) * free + over, b.handL.quaternion)
    going.arms = [shield ? loose : 1, (1 - this.carry) * (1 - hold) * (1 - Math.min(1, this.place * 1.5))]
    going.pitch = aimPitch
    if (!this.over || !this.lent) this.walk.pose(b, this.body, this.root, going, this.time, this.under)
    this.idle(dt)
    if (this.ride > 0.01) {
      const k = this.ride
      b.torso.rotation.y = -pull * 0.34 * k
      b.head.rotation.y = pull * 0.12 * k
    }
    const m = this.face.material
    m.map = this.sheets!.faces[this.blinks && this.nextBlink < 0 ? 1 : 0]
    this.bathe(c, sim, still && !fitting ? 0 : dt, aimPitch, going, fitting)
    if (!this.over || !this.lent) this.swim.pose(b, this.body)
    if (!move && !still) this.reachForCompanion(c)
    this.posed(sim, still ? 0 : dt)
    this.performance.play(b, this.body, l, m, move, sim.time, c.yaw)
    if (move?.move === 'dance' && this.blinks && this.nextBlink < 0) m.map = this.sheets!.faces[1]
    this.sync()
    this.drape(c, dt, still)
  }
}
