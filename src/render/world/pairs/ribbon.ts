import * as THREE from 'three'
import { runsThrough, waysThrough, type Frame } from '../../../core/puzzles/groove.ts'
import type { Pair, Progress } from '../../../core/solving.ts'
import { eye, lightOf, watchEye } from './look.ts'
import { moteMaterial, ribbonMaterial, SLOTS } from './ribbon-light.ts'
import { FADE, runAt, runTime } from './timing.ts'

/** How far the light stands off the tiles, and off the floor of a groove, in meters. */
const PROUD = 0.012,
  LOW = 0.008,
  /** How deep the groove of a tile with a channel is. */
  GROOVE = 0.05,
  /** How far a stone with a bezel of its own rises over the tiles beside it, where the light runs around it. */
  BEZEL = 0.056,
  /** Meters a second that a pulse travels: well under a cell. */
  PACE = 0.42
/** One way that light runs along. */
interface Strand {
  pair: Pair
  way: readonly number[]
  /** When it was linked, and when it was broken. */
  from: number
  gone: number
  /** Meters along it to where it was broken, and its whole length. */
  broken: number
  long: number
}

/** The ribbons of light along every linked path of one wall, and the specks that rise from them. */
export class Ribbons {
  readonly meshes: [THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>, THREE.Points]
  private readonly wall: Progress
  private readonly columns: number
  private readonly side: number
  private readonly middle: (cell: number) => [number, number]
  /** The wall's own ways across and up, in the world. */
  private readonly frame: Frame
  private strands: Strand[] = []
  private readonly hues = Array.from({ length: SLOTS }, () => new THREE.Color())
  private readonly states = Array.from({ length: SLOTS }, () => new THREE.Vector4())
  private readonly uniforms: Record<string, THREE.IUniform>
  private flow = 0
  private last = 0

  constructor(
    wall: Progress,
    columns: number,
    side: number,
    middle: (cell: number) => [number, number],
    facing: THREE.Quaternion,
  ) {
    this.wall = wall
    this.columns = columns
    this.side = side
    this.middle = middle
    this.frame = {
      right: new THREE.Vector3(1, 0, 0).applyQuaternion(facing),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(facing),
    }
    this.uniforms = {
      uHue: { value: this.hues },
      uStrand: { value: this.states },
      uFlow: { value: 0 },
      uDrift: { value: 0 },
      uSurge: { value: 0 },
      uTall: { value: 1 },
      uEye: eye,
    }
    const g = new THREE.InstancedBufferGeometry(),
      flat = new THREE.PlaneGeometry(1, 1, 8, 8)
    g.index = flat.index
    g.setAttribute('position', flat.attributes.position)
    const light = new THREE.Mesh(g, ribbonMaterial(this.uniforms, side)),
      motes = new THREE.Points(new THREE.BufferGeometry(), moteMaterial(this.uniforms))
    light.renderOrder = 3
    motes.renderOrder = 6
    light.onBeforeRender = watchEye
    motes.onBeforeRender = r => (this.uniforms.uTall.value = r.domElement.height / 2)
    this.meshes = [light, motes]
    // They lie on the wall, which is near whenever it is drawn at all.
    for (const m of this.meshes) m.frustumCulled = false
    this.lay()
  }

  /** Whether the piece on a cell has a groove that is open both ways the light goes. */
  private grooved(cell: number, ways: number[]) {
    const on = this.wall.over[cell]
    return !!on && runsThrough({ def: on.def, quat: on.links[0].quat }, this.frame, ways)
  }
  /** Writes down the cells that each way goes through, with the sides it comes in and goes out by. */
  private lay() {
    const cells: number[] = [],
      ways: number[] = [],
      runs: number[] = [],
      layers: number[] = [],
      specks: number[] = [],
      seeds: number[] = [],
      half = this.side / 2,
      bend = this.side * 0.2143,
      round = 2 * (half - bend) + (Math.PI / 2) * bend,
      { proud } = this.wall,
      odd = (n: number, k: number) => (n * k) % 1
    this.strands.forEach((s, slot) => {
      const both = waysThrough(s.way, this.columns),
        last = s.way.length - 1,
        // How far out the light burns on each cell, and how far out it falls on the tile.
        core = s.way.map((n, i) => {
          if (i && i < last) return proud[n] + (this.grooved(n, both[i]) ? LOW - GROOVE : PROUD)
          const tile = proud[s.way[i ? last - 1 : 1]]
          return proud[n] > tile + 0.05 ? tile + BEZEL : proud[n] + PROUD
        }),
        top = s.way.map(n => proud[n] + PROUD)
      let along = 0
      s.way.forEach((n, i) => {
        const [ax, ay, bx, by] = both[i],
          end = !i || i === last
        for (const [layer, high] of [top, core].entries()) {
          cells.push(...this.middle(n), high[i])
          ways.push(...both[i])
          // Up to the thicker of two neighbors at the edge between them, but for a stone, which has an edge of its own.
          runs.push(along, i >= last - 1 || end ? high[i] : high[i + 1], slot, i <= 1 || end ? high[i] : high[i - 1])
          layers.push(layer)
        }
        const long = end ? half : ax * bx + ay * by === 0 ? round : this.side
        if (!end) {
          const k = slot * 31 + i + 1,
            [x, y] = this.middle(n),
            t = odd(k, 0.618) - 0.5,
            [dx, dy] = t < 0 ? [-ax, -ay] : [bx, by]
          specks.push(x + dx * t * this.side, y + dy * t * this.side, top[i])
          seeds.push(slot, along + (t + 0.5) * long, odd(k, 0.7548), odd(k, 0.5698))
        }
        along += long
      })
      s.long = along
      this.hues[slot].copy(lightOf(s.pair.color))
    })
    const [{ geometry: g }, { geometry: m }] = this.meshes,
      put = (name: string, list: number[], size: number) =>
        g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), size))
    g.dispose()
    put('cell', cells, 3)
    put('ways', ways, 4)
    put('run', runs, 4)
    put('layer', layers, 1)
    g.instanceCount = layers.length
    m.dispose()
    m.setAttribute('position', new THREE.Float32BufferAttribute(specks, 3))
    m.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4))
    for (const mesh of this.meshes) mesh.visible = !!cells.length
  }
  /** Follows what is built: a new way for a pair that has just been linked, and an old one goes dark. */
  private follow(time: number) {
    const { pairs, colors } = this.wall
    let changed = false
    for (const p of pairs) {
      const live = this.strands.find(s => s.pair === p && s.gone === Infinity)
      if ((live?.way ?? null) === p.way) continue
      changed = true
      if (live) {
        live.gone = p.way ? time : p.since
        const hole = live.way.findIndex(n => colors[n] !== p.color)
        live.broken = hole < 0 ? live.long / 2 : (live.long * hole) / (live.way.length - 1)
      }
      // Another way around for a pair that was linked already is not run along again.
      if (p.way)
        this.strands.push({ pair: p, way: p.way, from: live ? -1e9 : p.since, gone: Infinity, broken: 0, long: 0 })
    }
    const still = this.strands.filter(s => time - s.gone < FADE).slice(-SLOTS)
    if (still.length < this.strands.length) changed = true
    this.strands = still
    if (changed) this.lay()
  }
  update(time: number, surge: number) {
    this.follow(time)
    const u = this.uniforms,
      dt = Math.min(0.1, Math.max(0, time - this.last))
    // It never jumps, whatever the clock does.
    this.flow += dt * PACE * (1 + 0.8 * surge)
    this.last = time
    u.uFlow.value = this.flow
    u.uDrift.value += dt
    u.uSurge.value = surge
    this.strands.forEach((s, slot) => {
      const t = time - s.from,
        run = runAt(s.way.length, t),
        late = Math.max(0, t - runTime(s.way.length)),
        gone = Math.max(0, time - s.gone) / FADE,
        furthest = Math.max(s.broken, s.long - s.broken) + 1
      this.states[slot].set(
        run * (s.long + 0.35) + late * 2,
        Math.exp(-late * 2.2),
        s.broken,
        s.gone === Infinity ? -1 : gone * (furthest + 0.7),
      )
    })
  }
}
