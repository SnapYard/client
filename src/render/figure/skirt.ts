// Robes, kilts and aprons hang from the hips, and the legs under them push them out: the cloth is drawn taut around whatever of the legs
// is farthest out, hangs straight down from there, and is no longer than it was sewn, so a raised knee lifts the hem. All of it follows
// from the pose of the legs alone. A kilt is cut into strips: each of them lies on the leg as far as it goes, and hangs from there.
// Lengths are in meters, in the space of the hips. Forward is -z.
import { ease } from './math.ts'
import { backOf, BEND, edges, hung, long, RISE, ROOM, swing, type Solid, type Swing } from './strips.ts'
import { type Strip } from './weave.ts'
import { Matrix4, Vector3, type BufferAttribute, type BufferGeometry, type Group } from 'three'

/** Directions around the body, and heights from the waist to the hem. */
const AROUND = 32,
  ROWS = 16,
  TURN = (2 * Math.PI) / AROUND,
  /** Cloth is held at its upper edge, but at most this far above where the legs turn: a belt goes around it there. */
  TOP = 0.085,
  /** So much more room over a knee or a heel that is drawn up nearly to the hips on a tall step, where the cloth turns sharply over it. */
  MORE = 0.015,
  /** How much of the cloth that a leg takes up in front goes missing behind, and how tight it may get there. */
  GIVE = 0.7,
  TIGHT = 0.82,
  /** At so many heights a cape learns how far back the cloth goes. */
  LEVELS = 4,
  /** How far cloth that is worn over other cloth stays clear of it. */
  OVER = 0.012
const DIRS = Array.from({ length: AROUND }, (_, k) => [Math.sin(k * TURN), Math.cos(k * TURN)]),
  SIN = Float64Array.from(DIRS, d => d[0]),
  COS = Float64Array.from(DIRS, d => d[1]),
  /** Where the line across one direction is met by looking along another that is so many steps from it. */
  MEET = Array.from({ length: AROUND / 4 }, (_, d) => 1 / Math.cos(d * TURN)),
  /** The same, from half way between two directions. */
  PAST = MEET.map((_, d) => 1 / Math.cos((d + 0.5) * TURN)),
  ways = (all: number[]) => all.flatMap(x => all.flatMap(y => all.map(z => new Vector3(x, y, z)))),
  CORNERS = ways([-1, 0, 1]),
  /** A boot has more corners that meet the cloth. */
  FINE = ways([-1, -0.3, 0, 0.3, 1])

type Grid = Float32Array
/** Which way the cloth faces at each place: out, around and up. */
type Faces = [Grid, Grid, Grid]
const grid = (): Grid => new Float32Array(AROUND * ROWS)

/** The ones of these points that are the farthest out, one way or another. */
const outer = (all: Vector3[], fine: boolean) => [
  ...new Set(
    (fine ? FINE : CORNERS).map(way => all.reduce((best, p) => (p.dot(way) > best.dot(way) ? p : best), all[0])),
  ),
]
const known = new WeakMap<BufferGeometry, Vector3[]>()
function corners(g: BufferGeometry, fine: boolean) {
  let found = known.get(g)
  if (!found) {
    const at = g.attributes.position
    found = outer(
      Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i)),
      fine,
    )
    known.set(g, found)
  }
  return found
}

/** A piece of the cloth, and where a batch has its corners. */
export interface Cut {
  shape: BufferGeometry
  position: BufferAttribute
  normal: BufferAttribute
  start: number
  /** See figure/weave.ts. */
  depth?: Float32Array
  itself?: Uint8Array
  strips?: Strip[]
  /** Worn over other cloth. */
  over?: boolean
}
/** For each corner of a piece: the two places of the grid above it, and the numbers of `YARN`. */
interface Sewn extends Cut {
  cell: Uint16Array
  yarn: Float32Array
}
/** Where a corner is, which way it faces, how far it is between two angles and two rows, which way is out, how far out it is, and how much
 * farther the cloth goes there, which has folds. */
const YARN = 12,
  /** What is known of each place of the grid while the cloth is laid: how far it is moved out and up, how far out the legs hold it, and how it is
   * turned out, around and up. */
  LAID = 6
/** What is on a joint of a leg. */
export interface Limb {
  joint: Group
  shape: BufferGeometry
  /** The joint as the leg is modeled, seen from the hips. */
  rest: Vector3
  boot: boolean
}

export class Skirt {
  private readonly hips: Group
  private readonly top: number
  private readonly hem: number
  private readonly step: number
  private readonly sewn: Sewn[]
  private readonly limbs: (Solid & { joint: Group })[]
  /** How far out the cloth is as sewn, by direction and by angle, and what that is along it from the waist. */
  private readonly cloth = grid()
  private readonly out = grid()
  private readonly along = grid()
  /** How much the tops of the legs would lift it as they stand, which it was made for. */
  private readonly stands = new Float32Array(AROUND)
  private readonly girth = new Float32Array(ROWS)
  private readonly was: Float32Array
  /** How far each place of the cloth is moved, out and up. */
  private readonly push = grid()
  private readonly lift = grid()
  private readonly laid = new Float32Array(AROUND * ROWS * LAID)
  private readonly flat: Faces = [grid(), grid(), grid()]
  private plain = true
  /** How far back the cloth goes at some heights, each height before its distance, for a cape to lie outside of it. */
  readonly back = new Float32Array(LEVELS * 2)
  /** Every strip of a kilt. */
  private readonly swings: Map<Strip, Swing>

  constructor(hips: Group, cuts: Cut[], limbs: Limb[]) {
    this.hips = hips
    this.swings = hung(cuts)
    let low = 0,
      high = 0
    for (const { shape } of cuts) {
      const y = shape.attributes.position
      for (let i = 0; i < y.count; i++) {
        low = Math.min(low, y.getY(i))
        high = Math.max(high, y.getY(i))
      }
    }
    this.hem = low
    this.top = Math.min(TOP, high)
    this.step = (this.top - low) / (ROWS - 1)
    // What is worn over other cloth is let out until it goes around it.
    const inner = cuts.filter(c => !c.over).map(c => this.sew(c)),
      under = grid()
    this.trace(this.cloth, under)
    this.sewn = [...inner, ...cuts.filter(c => c.over).map(c => this.sew(c, under))]
    const kinds = new Map<Group, { points: Vector3[]; boot: boolean }>(),
      stood: Vector3[] = []
    for (const { joint, shape, rest, boot } of limbs) {
      const points = corners(shape, boot)
      kinds.set(joint, { points: [...(kinds.get(joint)?.points ?? []), ...points], boot })
      stood.push(...points.map(p => p.clone().add(rest)))
    }
    this.limbs = [...kinds].map(([joint, kind]) => {
      const points = outer(kind.points, kind.boot),
        lines = this.swings.size ? edges(points) : new Uint8Array()
      return { joint, points, edges: lines, at: new Float32Array(points.length * 3), middle: new Vector3(), wide: 0 }
    })
    this.was = new Float32Array(this.limbs.length * 12)
    // Legs that stand straight are where the cloth was made to go around them.
    const taut = grid()
    _rise.fill(0)
    for (const p of stood) this.around(p, taut)
    this.stands.set(_rise)
    for (let n = 0; n < taut.length; n++) taut[n] = Math.max(taut[n], this.cloth[n])
    this.trace(taut, this.out)
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < AROUND; k++) this.girth[r] += taut[r * AROUND + k]
    this.measure(this.out, this.along)
    this.slopes(this.out, null, this.flat)
    for (const { cell, yarn, depth, over } of this.sewn)
      for (let i = 0; i < yarn.length; i += YARN) {
        const [s, t, , , far] = yarn.subarray(i + 6, i + 11),
          a = cell[(i / YARN) * 2],
          b = cell[(i / YARN) * 2 + 1],
          { out } = this,
          cloth = (out[a] * (1 - s) + out[b] * s) * (1 - t) + (out[a + AROUND] * (1 - s) + out[b + AROUND] * s) * t
        // What is above the edge that it is held at stays as it is.
        yarn[i + 11] =
          (yarn[i + 1] > this.top ? cloth - far : Math.min(depth![i / YARN], cloth - far)) - (over ? OVER : 0)
      }
  }
  /** Finds where each corner of a piece is, and how far out the cloth goes there. */
  private sew(c: Cut, under?: Grid): Sewn {
    const at = c.shape.attributes.position,
      cell = new Uint16Array(at.count * 2),
      yarn = new Float32Array(at.count * YARN),
      facing = c.shape.attributes.normal,
      { cloth, step, top } = this
    for (let i = 0; i < at.count; i++) {
      let x = at.getX(i),
        z = at.getZ(i)
      const y = at.getY(i),
        angle = c.strips?.[i].angle ?? Math.atan2(x, z),
        turn = (angle / TURN + AROUND) % AROUND,
        k = Math.floor(turn) % AROUND,
        down = Math.max(0, Math.min(ROWS - 1.001, (top - y) / step)),
        r = Math.floor(down)
      cell[i * 2] = r * AROUND + k
      cell[i * 2 + 1] = r * AROUND + ((k + 1) % AROUND)
      const [ox, oz] = [Math.sin(angle), Math.cos(angle)],
        n = [facing.getX(i), facing.getY(i), facing.getZ(i)]
      if (under) {
        const [a, b] = [cell[i * 2], cell[i * 2 + 1]],
          most = Math.max(under[a], under[b], under[a + AROUND], under[b + AROUND]),
          more = most ? Math.max(0, most + OVER - c.depth![i] - x * ox - z * oz) : 0
        x += ox * more
        z += oz * more
      }
      yarn.set([x, y, z, ...n, turn - Math.floor(turn), down - r, ox, oz, x * ox + z * oz], i * YARN)
      // What is sewn on the cloth is not what the legs push, and the cloth does not hang from the outside of a buckle.
      if (y > top + step || !c.itself?.[i]) continue
      for (let d = 0; d < AROUND; d++) {
        const h = x * DIRS[d][0] + z * DIRS[d][1]
        for (const row of [r, r + 1])
          if (Math.abs(row - down) < 1) cloth[row * AROUND + d] = Math.max(cloth[row * AROUND + d], h)
      }
    }
    return { ...c, cell, yarn }
  }
  /** Draws the cloth out around a point: in a line from the waist down to it, and hanging from it. */
  private around(p: Vector3, taut: Grid) {
    // What is well under the hem does not touch the cloth.
    const near = Math.min(1, Math.max(0, (p.y - this.hem + 0.1) / 0.06))
    if (!near) return
    // Out as far as that a little above it already, between two rows.
    const drop = Math.max(this.step, this.top - p.y - this.step * 0.6),
      // A knee above the belt lifts the cloth over it.
      over = p.y + ROOM + this.step - this.top,
      most = 0.6 * (long(p.x, p.z) + ROOM)
    const room = ROOM + MORE * ease(0.3, 0.42, long(p.x, p.z)) * ease(-0.32, -0.2, p.y)
    for (let r = 1; r < ROWS; r++) _ramp[r] = near * Math.min(1, (r * this.step) / drop)
    for (let k = 0; k < AROUND; k++) {
      const waist = this.cloth[k],
        more = p.x * SIN[k] + p.z * COS[k] + room - waist
      // Most of a leg is well inside, or on the other side.
      if (more < (TIGHT - 1) * waist) continue
      if (over > 0 && more > 0)
        _rise[k] = Math.max(_rise[k], over * Math.min(1, more / Math.max(0.05, most - 0.6 * waist)))
      for (let r = 1, n = AROUND + k; r < ROWS; r++, n += AROUND) {
        const h = near * waist + more * _ramp[r]
        if (h > taut[n]) taut[n] = h
      }
    }
  }
  /** From how far the cloth goes in each direction to how far it is from the middle at each angle. Where it turns a corner between two
   * angles, it goes around it. */
  private trace(taut: Grid, out: Grid) {
    for (let row = 0; row < taut.length; row += AROUND) {
      for (let k = 0; k < AROUND; k++) {
        let far = taut[row + k],
          past = Infinity
        for (let d = 1; d < MEET.length; d++) {
          const h = Math.min(taut[row + ((k + d) % AROUND)], taut[row + ((k - d + AROUND) % AROUND)]) * MEET[d]
          if (h < far) far = h
        }
        for (let d = 0; d < PAST.length; d++) {
          const h = Math.min(taut[row + ((k + d + 1) % AROUND)], taut[row + ((k - d + AROUND) % AROUND)]) * PAST[d]
          if (h < past) past = h
        }
        out[row + k] = far
        _past[k] = past
      }
      for (let k = 0; k < AROUND; k++) {
        const on = (k + 1) % AROUND
        _short[k] = Math.max(0, _past[k] - (out[row + k] + out[row + on]) / 2)
      }
      for (let k = 0; k < AROUND; k++) out[row + k] += Math.max(_short[k], _short[(k + AROUND - 1) % AROUND])
    }
  }
  /** How long the cloth is from the waist to each row. */
  private measure(out: Grid, along: Grid) {
    for (let n = AROUND; n < out.length; n++) along[n] = along[n - AROUND] + long(this.step, out[n] - out[n - AROUND])
  }
  /** Which way the cloth faces: out, around and up. */
  private slopes(out: Grid, lift: Grid | null, [a, b, c]: Faces) {
    for (let r = 0; r < ROWS; r++)
      for (let k = 0; k < AROUND; k++) {
        const n = r * AROUND + k,
          up = r ? n - AROUND : n,
          down = r < ROWS - 1 ? n + AROUND : n,
          fall = ((down - up) / AROUND) * this.step - (lift ? lift[down] - lift[up] : 0),
          wide = out[down] - out[up],
          size = long(fall, wide) || 1,
          round =
            (out[r * AROUND + ((k + 1) % AROUND)] - out[r * AROUND + ((k + AROUND - 1) % AROUND)]) /
            (2 * TURN * Math.max(0.05, out[n])),
          all = size * long(1, (round * fall) / size)
        a[n] = fall / all
        b[n] = (-round * fall) / all
        c[n] = wide / all
      }
  }
  /** Lays the cloth around the legs as they now are. */
  follow() {
    if (!this.moved()) return
    if (this.swings.size) this.swing()
    if (this.sewn.some(s => !s.strips)) this.lay()
    this.reach()
  }
  /** Notes how far back all of it now goes. */
  private reach() {
    const { back } = this
    for (let l = 0; l < LEVELS; l++) {
      const y = (this.hem * (l + 0.5)) / LEVELS
      let z = 0
      for (const s of this.swings.values()) if (s.z > 0) z = Math.max(z, backOf(s, y))
      if (this.sewn.some(s => !s.strips)) {
        const r = Math.min(ROWS - 1, Math.ceil((this.top - y) / this.step)) * AROUND
        for (let k = -4; k <= 4; k++) {
          const n = r + ((k + AROUND) % AROUND)
          z = Math.max(z, (this.out[n] + this.push[n]) * COS[(k + AROUND) % AROUND])
        }
      }
      back[l * 2] = y
      back[l * 2 + 1] = z
    }
  }
  /** Finds how far out the legs are, from what hangs down from there. */
  private press() {
    _rise.fill(0)
    for (let n = 0; n < _taut.length; n++) _taut[n] = this.cloth[n] * TIGHT
    for (const { joint, points } of this.limbs) {
      _m.multiplyMatrices(_from, joint.matrixWorld)
      for (const p of points) this.around(_p.copy(p).applyMatrix4(_m), _taut)
    }
    this.trace(_taut, _legs)
  }
  /** Swings each strip out until the legs are behind it. */
  private swing() {
    for (const l of this.limbs) {
      const { points, at, middle } = l
      _m.multiplyMatrices(_from, l.joint.matrixWorld)
      middle.set(0, 0, 0)
      for (const [i, p] of points.entries()) {
        _p.copy(p)
          .applyMatrix4(_m)
          .toArray(at, i * 3)
        middle.add(_p)
      }
      middle.divideScalar(points.length)
      l.wide = 0
      for (let i = 0; i < at.length; i += 3) l.wide = Math.max(l.wide, long(at[i] - middle.x, at[i + 2] - middle.z))
    }
    for (const s of this.swings.values()) swing(s, this.limbs)
    for (const s of this.sewn) if (s.strips) this.turn(s)
    this.plain = false
  }
  private lay() {
    const { cloth, girth, out, along, push, lift, laid, flat } = this
    this.press()
    for (let r = 0; r < ROWS; r++) {
      const row = r * AROUND
      let all = 0
      for (let k = 0; k < AROUND; k++) all += Math.max(_taut[row + k], cloth[row + k])
      const tight = Math.max(TIGHT, Math.min(1, 1 - GIVE * (all / girth[r] - 1)))
      for (let k = 0; k < AROUND; k++) _taut[row + k] = Math.max(_taut[row + k], cloth[row + k] * tight)
    }
    this.trace(_taut, _out)
    this.measure(_out, _along)
    let most = 0
    for (let k = 0; k < AROUND; k++) {
      let r = 1
      // Where the cloth is held, the legs hold it no farther out than it is.
      laid[k * LAID + 2] = out[k]
      for (let n = AROUND + k; n < out.length; n += AROUND) {
        // As far along the cloth as this row was sewn.
        while (r < ROWS - 1 && _along[r * AROUND + k] < along[n]) r++
        const b = r * AROUND + k,
          a = b - AROUND,
          t = Math.min(1, (along[n] - _along[a]) / (_along[b] - _along[a] || 1))
        push[n] = _out[a] + (_out[b] - _out[a]) * t - out[n]
        laid[n * LAID + 2] = _legs[a] + (_legs[b] - _legs[a]) * t
        // All of it comes up that hangs from there on.
        lift[n] = ((n - k) / AROUND - (r - 1 + t)) * this.step + Math.max(0, _rise[k] - this.stands[k])
        most = Math.max(most, Math.abs(push[n]), Math.abs(lift[n]))
      }
    }
    if (most < 0.0005 && this.plain) return
    this.plain = most < 0.0005
    for (let n = 0; n < out.length; n++) _out[n] = out[n] + push[n]
    this.slopes(_out, lift, _tilt)
    for (let n = 0, o = 0; n < out.length; n++, o += LAID) {
      laid[o] = push[n]
      laid[o + 1] = lift[n]
      for (let c = 0; c < 3; c++) laid[o + 3 + c] = _tilt[c][n] - flat[c][n]
    }
    for (const s of this.sewn) if (!s.strips) this.draw(s)
  }
  /** As it was sewn, for somebody in a seat. */
  smooth() {
    if (this.plain) return
    this.plain = true
    this.was.fill(9)
    this.laid.fill(0)
    for (const s of this.swings.values()) {
      s.cos = 1
      s.sin = s.long = s.up = 0
    }
    for (const s of this.sewn) this.show(s)
  }
  /** Whether the legs are anywhere else than they were when this was last looked at. */
  private moved() {
    _from.copy(this.hips.matrixWorld).invert()
    let far = 0
    for (const [i, { joint }] of this.limbs.entries()) {
      const { elements } = _m.multiplyMatrices(_from, joint.matrixWorld)
      for (let c = 0, n = i * 12; c < 16; c++) {
        if (c % 4 === 3) continue
        far = Math.max(far, Math.abs(elements[c] - this.was[n]))
        _now[n++] = elements[c]
      }
    }
    if (far < 0.0005) return false
    this.was.set(_now.subarray(0, this.was.length))
    return true
  }
  /** Lays the same cloth in another batch: the edge around a figure. */
  copy(shape: BufferGeometry, position: BufferAttribute, normal: BufferAttribute, start: number) {
    const s = this.sewn.find(c => c.shape === shape)
    if (s) this.show({ ...s, position, normal, start })
  }
  private show(s: Sewn) {
    if (s.strips) this.turn(s)
    else this.draw(s)
  }
  private turn({ position, normal, start, yarn, strips }: Sewn) {
    const to = position.array,
      n = normal.array,
      full = scale(normal),
      count = strips!.length
    let strip = strips![0],
      swing = this.swings.get(strip)
    for (let i = 0, y = 0, o = start * 3; i < count; i++, y += YARN, o += 3) {
      // Most corners belong to the same strip as the one before.
      if (strips![i] !== strip) {
        strip = strips![i]
        swing = this.swings.get(strip)
      }
      if (!swing) {
        for (let c = 0; c < 3; c++) {
          to[o + c] = yarn[y + c]
          n[o + c] = yarn[y + 3 + c] * full
        }
        continue
      }
      const { long: on, x, z } = swing,
        // How far it is from the back of the strip, and how far down along it.
        off = yarn[y] * x + yarn[y + 2] * z - swing.out,
        down = strip.top - yarn[y + 1],
        // It bends over a little of its length.
        bent = Math.min(1, Math.max(0, (on + BEND - down) / (2 * BEND))),
        turn = long(1 - bent + bent * swing.cos, bent * swing.sin),
        cos = (1 - bent + bent * swing.cos) / turn,
        sin = (bent * swing.sin) / turn,
        lies = Math.min(down, on),
        rise = swing.up * Math.min(1, Math.max(0, down / RISE)),
        more = lies * swing.sin + off * cos - off + rise * swing.cos,
        face = yarn[y + 3] * x + yarn[y + 5] * z,
        tilt = face * cos - yarn[y + 4] * sin - face
      to[o] = yarn[y] + x * more
      to[o + 1] = strip.top - lies * swing.cos - (down - lies) + off * sin + rise * swing.sin
      to[o + 2] = yarn[y + 2] + z * more
      n[o] = (yarn[y + 3] + x * tilt) * full
      n[o + 1] = (face * sin + yarn[y + 4] * cos) * full
      n[o + 2] = (yarn[y + 5] + z * tilt) * full
    }
    sent(position, start, count)
    sent(normal, start, count)
  }
  private draw({ position, normal, start, cell, yarn }: Sewn) {
    const { laid } = this,
      to = position.array,
      n = normal.array,
      full = scale(normal),
      count = yarn.length / YARN
    for (let i = 0, y = 0, o = start * 3; i < count; i++, y += YARN, o += 3) {
      const a = cell[i * 2] * LAID,
        b = cell[i * 2 + 1] * LAID,
        c = a + AROUND * LAID,
        d = b + AROUND * LAID,
        s = yarn[y + 6],
        t = yarn[y + 7],
        ka = (1 - s) * (1 - t),
        kb = s * (1 - t),
        kc = (1 - s) * t,
        kd = s * t,
        x = yarn[y + 8],
        z = yarn[y + 9],
        push = laid[a] * ka + laid[b] * kb + laid[c] * kc + laid[d] * kd,
        lift = laid[a + 1] * ka + laid[b + 1] * kb + laid[c + 1] * kc + laid[d + 1] * kd,
        held = laid[a + 2] * ka + laid[b + 2] * kb + laid[c + 2] * kc + laid[d + 2] * kd,
        out = Math.max(push, held - yarn[y + 11] - yarn[y + 10])
      to[o] = yarn[y] + x * out
      to[o + 1] = yarn[y + 1] + lift
      to[o + 2] = yarn[y + 2] + z * out
      // What faces out turns with the cloth, and its lining the other way.
      const face = yarn[y + 3] * x + yarn[y + 5] * z,
        p = (laid[a + 3] * ka + laid[b + 3] * kb + laid[c + 3] * kc + laid[d + 3] * kd) * face,
        q = (laid[a + 4] * ka + laid[b + 4] * kb + laid[c + 4] * kc + laid[d + 4] * kd) * face,
        u = (laid[a + 5] * ka + laid[b + 5] * kb + laid[c + 5] * kc + laid[d + 5] * kd) * face,
        nx = yarn[y + 3] + x * p + z * q,
        ny = yarn[y + 4] + u,
        nz = yarn[y + 5] + z * p - x * q,
        k = full / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
      n[o] = nx * k
      n[o + 1] = ny * k
      n[o + 2] = nz * k
    }
    sent(position, start, count)
    sent(normal, start, count)
  }
}
/** What a direction of one meter is in these numbers. */
const scale = ({ array }: BufferAttribute) =>
  array instanceof Int8Array ? 127 : array instanceof Int16Array ? 32767 : 1
/** Has these corners drawn as they now are. */
function sent(g: BufferAttribute, start: number, count: number) {
  if (!g.updateRanges.some(r => r.start === start * 3)) g.addUpdateRange(start * 3, count * 3)
  g.needsUpdate = true
}
const _p = new Vector3(),
  _m = new Matrix4(),
  _from = new Matrix4(),
  _taut = grid(),
  _out = grid(),
  _legs = grid(),
  _along = grid(),
  _tilt: Faces = [grid(), grid(), grid()],
  _ramp = new Float32Array(ROWS),
  _past = new Float32Array(AROUND),
  /** How far a knee lifts the cloth in each direction. */
  _rise = new Float32Array(AROUND),
  _short = new Float32Array(AROUND),
  _now = new Float32Array(12 * 16)
