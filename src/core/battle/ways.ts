import type { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import type { Nav } from '../nav.ts'
import type { Fighter } from './fighter.ts'

/** How far everywhere is from a place, and when that was worked out. */
interface Path {
  field: Float32Array
  x: number
  z: number
  t: number
}

/** Finds everybody's way around walls and up stairs, and keeps what it found for a while. */
export class Ways {
  private readonly battle: Battle
  private readonly paths = new Map<Fighter, Path>()
  /** The way to each hero, for everybody who is after them. */
  private readonly trails = new Map<Fighter, Path>()

  constructor(battle: Battle) {
    this.battle = battle
  }
  /** Which way a hero should walk to get somewhere, around walls and up stairs. */
  toward(f: Fighter, to: Vector3): [number, number] | null {
    const { nav } = this.battle,
      dx = to.x - f.pos.x,
      dz = to.z - f.pos.z,
      l = Math.hypot(dx, dz) || 1,
      straight: [number, number] = [dx / l, dz / l]
    if (!nav || (l < 2.5 && Math.abs(to.y - f.pos.y) < 1)) return straight
    if (this.battle.entrances && nav.clear(f.pos.x, f.pos.z, to.x, to.z)) return straight
    return nav.way(this.path(nav, this.paths, f, to, 9), f.pos.x, f.pos.z, f.pos.y, 9) ?? (l < 6 ? straight : null)
  }
  /** Which way to go after a hero in the arena. Everybody after the same one shares the work of finding it. */
  after(f: Fighter, o: Fighter): [number, number] {
    const { nav } = this.battle,
      x = o.pos.x - f.pos.x,
      z = o.pos.z - f.pos.z,
      l = Math.hypot(x, z) || 1
    if (nav && l > 1.5 && !nav.clear(f.pos.x, f.pos.z, o.pos.x, o.pos.z)) {
      const w = nav.way(this.path(nav, this.trails, o, o.pos, 0), f.pos.x, f.pos.z, f.pos.y)
      if (w) return w
    }
    return [x / l, z / l]
  }
  /** A gate has opened or shut, so every way has to be found again. */
  astray() {
    for (const all of [this.paths, this.trails]) for (const p of all.values()) p.t = -9
  }
  /** How far everywhere is from there, worked out again once it has moved. */
  private path(nav: Nav, all: Map<Fighter, Path>, key: Fighter, to: Vector3, drop: number) {
    let p = all.get(key)
    if (!p) all.set(key, (p = { field: new Float32Array(nav.w * nav.h), x: 1e9, z: 1e9, t: -9 }))
    if (
      p.t < 0 ||
      (this.battle.time - p.t > 0.5 && Math.hypot(p.x - to.x, p.z - to.z) > 1.2) ||
      this.battle.time - p.t > 6
    ) {
      nav.field(to.x, to.z, drop, p.field)
      p.x = to.x
      p.z = to.z
      p.t = this.battle.time
    }
    return p.field
  }
}
