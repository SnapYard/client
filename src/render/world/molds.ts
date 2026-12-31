import * as THREE from 'three'
import { def } from '../../core/catalog.ts'
import type { MoldsSpec } from '../../core/puzzles.ts'
import { boardTop } from '../../core/puzzles/board.ts'
import type { Pair, Progress } from '../../core/solving.ts'
import type { Sim } from '../../core/sim.ts'
import { PLATE } from '../../core/units.ts'
import { boardFrame } from './board.ts'
import { lightFrom, pools as lamps } from './molds/glow.ts'
import { Pips, type Sign } from './molds/pips.ts'
import { Pools } from './molds/pool.ts'
import { Spill } from './molds/spill.ts'

/** How near the board, in meters, its light is drawn at all. */
const NEAR = 75
interface Lit {
  wall: Progress
  /** Across the board, up it, and out of it, from its lower left corner. */
  group: THREE.Group
  /** From the world to those measures. */
  inward: THREE.Matrix4
  out: THREE.Vector3
  spill: Spill
  pools: Pools
  pips: Pips
}
/** How far a sign lies off what it is on, in meters. */
const OFF = 0.004
const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1)

/**
 * The body of a crucible: from where to where, out from the back of the board, pieces as wide as a cell stand that are
 * not of the mold's own color. A sign on its side goes there.
 */
function bodyOf(spec: MoldsSpec): [low: number, high: number] | null {
  const { cell } = spec.field,
    floor = boardTop(spec) + 1,
    wide = spec.stone.filter(([id, color, , , out]) => {
      const d = def(id)
      return color !== 'pair' && out >= floor && d.w >= cell && d.d >= cell
    })
  if (!wide.length) return null
  return [Math.min(...wide.map(s => s[4])) * PLATE, Math.max(...wide.map(([id, , , , out]) => out + def(id).h)) * PLATE]
}

/**
 * The number of one crucible, on top, where it is read from above, with up the board up on it. On a floor it is on its four
 * sides too, upright, for whoever walks up to it. A piece that is made for this says where: see `signs` in its definition.
 */
function signsOf(pair: Pair, spec: MoldsSpec, [x, y]: [number, number], side: number, foot: number): Sign[] {
  const own = spec.stone.find(([id]) => def(id).signs),
    body = spec.faces === 'up' && !own ? bodyOf(spec) : null,
    places = own
      ? { base: own[4] * PLATE, ...def(own[0]).signs! }
      : {
          base: 0,
          top: { up: foot, size: spec.heart ?? side * 0.36 },
          side: body && {
            up: (body[0] + body[1]) / 2,
            out: side / 2,
            lean: 0,
            size: Math.min(side * 0.6, (body[1] - body[0]) * 0.86),
          },
        },
    { base, top, side: flank } = places,
    signs: Sign[] = [
      { pair, at: new THREE.Vector3(x, y, base + top.up + OFF), across: X, up: Y, size: spec.heart ?? top.size },
    ]
  if (!flank || spec.faces !== 'up') return signs
  const [c, s] = [Math.cos(flank.lean), Math.sin(flank.lean)]
  for (const face of [X, Y, X.clone().negate(), Y.clone().negate()])
    signs.push({
      pair,
      at: new THREE.Vector3(x, y, base + flank.up + s * OFF).addScaledVector(face, flank.out + c * OFF),
      across: Z.clone().cross(face),
      up: Z.clone().multiplyScalar(c).addScaledVector(face, -s),
      size: flank.size,
    })
  return signs
}

/** The numbers on the crucibles of every board of molds, the light that falls around them, and the metal in each mold that is poured. All are drawn from what the simulation says. */
export class MoldFloors {
  private readonly floors: Lit[]

  constructor(scene: THREE.Scene, sim: Sim) {
    lamps.uPools.value = 0
    this.floors = sim.puzzles.list.flatMap(wall => {
      const { spec } = wall
      return spec.kind === 'molds' ? [this.light(scene, sim, wall, spec)] : []
    })
  }
  private light(scene: THREE.Scene, sim: Sim, wall: Progress, spec: MoldsSpec): Lit {
    const { group, out, side, middle, foot } = boardFrame(sim, spec),
      signs = wall.pairs.flatMap(pair => signsOf(pair, spec, middle(pair.ends[0]), side, foot)),
      pools = new Pools(wall, side, middle),
      lit: Lit = {
        wall,
        group,
        inward: new THREE.Matrix4(),
        out,
        spill: new Spill(wall, spec.field.cells, side, middle, pools),
        pools,
        pips: new Pips(signs),
      }
    group.add(lit.spill.mesh, lit.pools.mesh, lit.pips.mesh)
    for (const m of group.children) m.layers.set(4)
    scene.add(group)
    group.updateMatrixWorld()
    lit.inward.copy(group.matrixWorld).invert()
    return lit
  }
  update(time: number, pos: THREE.Vector3) {
    let near = NEAR
    lamps.uPools.value = 0
    for (const { wall, group, inward, out, spill, pools, pips } of this.floors) {
      const { x, y, z } = group.position,
        front = (pos.x - x) * out.x + (pos.y - y) * out.y + (pos.z - z) * out.z
      const far = wall.at.distanceTo(pos)
      group.visible = front > 0 && far < NEAR
      if (!group.visible) continue
      pools.update(time)
      spill.update()
      pips.update(time)
      if (far >= near) continue
      near = far
      lightFrom(inward, pools.rects, pools.tops, spill.glows)
    }
  }
}
