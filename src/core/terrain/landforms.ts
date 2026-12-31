/** The shapes a destination's land is made of. Each is plain numbers in its file: docs/adding-a-destination.md. */
import type { Form, LandSpec, SurfaceRule } from '../destination.ts'
import type { NoiseSpec, Range } from '../island.ts'
import { fbm, mix, smooth } from '../noise.ts'
import { PLATE } from '../units.ts'
import { TILE } from './grid.ts'

/** The sea bed everywhere between islands. */
export const SEABED = -6.44
/** One tile while its height is worked out. `x` and `z` are measured from the middle of the destination. */
export interface Spot {
  x: number
  z: number
  /** The land's large and small roughness here, -1 to 1. */
  rock: number
  sand: number
  /** 0 out at sea, 1 well inside the coast. */
  shore: number
  h: number
  /** What the land stands in: the sea bed, or the dunes of a dry world. */
  under: number
}
/** A shape that has its numbers. */
export interface Made {
  raise(s: Spot): void
  /** How far it has taken hold here, 0 to 1. With a name, whether that part of it is here. */
  part(name: string | undefined, s: Spot): number
  /** Whether the ground here stays in plates however high it is. */
  fine?(): boolean
}

const sq = (v: number) => v * v
/** 1 inside a rectangle, falling to 0 over `blend` meters outside it. */
const area = (x: number, z: number, rx: number, rz: number, blend: number) =>
  smooth(blend, 0, Math.max(Math.abs(x) - rx, Math.abs(z) - rz))

/** A breached summit, radial flutes and winding lava channels. */
function volcano(f: Extract<Form, { shape: 'volcano' }>): Made {
  const c = f.crater,
    floor = f.rim - 2.24
  let r = 0,
    rim = 0,
    heat = 100
  return {
    raise(s) {
      const u = s.x - f.x,
        v = s.z - f.z,
        rock = s.rock
      r = Math.hypot(u, v)
      const a = Math.atan2(v, u)
      const ribs = Math.sin(a * 12 + r * 0.055) + 0.54 * Math.sin(a * 21 - r * 0.088)
      const slope = r + (ribs * 2.7 + rock * 7) * smooth(c - 2, c + 33, r)
      const summit = f.height + Math.sin(5 * a) * 1.4 + Math.cos(a * 3) * 2.1
      const hill = Math.max(0, 1 - (slope - (c + 1)) / (f.foot - c - 1))
      const erupt = Math.max(0, Math.min(1, hill)) ** 1.55
      let h = mix(s.h, summit + 1.5 * rock, erupt)
      h += smooth(c, c * 2, r) * smooth(f.foot + 2, c + 18, r) * (rock * 5.5 + ribs * 1.5)
      rim = r + rock * 1.3
      if (rim < c) h = mix(floor, h, smooth(c - 4, c, rim))
      // A broken lip with hot rivers running down the slopes.
      heat = 100
      for (const [angle, stop, width] of f.lava ?? []) {
        if (Math.cos(a - angle) <= 0 || r >= stop) continue
        const offset = Math.abs(Math.sin(a - angle - 0.079 * Math.sin(0.15 * r + angle) - rock * 0.13)) * r
        heat = Math.min(heat, offset / (width * (1.45 - (0.72 * r) / stop)))
      }
      if (heat < 1.6 && rim >= c - 2.4) h -= smooth(1.6, 1, heat) * 0.42
      if (heat < 1.6 && rim < c + 3 && rim > c - 2.5)
        h = mix(h, floor, smooth(1.6, 1, heat) * smooth(c + 3, c - 2, rim))
      s.h = h
    },
    part(name, s) {
      const hot = rim < c - 2.4 || heat < 1
      if (name === 'fire') return Number(hot && (heat < 0.45 || (rim < c - 2.4 && s.sand > 0.02)))
      if (name === 'lava') return Number(hot)
      if (name === 'crater') return Number(r < c + 6)
      return Number(r < f.foot)
    },
    fine: () => rim <= c - 1,
  }
}

/** A bench of cliffs over a plunge pool, with a stream running out to the north. */
function falls(f: Extract<Form, { shape: 'falls' }>): Made {
  let pool = 0,
    cliff = 0
  return {
    raise(s) {
      const fx = s.x - f.x,
        fz = s.z - f.z
      cliff = Math.sqrt(sq(fx / 19) + sq((fz - 9) / 11)) + s.rock * 0.26
      let h = Math.max(s.h, mix(s.under, 16 + s.rock * 5, smooth(1.25, 0.76, cliff)))
      h = mix(h, 16.1, area(fx, fz - 4.1, 5, 3.9, 3))
      pool = Math.hypot(fx, (fz + 7) * 1.2)
      h = mix(h, -1.8, smooth(11, 7, pool) * smooth(0.3, -0.5, fz))
      const stream = Math.abs(fx + Math.sin(fz * 0.28) * 2)
      s.h = mix(h, -1.2, smooth(6, 2, stream) * smooth(-9, -13, fz) * smooth(-40, -27, fz))
    },
    part: (name, s) => (name === 'pool' ? Number(s.h < 0 && pool < 10) : smooth(1.25, 0.76, cliff)),
  }
}

/** Level ground to build on. */
function flat(f: Extract<Form, { shape: 'flat' }>): Made {
  const y = f.plates * PLATE
  let w = 0
  return {
    raise(s) {
      w = area(s.x - f.x, s.z - f.z, f.rx, f.rz, f.blend)
      s.h = mix(s.h, y, w)
    },
    part: () => w,
  }
}

/** A path that climbs from one height to another. */
function ramp(f: Extract<Form, { shape: 'ramp' }>): Made {
  const [a, from] = f.from,
    [b, to] = f.to
  let w = 0
  return {
    raise(s) {
      w = area(s.x - f.x, s.z - f.z, f.rx, f.rz, f.blend)
      s.h = mix(s.h, mix(from * PLATE, to * PLATE, smooth(a, b, f.along === 'z' ? s.z : s.x)), w)
    },
    part: () => w,
  }
}

/** A level oval with a ragged edge: a beach, a sand bar. */
function oval(f: Extract<Form, { shape: 'oval' }>): Made {
  const y = f.plates * PLATE,
    [out, inside] = f.edge ?? [1.4, 0.9]
  let w = 0
  return {
    raise(s) {
      w = smooth(out, inside, Math.hypot((s.x - f.x) / f.rx, (s.z - f.z) / f.rz) + s.sand * (f.ragged ?? 0.18))
      s.h = mix(s.h, y, w)
    },
    part: () => w,
  }
}

/** A runway along z, with its edge lines, center dashes, piano keys and thresholds. */
function airstrip(f: Extract<Form, { shape: 'airstrip' }>): Made {
  const y = f.plates * PLATE,
    { rx, rz } = f
  let w = 0
  return {
    raise(s) {
      w = area(s.x - f.x, s.z - f.z, rx, rz, f.blend)
      s.h = mix(s.h, y, w)
    },
    part(name, s) {
      if (!name || w <= 0.97) return w
      const dx = Math.abs(s.x - f.x),
        z = s.z - f.z,
        dz = Math.abs(z)
      if (name === 'ends') return Number(dz > rz - 9 && dz < rz - 8)
      if (name !== 'lines') return 0
      const edge = dx > rx - 1.2 && dx < rx - 0.5,
        dash = dx < 0.5 && Math.floor((z + rz + 2) / 4) % 2 === 0,
        keys = dz > rz - 7 && dz < rz - 2 && dx < rx - 1.5 && Math.floor(dx / TILE) % 2 === 1
      return Number(edge || dash || keys)
    },
  }
}

/** A round hill, or with a height below nothing, a hollow. It does not rise out of the sea. */
function hill(f: Extract<Form, { shape: 'hill' }>): Made {
  let w = 0
  return {
    raise(s) {
      w = Math.exp(-(sq((s.x - f.x) / f.rx) + sq((s.z - f.z) / f.rz)))
      s.h += w * f.height * s.shore
    },
    part: () => w,
  }
}

const SHAPES = { volcano, falls, flat, ramp, oval, airstrip, hill } as const

/** Works out one tile: its height in meters, the ground it shows, and whether it steps in whole bricks. `dunes` are
 * the heights of a dry world, measured from the same middle. Without them the land stands in the sea. */
export function landOf(
  d: LandSpec,
  rules: SurfaceRule[],
  surfaces: string[],
  seat: (s: Spot) => void,
  dunes?: (x: number, z: number) => number,
) {
  const made = d.forms.map(f => (SHAPES[f.shape] as (f: Form) => Made)(f)),
    named = new Map(d.forms.map((f, i) => [f.name, made[i]])),
    fine = made.filter(m => m.fine)
  const { rough, fine: grain, coast } = d,
    [sx, sz] = coast.stretch ?? [1, 1]
  const s: Spot = { x: 0, z: 0, rock: 0, sand: 0, shore: 0, h: 0, under: SEABED }
  // Shapes that lay land of their own, wherever the coast is.
  const laid = made.filter((_, i) => d.forms[i].shape !== 'hill')
  // Anything costly is worked out at most once a tile, however many rules ask.
  let stamp = 0
  const fields = new Map<string, () => number>()
  const noise = (n: NoiseSpec) => {
    const key = `${n.scale} ${n.seed} ${n.octaves}`
    let f = fields.get(key)
    if (!f) {
      let at = -1,
        v = 0
      f = () => {
        if (at !== stamp) {
          at = stamp
          v = fbm(s.x * n.scale, s.z * n.scale, n.seed, n.octaves)
        }
        return v
      }
      fields.set(key, f)
    }
    return f
  }
  const rock = noise(rough),
    sand = noise(grain),
    wander = coast.wander && noise(coast.wander)
  const tests = rules.map(r => {
    const all: (() => boolean)[] = [],
      wobble = r.wobble ? noise(r.wobble) : null
    const add = (range: Range | undefined, value: () => number) => {
      if (!range) return
      const { above, below, wobble: k = 0 } = range,
        shift = wobble && k ? () => wobble() * k : () => 0
      if (above !== undefined) all.push(() => value() > above + shift())
      if (below !== undefined) all.push(() => value() < below + shift())
    }
    if (r.in) {
      const [form, part] = r.in.split('.'),
        m = named.get(form)!,
        over = r.over ?? 0.97
      all.push(() => m.part(part, s) > over)
    }
    add(r.height, () => s.h)
    add(r.x, () => s.x)
    add(r.z, () => s.z)
    for (const n of r.noise ?? []) add(n, noise(n))
    return { all, surface: surfaces.indexOf(r.ground) }
  })
  return (x: number, z: number, edge: number) => {
    stamp++
    s.x = x
    s.z = z
    s.rock = rock()
    s.sand = sand()
    const reach =
      Math.hypot(x * sx, z * sz) + s.rock * (coast.rough ?? 0) + (wander ? wander() * coast.wander!.height : 0)
    s.shore = smooth(coast.radius, coast.radius - coast.beach, reach)
    if (dunes) s.under = dunes(x, z)
    s.h = mix(s.under, d.base + s.rock * rough.height + s.sand * grain.height, s.shore)
    for (const m of made) m.raise(s)
    seat(s)
    s.h = mix(s.h, s.under, edge)
    let surface = 0
    // On a dry world the open sand begins where no land is left, whatever its height.
    if (dunes) {
      let hold = s.shore
      for (const m of laid) hold = Math.max(hold, m.part(undefined, s))
      if (hold * (1 - edge) < 0.02) return { h: s.h, surface, stepped: false }
    }
    for (const t of tests) {
      let fits = true
      for (let i = 0; i < t.all.length && fits; i++) fits = t.all[i]()
      if (fits) {
        surface = t.surface
        break
      }
    }
    const stepped = d.stepped !== undefined && s.h > d.stepped && !fine.some(m => m.fine!())
    return { h: s.h, surface, stepped }
  }
}
