import * as T from 'three'
import { ball, clamp, touchdown, type Field } from '../../core/football/field.ts'
import { atPosts } from '../../core/football/match.ts'
import { kickBall } from '../../core/football/kicking.ts'
import { rest } from '../../core/football/moments.ts'
import { lookOf } from '../../core/look.ts'
import type { Assets } from '../assets.ts'
import { canvasTexture, drawFaceSheet, faceGeometry, skeleton, worn } from '../dress.ts'
import { PALM, palmTurn } from '../figure/hands.ts'
import { straighten } from '../figure/limb.ts'
import { Walk } from '../figure/walk.ts'
import type { Under } from '../figure/ground.ts'
import { batchKits } from './bench.ts'
import { wrap } from './kit.ts'
import { canvas } from './paint.ts'
import { grid, YARD } from './scale.ts'

const back = new T.Matrix4().makeRotationY(Math.PI)
const tmp = new T.Matrix4()
const spot = new T.Vector3()
/** The field is flat, so nobody has to look for what is under the boots. */
const NOWHERE = null as unknown as Under,
  WALKS = { legs: 1, arms: 1, floor: 0 }
/** How soon an official comes to a stop where they want to be, per second, and how fast and how slow they go, in yards a second. */
const EAGER = 4,
  FAST = 10,
  SLOW = 1.6
const kit = (i: number) =>
  lookOf({
    head: i === 0 ? 'cap white black' : 'cap black white',
    gaze: 'iris',
    brows: 'soft',
    mouth: 'calm',
    skin: 'plain ' + ['umber', 'honey', 'peach', 'chestnut'][i],
    shirt: 'plain white black',
    trousers: 'plain black white',
    boots: 'plain black',
  })

function stripes() {
  const { g, map } = canvas(480, 440)
  g.fillStyle = '#f1f4f7'
  g.fillRect(0, 0, 480, 440)
  g.fillStyle = '#08132c'
  for (let x = 15; x < 480; x += 80) g.fillRect(x, 0, 42, 440)
  g.beginPath()
  g.moveTo(123, 0)
  g.lineTo(358, 0)
  g.lineTo(240, 106)
  g.fill()
  g.fillRect(211, 92, 54, 77)
  g.fillStyle = '#cce6f3'
  g.fillRect(220, 95, 36, 51)
  g.fillStyle = '#b21b2c'
  g.fillRect(82, 80, 63, 59)
  g.fillStyle = '#fff'
  g.fillRect(97, 104, 33, 11)
  return map
}

/** Two wing officials track the spot. On placement kicks the other two watch
 * the flight from just behind each upright, then signal together. */
export class Officials {
  private readonly rig = skeleton()
  /** What the gait lowers and tips, with every bone in it. */
  private readonly body = new T.Group()
  /** The gait of each of the two on the wings. The other two stand. */
  private readonly walks = [new Walk(), new Walk()]
  private readonly kits: ReturnType<typeof batchKits>
  private readonly face = new T.InstancedMesh(
    faceGeometry(),
    new T.MeshBasicMaterial({ map: canvasTexture(drawFaceSheet(kit(1))), alphaTest: 0.33 }),
    4,
  )
  private readonly shirt = new T.InstancedMesh(
    wrap(),
    new T.MeshLambertMaterial({ map: stripes(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    8,
  )
  private readonly shade = new T.InstancedMesh(
    new T.CircleGeometry(0.436, 16).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x091e23, transparent: true, opacity: 0.35, depthWrite: false }),
    4,
  )
  private readonly line = [0, 0]
  /** How far each of the two on the wings has turned to run along the line, from -1 to 1. */
  private readonly turned = [0, 0]
  private snap = -1
  constructor(a: Assets, root: T.Group) {
    this.kits = batchKits(
      [0, 1, 2, 3].map(i => worn(a, kit(i))),
      this.rig,
      true,
    )
    this.body.add(...this.rig.root.children)
    this.rig.root.add(this.body)
    for (const p of [this.face, this.shirt, this.shade]) p.frustumCulled = false
    // Their signals are made with flat hands, edge on.
    palmTurn(-1, PALM.in, this.rig.bone.handL.quaternion)
    palmTurn(1, PALM.in, this.rig.bone.handR.quaternion)
    root.add(this.kits.bodies, this.face, this.shirt, this.shade)
  }
  update(s: Field, cam: T.Camera, t: number, dt: number, still: boolean) {
    const active = s.phase !== 'over' && s.phase !== 'lobby'
    const { bodies, ids } = this.kits
    const { root, bone: b } = this.rig
    const p = (s.kick && kickBall(s)) || (s.flight ? ball(s.flight) : s.players[s.carrier])
    const dead = s.phase === 'dead'
    const posts = atPosts(s.unit)
    const good =
      touchdown(s) ||
      s.result === 'Field goal' ||
      s.result === 'Two points' ||
      s.result === 'Defensive two' ||
      s.result === 'Extra point'
    const no = posts || s.result === 'Incomplete' || s.result === 'Intentional grounding' || s.result === 'Try failed'
    const rise = dead ? (still ? 1 : T.MathUtils.smoothstep(rest(s) - s.left, 0.13, 0.51)) : 0
    const wipe = still ? 0.99 : Math.cos((rest(s) - s.left) * 12)
    let count = 0
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1,
        end = i >= 2
      const mark = clamp(p.y + (dead ? 0 : s.picked ? -2 : 2), 0, 100)
      let rate = 0
      if (!end) {
        if (this.snap !== s.snap || still || s.phase === 'huddle' || s.phase === 'set') this.line[i] = mark
        const diff = mark - this.line[i]
        // They slow down on the way there, and take the last step at a walk.
        const most = clamp(Math.abs(diff) * EAGER, SLOW, FAST) * dt
        this.line[i] += clamp(diff, -most, most)
        // They turn toward where they run, and look at the play over a shoulder.
        const goes = still ? 0 : clamp((diff * EAGER) / 2.2, -1, 1)
        rate = this.turned[i] += (goes - this.turned[i]) * (still ? 1 : 1 - Math.exp(-dt * 9))
      }
      const x = side * (end ? 3.36 : 25.04)
      const z = end ? grid(110) - 0.86 : grid(this.line[i])
      spot.set(x, 1, z).applyMatrix4(this.shade.parent!.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
      const show = active && (!end || posts) && spot.z < -0.86 && Math.abs(spot.x) < -spot.z * 1.35 + 2 && spot.z > -64
      for (const u of ids[i]) bodies.setVisibleAt(u.id, show)
      if (!show) continue
      const angle = end ? Math.PI : (side * Math.PI) / 2
      const follow = Math.atan2(x - p.x * YARD, z - grid(p.y))
      const turn = end ? -side * 0.23 : clamp(follow - angle, -1, 1)
      const chest = angle + turn * 0.36 * (1 - Math.abs(rate)) - side * 1.35 * rate
      root.position.set(x, 0, z)
      root.rotation.set(0, chest, 0)
      root.scale.setScalar(1.076)
      this.body.position.set(0, 0, 0)
      this.body.rotation.set(-0.1 * Math.abs(rate), 0, 0)
      straighten(b)
      b.head.rotation.set(end && s.phase === 'live' ? 0.53 : -0.09, turn * 0.55 + side * 1.05 * rate, 0)
      b.legL.rotation.set(0, 0, 0)
      b.legR.rotation.set(0, 0, 0)
      const pump = good ? 2.93 * rise : no ? rise * 0.54 : 0
      const signal = no && !good ? rise * (0.81 + 0.59 * wipe) : 0
      b.armL.rotation.set(0.14 + pump, 0, -0.09 - signal)
      b.armR.rotation.set(0.14 + pump, 0, 0.09 + signal)
      // Down the field, with the arm on that side.
      if (dead && s.result === 'First down')
        (side < 0 ? b.armL : b.armR).rotation.set(1.49 * rise, -side * 1.51 * rise, side * 0.06, 'YXZ')
      // Arms that signal are not the gait's.
      WALKS.arms = 1 - rise
      if (!end) this.walks[i].lend(b, this.body, root, WALKS, false, still ? 0 : dt, t, NOWHERE)
      root.updateMatrixWorld()
      for (const u of ids[i]) bodies.setMatrixAt(u.id, u.joint.matrixWorld)
      this.face.setMatrixAt(count, b.head.matrixWorld)
      this.shirt.setMatrixAt(count * 2, b.torso.matrixWorld)
      this.shirt.setMatrixAt(count * 2 + 1, tmp.multiplyMatrices(b.torso.matrixWorld, back))
      this.shade.setMatrixAt(count, tmp.makeTranslation(x, 0.019, z))
      count++
    }
    this.snap = s.snap
    bodies.visible = count > 0
    for (const p of [this.face, this.shirt, this.shade]) {
      p.count = count * (p === this.shirt ? 2 : 1)
      p.instanceMatrix.needsUpdate = true
    }
  }
}
