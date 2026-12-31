import { kickBall } from '../../core/football/kicking.ts'
import { atPosts } from '../../core/football/match.ts'
import * as T from 'three'
import { ball, clamp, team, touchdown, type Field } from '../../core/football/field.ts'
import type { Assets } from '../assets.ts'
import { canvasTexture, drawFaceSheet, faceGeometry, skeleton, worn, type Worn } from '../dress.ts'
import { limbs } from '../figure/joints.ts'
import { equipment, shirt } from './athletes.ts'
import { openHand } from './hands.ts'
import { NUMBER, onPads } from './kit.ts'
import { LOWEST } from './rig.ts'
import { canvas, letters, COLORS } from './paint.ts'
import { grid, YARD } from './scale.ts'

const places = [-29, -25.4, -22.5, -18.8, -7, -4.1, 0.9, 5, 8, 19.4, 22.9, 26.6, 29.7]
const mat = new T.Matrix4()
const print = onPads(-1)
const v = new T.Vector3(),
  ballPoint = new T.Vector3()

/** One set of draw calls for a group sharing the same wardrobe. `bends`: with limbs in pieces that a gait can bend. */
export function batchKits(uniforms: Worn[][], rig: ReturnType<typeof skeleton>, bends = false) {
  // The island wardrobe also carries a folded glider and its rigging.
  const rows = uniforms.map(row =>
    row
      .filter(p => p.slot !== 'glider' && !p.stow)
      .flatMap(p =>
        (bends ? limbs(p) : [[p.bone, p.geometry] as const]).map(([bone, geometry]) => ({
          bone,
          geometry,
          color: p.color,
        })),
      ),
  )
  const shapes = [...new Set(rows.flat().map(p => p.geometry))]
  const bodies = new T.BatchedMesh(
    rows.flat().length,
    shapes.reduce((n, g) => n + g.attributes.position.count, 0),
    shapes.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count), 0),
    new T.MeshLambertMaterial({ vertexColors: true }),
  )
  bodies.frustumCulled = bodies.perObjectFrustumCulled = bodies.sortObjects = false
  const indices = new Map(shapes.map(g => [g, bodies.addGeometry(g)]))
  const ids = rows.map(row =>
    row.map(p => {
      const id = bodies.addInstance(indices.get(p.geometry)!)
      bodies.setColorAt(id, p.color)
      return { joint: rig.bone[p.bone], id }
    }),
  )

  return { bodies, ids }
}
/** Reserve players share one set of pads and one rig. Their world transforms are copied to
 * a batch so another two teams don't double the number of calls to the graphics driver. */
export class Bench {
  private bodies: T.BatchedMesh
  private readonly rig = skeleton()
  private readonly side: number
  private readonly faces: T.InstancedMesh
  private readonly signs: T.InstancedMesh
  private readonly shadows: T.InstancedMesh
  private readonly ids: { joint: T.Object3D; id: number }[][]
  private readonly field: T.Group
  private readonly sign: number
  private cheer = 0
  constructor(a: Assets, root: T.Group, t: number) {
    this.field = root
    this.side = t
    this.sign = t ? 1 : -1
    const kit = equipment(a, t)
    const count = places.length
    const rows = places.map((_, i) => [...worn(a, shirt(t * 11 + (i % 11))), ...kit])
    ;({ bodies: this.bodies, ids: this.ids } = batchKits(rows, this.rig))
    const map = canvasTexture(drawFaceSheet(shirt(t * 11 + 3)))
    this.faces = new T.InstancedMesh(faceGeometry(), new T.MeshBasicMaterial({ map, alphaTest: 0.32 }), count)
    const signs = canvas(192, 168)
    letters(signs.g, t ? 'SP' : 'TD', 96, 93, 154, '#fff', COLORS[t][2], 12)
    this.signs = new T.InstancedMesh(
      new T.PlaneGeometry(NUMBER.w, NUMBER.h),
      new T.MeshBasicMaterial({ map: signs.map, alphaTest: 0.38 }),
      count,
    )
    this.shadows = new T.InstancedMesh(
      new T.CircleGeometry(0.49, 12).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x061527, transparent: true, opacity: 0.42, depthWrite: false }),
      count,
    )
    for (const x of [this.faces, this.signs, this.shadows]) x.frustumCulled = false
    root.add(this.bodies, this.faces, this.signs, this.shadows)
  }
  update(s: Field, c: T.Camera, time: number, dt: number, still: boolean) {
    const { root, bone: b } = this.rig,
      t = this.side,
      side = this.sign
    const p = (s.kick && kickBall(s)) || (s.flight ? ball(s.flight) : s.players[s.carrier])
    const dir = 1 - 2 * s.offense
    const target = ballPoint.set(p.x * YARD * dir, 1, grid(p.y) * dir)
    const attack = team(s.carrier) === t
    const dead = s.phase === 'dead'
    const score = touchdown(s)
    const won = benchResult(s, attack)
    const turn = !!s.kick && s.kick.stage === 'return'
    const running = turn ? s.kick!.caught - p.y > 17 : s.picked || (!s.kick && p.y > s.line)
    const urge = dead
      ? won
        ? score
          ? 1
          : 0.8
        : won === false
          ? -0.73
          : 0
      : s.phase === 'live' && attack && running
        ? 0.67
        : 0
    this.cheer += (urge - this.cheer) * (1 - Math.exp(-dt * (urge > 0 ? 5 : 2.3)))
    const cheer = still ? 0 : this.cheer
    let count = 0
    for (const [i, z] of places.entries()) {
      const x = side * (26.84 + 0.49 * Math.sin(i * 3.78 + t))
      v.set(x, 1, z).applyMatrix4(this.field.matrixWorld).applyMatrix4(c.matrixWorldInverse)
      const draw = v.z < -1.2 && Math.abs(v.x) < -v.z * 1.2 + 2 && v.z > -53
      for (const { id } of this.ids[i]) this.bodies.setVisibleAt(id, draw)
      if (!draw) continue
      const near = clamp(1 - Math.hypot(x - target.x, z - target.z) / 18, 0, 1)
      const watching = s.phase === 'live' && !still ? near : 0
      const phase = i * 4.7 + time * (6.55 + (i % 5) * 0.83)
      const gasp = clamp(-cheer * 1.42 - (i % 4) * 0.083, 0, 1)
      const energy = clamp(cheer * 1.55 - 0.06 * (i % 6) + watching * 0.53, 0, 1)
      const pump = energy * (0.82 + 0.18 * Math.sin(phase))
      const jump = still ? 0 : Math.max(0, Math.sin(phase * 0.89)) ** 1.65 * energy * (i % 3 ? 0.18 : 0.05)
      const look = Math.atan2(x - target.x, z - target.z)
      const angle = (side * Math.PI) / 2
      const turn = clamp(look - angle, -1.16, 1.16)
      root.rotation.set(
        watching * 0.14,
        angle + turn * 0.45 + Math.sin(i * 3) * 0.13,
        0.035 * pump * Math.cos(phase),
        'YXZ',
      )
      root.position.set(x - side * 0.29 * watching, jump, z)
      root.scale.setScalar(1.15 + 0.042 * (i % 4))
      b.head.rotation.set(0.23 * energy - 0.055 - 0.15 * watching + 0.027 * Math.sin(time * 2 + i), turn * 0.54, 0)
      b.armL.rotation.set(
        0.17 + (0.22 + Math.sin(i) * 0.21) * watching + pump * (i % 4 === 0 ? 0.95 : 2.45),
        0,
        -0.07 - 0.31 * energy,
      )
      b.armR.rotation.set(0.17 + 0.76 * watching + pump * (i % 5 === 0 ? 0.59 : 2.07), 0, 0.16 + 0.32 * energy)
      if (gasp > 0) {
        b.head.rotation.x += 0.36 * gasp
        if (i % 3 === 0) {
          b.armL.rotation.x += gasp * 2.78
          b.armR.rotation.x += gasp * 2.78
        } else if (i % 3 === 1) {
          b.armR.rotation.x += 1.39 * gasp
          b.armR.rotation.z += 0.73 * gasp
          b.armL.rotation.z -= 1.14 * gasp
        } else {
          b.head.rotation.x -= 0.72 * gasp
          b.head.rotation.y += 0.29 * Math.sin(phase) * gasp
        }
      }
      b.head.rotation.x = Math.max(LOWEST, b.head.rotation.x)
      openHand(b.handL, -1, b.armL.rotation.x)
      openHand(b.handR, 1, b.armR.rotation.x)
      b.legL.rotation.x = jump * 1.7
      b.legR.rotation.x = -jump * 1.4
      root.updateMatrixWorld()
      for (const { id, joint } of this.ids[i]) this.bodies.setMatrixAt(id, joint.matrixWorld)
      this.faces.setMatrixAt(count, b.head.matrixWorld)
      this.signs.setMatrixAt(count, mat.multiplyMatrices(b.torso.matrixWorld, print))
      this.shadows.setMatrixAt(count, mat.makeTranslation(root.position.x, 0.009, z))
      count++
    }
    this.bodies.visible = !!count
    for (const x of [this.faces, this.signs, this.shadows]) {
      x.count = count
      x.instanceMatrix.needsUpdate = true
    }
  }
}

function benchResult(s: Field, attack: boolean) {
  if (touchdown(s) || s.result === 'Two points' || s.result === 'Defensive two') return attack
  if (atPosts(s.unit)) return (s.result === 'Field goal' || s.result === 'Extra point') === attack
  if (s.result === 'Turnover on downs' || s.result === 'Safety' || s.result === 'Try failed') return !attack
  if (s.result === 'Blocked kick') return !attack
  if (s.kick) return s.gain >= (s.unit === 'punt' ? 14 : 30) ? attack : null
  if (s.picked) return attack
  if (s.result === 'First down') return attack ? true : null
  if (s.result === 'Sack' || s.result === 'Incomplete' || s.result === 'Intentional grounding')
    return !attack ? true : null
  return null
}
