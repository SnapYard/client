/** Turns an island's description into heights and answers its rules. */
import type { Heights, NoiseSpec, Range, Where } from './island.ts'
import { fbm, hash, mix, smooth } from './noise.ts'

/** The building yard is level at this height, out to 27 m, and blends into the land by 50 m. */
const YARD = 2.52
export interface Land {
  height(x: number, z: number): number
  /** Height added by table mountains. */
  mesa(x: number, z: number): number
  /** 0 on firm ground, 1 out in the dunes. */
  loose(x: number, z: number): number
}
export function landOf(d: Heights): Land {
  const { dunes, loose: firm, coast } = d,
    hills = d.mountains?.list ?? [],
    tables = d.mesas?.list ?? [],
    basins = d.basins ?? [],
    bumps = d.noise ?? [],
    near = new Float64Array(hills.length)
  const loose = (x: number, z: number) =>
    firm
      ? smooth(firm.from, firm.to, Math.hypot((x - firm.x) / firm.rx, (z - firm.z) / firm.rz)) *
        smooth(50, 90, Math.hypot(x, z))
      : 0
  const mesa = (x: number, z: number) => {
    let h = 0
    for (const m of tables) {
      const dx = (x - m.x) / m.rx,
        dz = (z - m.z) / m.rz
      if (dx * dx + dz * dz > 3.4) continue
      const q = Math.sqrt(dx * dx + dz * dz) + fbm(x * 0.045, z * 0.045, d.mesas!.seed, 3) * 0.42
      // Skirts of scree, then two sheer steps to a flat top.
      h = Math.max(
        h,
        m.height * (0.1 * smooth(1.42, 1.08, q) + 0.45 * smooth(1.08, 1.0, q) + 0.45 * smooth(0.78, 0.7, q)),
      )
    }
    return h
  }
  /** One set of long dunes: a gentle windward climb, a sharp crest and a steep fall. */
  const dune = (x: number, z: number) => {
    const u =
        (x * dunes!.wind[0] + z * dunes!.wind[1] + fbm(x * 0.009, z * 0.009, dunes!.seed, 3) * dunes!.bend) /
        dunes!.length,
      p = u - Math.floor(u)
    const shape = p < 0.7 ? smooth(-0.12, 0.72, p) : 1 - smooth(0.68, 1.02, p)
    return shape * (dunes!.height + fbm(x * 0.013, z * 0.013, dunes!.seed + 10, 2) * dunes!.vary)
  }
  const sea = (x: number, z: number) => -7.5 + fbm(x * 0.02, z * 0.02, 5) * 2
  /** Nothing but separate islets, with flat tops. */
  const islets = (x: number, z: number) => {
    let h = sea(x, z)
    for (const i of d.isles!) {
      const r = Math.hypot(x - i.x, z - i.z) + fbm(x * 0.13, z * 0.13, 8, 2) * i.r * 0.12
      if (r < i.r + 7) h = Math.max(h, mix(sea(x, z), i.height, smooth(i.r + 7, i.r, r) ** 0.6))
    }
    return h
  }
  const dry = d.isles
    ? islets
    : (x: number, z: number) => {
        const r = Math.sqrt(x * x + z * z)
        if (r <= 27) return YARD
        let shore = 1
        if (coast) {
          const c = coast.radius + fbm(x * 0.012, z * 0.012, coast.seed) * coast.vary
          shore = smooth(c + 22, c - 34, r)
          if (shore <= 0) return -7.5 + fbm(x * 0.02, z * 0.02, 5) * 2
        }
        let h = d.base
        for (const n of bumps) h += fbm(x * n.scale, z * n.scale, n.seed, n.octaves) * n.height
        if (hills.length) {
          let any = false
          for (let n = 0; n < hills.length; n++) {
            const m = hills[n],
              mx = (x - m.x) / m.rx,
              mz = (z - m.z) / m.rz
            if ((near[n] = Math.exp(-(mx * mx + mz * mz))) > 1e-7) any = true
          }
          if (any) {
            let up = 0
            const ridge = 1 - Math.abs(fbm(x * 0.017, z * 0.017, d.mountains!.seed, 5) * 1.7)
            for (let n = 0; n < hills.length; n++) up += near[n] * (hills[n].height + ridge * hills[n].ridge)
            h += up
          }
        }
        if (firm) {
          const deep = loose(x, z)
          if (dunes) h += dune(x, z) * (dunes.calm + (1 - dunes.calm) * deep)
          h += deep * firm.lift
        }
        if (tables.length) h += mesa(x, z)
        for (const b of basins) {
          const lx = (x - b.x) / b.rx,
            lz = (z - b.z) / b.rz
          h -= Math.exp(-(lx * lx + lz * lz)) * b.depth
        }
        if (r < 50) h = mix(h, YARD, smooth(50, 27, r))
        return shore >= 1 ? h : mix(-7.5 + fbm(x * 0.02, z * 0.02, 5) * 2, h, shore)
      }
  const { moat: w } = d
  /** Cut down to its bed through everything, the level ground in the middle included. */
  const height = !w
    ? dry
    : (x: number, z: number) => {
        const h = dry(x, z),
          far = Math.abs(Math.sqrt(x * x + z * z) - w.r) - w.width / 2
        return far > w.bank ? h : Math.min(h, mix(-w.depth, h, smooth(-w.bank * 0.4, w.bank, far)))
      }
  return { height, mesa, loose }
}

/** One tile, as the rules see it. */
export interface Tile {
  i: number
  j: number
  x: number
  z: number
  height: number
  road: number
  edge: number
  ground: string
}
export type Rule = (t: Tile) => boolean
/** Compiles rules. Anything costly is worked out at most once a tile, however many rules ask. */
export class Rules {
  private stamp = 0
  private readonly slots = new Map<string, (t: Tile) => number>()
  private readonly land: Land
  private readonly slope: (t: Tile) => number
  constructor(land: Land, slope: (t: Tile) => number) {
    this.land = land
    this.slope = slope
  }
  /** Call for each new tile. */
  next() {
    this.stamp++
  }
  private once(key: string, work: (t: Tile) => number) {
    let f = this.slots.get(key)
    if (!f) {
      let at = -1,
        v = 0
      f = t => {
        if (at !== this.stamp) {
          at = this.stamp
          v = work(t)
        }
        return v
      }
      this.slots.set(key, f)
    }
    return f
  }
  noise(n: NoiseSpec) {
    const { scale, seed, octaves } = n
    return this.once(`${scale} ${seed} ${octaves}`, t => fbm(t.x * scale, t.z * scale, seed, octaves))
  }
  compile(w: Where): Rule {
    const tests: Rule[] = [],
      wobble = w.wobble ? this.noise(w.wobble) : null
    const add = (r: Range | undefined, value: (t: Tile) => number) => {
      if (!r) return
      const { above, below, wobble: k = 0 } = r
      if (!wobble || !k) {
        if (above !== undefined) tests.push(t => value(t) > above)
        if (below !== undefined) tests.push(t => value(t) < below)
        return
      }
      if (above !== undefined) tests.push(t => value(t) > above + wobble(t) * k)
      if (below !== undefined) tests.push(t => value(t) < below + wobble(t) * k)
    }
    if (w.on) {
      const on = new Set<string>(w.on)
      tests.push(t => on.has(t.ground))
    }
    add(w.road, t => t.road)
    add(w.height, t => t.height)
    add(w.edge, t => t.edge)
    add(
      w.luck,
      this.once('luck', t => hash(t.i, t.j, 93)),
    )
    add(
      w.mesa,
      this.once('mesa', t => this.land.mesa(t.x, t.z)),
    )
    add(
      w.loose,
      this.once('loose', t => this.land.loose(t.x, t.z)),
    )
    add(w.slope, this.once('slope', this.slope))
    if (w.near) {
      const { x, z, stretch = 1 } = w.near
      add(w.near, t => Math.hypot((t.x - x) / stretch, t.z - z))
    }
    for (const n of w.noise ?? []) add(n, this.noise(n))
    return t => {
      for (let i = 0; i < tests.length; i++) if (!tests[i](t)) return false
      return true
    }
  }
}
