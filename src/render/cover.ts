import * as THREE from 'three'

/** Nothing is nearer to the camera than this, for working out where it is on the screen. */
const CLOSE = 0.05
/** The corners of a box by number, a bit for each axis, along its twelve edges and around its six sides. */
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7],
  SIDES = [
    [0, 1, 3, 2],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 3, 7, 5],
  ]

const _p = new THREE.Vector3(),
  _at = new THREE.Vector3(),
  _size = new THREE.Vector3(),
  _m = new THREE.Matrix4()

/** A ball that stands for part of a shape, in the shape's own space. */
interface Ball {
  at: THREE.Vector3
  r: number
}
const balls = new WeakMap<THREE.BufferGeometry, Ball[]>()
/** A row of balls along the longest side of a shape, so that a long pole does not count as one huge ball. */
function ballsOf(g: THREE.BufferGeometry) {
  let list = balls.get(g)
  if (list) return list
  if (!g.boundingBox) g.computeBoundingBox()
  const box = g.boundingBox!,
    size = box.getSize(_size).toArray(),
    axis = size.indexOf(Math.max(...size)),
    across = Math.max(0.02, ...size.filter((_, i) => i !== axis)),
    n = Math.min(8, Math.max(1, Math.ceil(size[axis] / across))),
    part = size[axis] / n,
    r = Math.hypot(...size.map((s, i) => (i === axis ? part : s))) / 2
  list = Array.from({ length: n }, (_, i) => {
    const at = box.getCenter(new THREE.Vector3())
    at.setComponent(axis, box.min.getComponent(axis) + part * (i + 0.5))
    return { at, r }
  })
  balls.set(g, list)
  return list
}

/** The box round everything in a group, in the group's own space. */
export function boxOf(group: THREE.Object3D, out: THREE.Box3) {
  out.makeEmpty()
  group.updateMatrixWorld(true)
  const back = group.matrixWorld.clone().invert(),
    one = new THREE.Box3()
  group.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    if (o instanceof THREE.InstancedMesh) {
      o.computeBoundingBox()
      one.copy(o.boundingBox!)
    } else {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
      one.copy(o.geometry.boundingBox!)
    }
    out.union(one.applyMatrix4(_m.multiplyMatrices(back, o.matrixWorld)))
  })
  return out
}

/** Works out whether something stands in front of something else, as a camera sees them. Lengths on the screen are shares of half its height. */
export class Cover {
  private readonly view = new THREE.Matrix4()
  private up = 1
  /** What must be seen: a box as its corners on the screen, or a round. */
  private readonly x = new Float64Array(8)
  private readonly y = new Float64Array(8)
  private boxed = false
  private round = 0
  /** How far off the farthest of it is. */
  private far = 0

  from(c: THREE.PerspectiveCamera) {
    c.updateMatrixWorld()
    this.view.copy(c.matrixWorldInverse)
    this.up = c.projectionMatrix.elements[5]
  }
  /** A box must be seen. */
  box(box: THREE.Box3, world: THREE.Matrix4) {
    this.boxed = true
    this.far = 0
    _m.multiplyMatrices(this.view, world)
    for (let i = 0; i < 8; i++) {
      _p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(
        _m,
      )
      const d = Math.max(CLOSE, -_p.z)
      this.x[i] = (_p.x * this.up) / d
      this.y[i] = (_p.y * this.up) / d
      this.far = Math.max(this.far, d)
    }
  }
  /** The middle of the screen must be seen, this many meters off and as far around it. */
  middle(meters: number, off: number) {
    this.boxed = false
    this.far = off
    this.round = (meters * this.up) / Math.max(CLOSE, off)
  }
  /** Whether a ball in the world is in front of it, or closer to that than `slack`. */
  ball(at: THREE.Vector3, r: number, slack: number) {
    _p.copy(at).applyMatrix4(this.view)
    const d = -_p.z
    if (d < -r || d - r > this.far) return false
    // With the camera inside it, it is everywhere.
    if (d < r + CLOSE) return true
    const x = (_p.x * this.up) / d,
      y = (_p.y * this.up) / d,
      room = (r * this.up) / d + slack
    return this.boxed ? this.near(x, y, room) : Math.hypot(x, y) < room + this.round
  }
  /** The same for a shape that stands here. */
  shape(g: THREE.BufferGeometry, world: THREE.Matrix4, slack: number) {
    const grown = world.getMaxScaleOnAxis()
    for (const b of ballsOf(g)) if (this.ball(_at.copy(b.at).applyMatrix4(world), b.r * grown, slack)) return true
    return false
  }
  /** Whether a point of the screen is on the box, or this close to it. */
  private near(px: number, py: number, room: number) {
    const { x, y } = this
    for (let i = 0; i < EDGES.length; i += 2) {
      const a = EDGES[i],
        b = EDGES[i + 1],
        dx = x[b] - x[a],
        dy = y[b] - y[a],
        long = dx * dx + dy * dy,
        t = long ? Math.max(0, Math.min(1, ((px - x[a]) * dx + (py - y[a]) * dy) / long)) : 0
      if (Math.hypot(px - x[a] - dx * t, py - y[a] - dy * t) < room) return true
    }
    return SIDES.some(side => {
      let left = 0,
        right = 0
      for (let i = 0; i < 4; i++) {
        const a = side[i],
          b = side[(i + 1) % 4]
        if ((x[b] - x[a]) * (py - y[a]) - (y[b] - y[a]) * (px - x[a]) > 0) left++
        else right++
      }
      return !left || !right
    })
  }
}
