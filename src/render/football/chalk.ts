import * as T from 'three'
import {
  control,
  jumpNow,
  loose,
  team,
  SIDE,
  COUNT,
  side,
  assigned,
  qb,
  pos,
  type Field,
} from '../../core/football/field.ts'
import { catchCue } from '../../core/football/receiver.ts'
import { call, route } from '../../core/football/plays.ts'
import { assignment, type Assignment } from '../../core/football/pursuit.ts'
import { grid, YARD } from './scale.ts'
import { COLORS } from './paint.ts'

const gold = 0xffd220,
  mint = 0x52ffd3
const MAX_SEG = 11 * 6
export function flat(w: number, h: number, color: number | string) {
  return new T.Mesh(
    new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color, depthWrite: false }),
  )
}
function ring(color: number | string, r: number, width: number) {
  return new T.Mesh(new T.RingGeometry(r - width, r, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color }))
}
function arrowGeometry(w: number) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, -w * 0.77, -w * 0.52, 0, w * 0.47, 0, 0, w * 0.23, w * 0.52, 0, w * 0.47], 3),
  )
  g.setIndex([0, 1, 2, 2, 3, 0])
  return g
}
export function stripe(color: number) {
  const pad = new T.Group()
  const dark = flat(SIDE * 2 * YARD, 0.3, 0x071830),
    line = flat(SIDE * 2 * YARD, 0.172, color)
  dark.renderOrder = 2
  line.renderOrder = 3
  line.position.y = 0.008
  pad.add(dark, line)
  return pad
}
const a = new T.Vector3(),
  b = new T.Vector3(),
  _m = new T.Matrix4(),
  _q = new T.Quaternion(),
  _p = new T.Vector3(),
  _s = new T.Vector3(),
  _y = new T.Vector3(0, 1, 0),
  _c = new T.Color()

export class Chalk {
  readonly root = new T.Group()
  private readonly here = stripe(0x238cff)
  private readonly gain = stripe(gold)
  private readonly me = ring(0xfff04f, 1.1, 0.16)
  focus: Assignment | null = null
  readonly area = ring(mint, 1, 0.058)
  private readonly mark = ring(mint, 1.16, 0.23)
  private readonly border = ring(0x042536, 1.23, 0.37)
  private readonly landing = ring(gold, 1.3, 0.19)
  private readonly target = ring(0xffffff, 0.67, 0.085)
  private readonly baseDark: T.InstancedMesh
  private readonly baseMark: T.InstancedMesh
  private readonly baseShade: T.InstancedMesh
  private readonly segEdge: T.InstancedMesh
  private readonly segFill: T.InstancedMesh
  private readonly headEdge: T.InstancedMesh
  private readonly headFill: T.InstancedMesh
  constructor() {
    this.baseDark = new T.InstancedMesh(
      new T.RingGeometry(0.66 - 0.19, 0.66, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x001431 }),
      COUNT,
    )
    this.baseMark = new T.InstancedMesh(
      new T.RingGeometry(0.596 - 0.101, 0.596, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xffffff }),
      COUNT,
    )
    this.baseShade = new T.InstancedMesh(
      new T.CircleGeometry(0.48, 36).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: '#061329', transparent: true, opacity: 0.47, depthWrite: false }),
      COUNT,
    )
    for (let i = 0; i < COUNT; i++) this.baseMark.setColorAt(i, _c.set(COLORS[team(i)][1]))
    this.segEdge = new T.InstancedMesh(
      new T.PlaneGeometry(0.34, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x071a39, depthWrite: false }),
      MAX_SEG,
    )
    this.segEdge.renderOrder = 3
    this.segFill = new T.InstancedMesh(
      new T.PlaneGeometry(0.216, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }),
      MAX_SEG,
    )
    this.segFill.renderOrder = 4
    this.headEdge = new T.InstancedMesh(
      arrowGeometry(1.44),
      new T.MeshBasicMaterial({ color: 0x071a39, side: T.DoubleSide }),
      11,
    )
    this.headEdge.renderOrder = 5
    this.headFill = new T.InstancedMesh(
      arrowGeometry(1.22),
      new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
      11,
    )
    this.headFill.renderOrder = 6
    for (const m of [
      this.baseDark,
      this.baseMark,
      this.baseShade,
      this.segEdge,
      this.segFill,
      this.headEdge,
      this.headFill,
    ]) {
      m.frustumCulled = false
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    this.root.add(
      this.here,
      this.gain,
      this.me,
      this.mark,
      this.border,
      this.area,
      this.landing,
      this.target,
      this.baseDark,
      this.baseMark,
      this.baseShade,
      this.segEdge,
      this.segFill,
      this.headEdge,
      this.headFill,
    )
  }
  private markDefense(s: Field) {
    const job = this.focus
    this.mark.visible = this.border.visible = !!job && job.shirt >= 0
    if (job && job.shirt >= 0) {
      const w = s.players[job.shirt]
      this.mark.position.set(w.x * YARD, 0.087, grid(w.y))
      this.border.position.set(w.x * YARD, 0.08, grid(w.y))
    }
    this.area.visible = !!job?.landmark
    if (job?.landmark) {
      const { x, y } = job.landmark
      const width = job.kind === 'zone' ? 4.65 : 1.84
      this.area.position.set(x * YARD, 0.05, grid(y))
      this.area.scale.set(width, 1, width * 0.77)
    }
  }
  update(s: Field, id: number, time: number, show: boolean) {
    this.focus = null
    this.root.visible = show
    if (!show) return
    if (s.unit !== 'two' && s.unit !== 'regular' && s.kick?.stage !== 'return') {
      this.root.visible = false
      return
    }
    const i = control(s, id)
    this.focus = assignment(s, i)
    this.markDefense(s)
    this.here.position.set(0, 0.025, grid(s.spot))
    this.gain.position.set(0, 0.025, grid(s.line))
    this.here.visible = !s.passed
    this.gain.visible = !s.picked && s.line < 100
    for (let j = 0; j < s.players.length; j++) {
      const p = s.players[j],
        x = p.x * YARD,
        z = grid(p.y)
      this.baseDark.setMatrixAt(j, _m.makeTranslation(x, 0.061, z))
      this.baseMark.setMatrixAt(j, _m.makeTranslation(x, 0.067, z))
      this.baseShade.setMatrixAt(j, _m.makeTranslation(x, 0.061, z))
    }
    this.baseDark.instanceMatrix.needsUpdate =
      this.baseMark.instanceMatrix.needsUpdate =
      this.baseShade.instanceMatrix.needsUpdate =
        true
    const me = s.players[i]
    this.me.position.set(me.x * YARD, 0.074, grid(me.y))
    this.me.scale.setScalar(1 + 0.035 * Math.sin(time * 6))
    const spill = loose(s)
    this.landing.visible = this.target.visible = (!!s.flight && !s.flight.away) || !!spill
    if (spill) {
      this.landing.material.color.setHex(0xff8027)
      this.landing.position.set(spill.x * YARD, 0.067, grid(spill.y))
      this.target.position.copy(this.landing.position)
      this.landing.scale.setScalar(0.94 + 0.12 * Math.sin(spill.age * 11))
    } else if (s.flight) {
      const { x, y } = s.flight.to
      const play = s.flight.target === i ? catchCue(s, i) : jumpNow(s, i)
      this.landing.material.color.setHex(play ? 0x5bffcc : gold)
      this.landing.position.set(x * YARD, 0.067, grid(y))
      this.target.position.copy(this.landing.position)
      this.landing.scale.setScalar(0.68 + 0.95 * Math.max(0, 1 - s.flight.age / s.flight.duration))
    }
    let segs = 0,
      heads = 0
    for (let n = 0; n < 11; n++) {
      const shirt = side(id) * 11 + n,
        off = side(id) === s.offense
      const self = shirt === i
      const primary = off && pos(i) === 0 && shirt === qb(s) + call(s).primary
      const priority = primary || self || shirt === assigned(s, id ^ 1)
      const visible =
        (s.phase === 'set' ||
          s.phase === 'huddle' ||
          (s.phase === 'live' && s.left > 14.38 && !s.passed && priority)) &&
        (off ? n <= 5 || self : s.phase !== 'live' || self)
      if (!visible) continue
      // A corner's assignment is the opposite jersey, not a generic
      // arrow pointing eleven yards upfield. Keep the route for a zone.
      const cover = self && this.focus?.kind === 'cover' ? this.focus.shirt : -1
      const pts = cover >= 0 ? [me, s.players[cover]] : route(s, shirt)
      _c.setHex(self && this.focus ? mint : primary || self ? gold : priority ? 0x8affea : 0xe7f3ff)
      const sx = primary || self ? 1.3 : priority ? 0.97 : 0.73
      for (let k = 0; k < 6 && k + 1 < pts.length; k++) {
        const p = pts[k],
          q = pts[k + 1]
        a.set(p.x * YARD, 0.041, grid(p.y))
        b.set(q.x * YARD, 0.041, grid(q.y))
        if (cover >= 0) {
          const length = a.distanceTo(b)
          if (length < 3.6) continue
          b.lerp(a, 1.98 / length)
        }
        const yaw = Math.atan2(a.x - b.x, a.z - b.z)
        _q.setFromAxisAngle(_y, yaw)
        _s.set(sx, 1, a.distanceTo(b))
        _p.lerpVectors(a, b, 0.5)
        this.segFill.setMatrixAt(segs, _m.compose(_p, _q, _s))
        this.segFill.setColorAt(segs, _c)
        _p.y -= 0.006
        this.segEdge.setMatrixAt(segs, _m.compose(_p, _q, _s))
        segs++
        if (k === pts.length - 2) {
          _s.set(1, 1, 1)
          this.headFill.setMatrixAt(heads, _m.compose(b, _q, _s))
          this.headFill.setColorAt(heads, _c)
          _p.copy(b)
          _p.y -= 0.006
          this.headEdge.setMatrixAt(heads, _m.compose(_p, _q, _s))
          heads++
        }
      }
    }
    this.segFill.count = this.segEdge.count = segs
    this.segFill.visible = this.segEdge.visible = segs > 0
    if (segs > 0) {
      this.segFill.instanceMatrix.needsUpdate = this.segEdge.instanceMatrix.needsUpdate = true
      if (this.segFill.instanceColor) this.segFill.instanceColor.needsUpdate = true
    }
    this.headFill.count = this.headEdge.count = heads
    this.headFill.visible = this.headEdge.visible = heads > 0
    if (heads > 0) {
      this.headFill.instanceMatrix.needsUpdate = this.headEdge.instanceMatrix.needsUpdate = true
      if (this.headFill.instanceColor) this.headFill.instanceColor.needsUpdate = true
    }
  }
}
