import type { Part, Patch } from '../core/build.ts'
import type { Sim } from '../core/sim.ts'

/** What everyone already knows about the builds, separate from the games' own scoreboards. */
export class Changes {
  private readonly known = new Map<number, string>()
  private active: Part[] = []
  private readonly activeMeta = new Map<number, [boolean | undefined, number | undefined, unknown]>()
  private revision = -1
  private marks = -1

  /** Says it again, however it is. A piece that has gone since is still one that they know of, so that they are told it went. */
  forget(id: number) {
    if (this.known.has(id)) this.known.set(id, '')
    this.activeMeta.delete(id)
    this.revision = -1
  }
  review() {
    this.revision = -1
  }
  private signOf(p: Part) {
    const d = p.def,
      l = p.links[0]
    return `${d.id} ${p.by ?? 0} ${p.color} ${p.ground} ${p.up} ${p.channel} ${!!p.loose} ${p.keys ? JSON.stringify(p.keys) : ''} ${l.pos.x.toFixed(4)} ${l.pos.y.toFixed(4)} ${l.pos.z.toFixed(4)} ${l.quat.x.toFixed(3)} ${l.quat.y.toFixed(3)} ${l.quat.z.toFixed(3)} ${p.links.map(k => `${k.group.id}${k.group.fixed}`)} ${p.edges.map(e => `${e.a.part.id}.${e.a.index}-${e.b.part.id}.${e.b.index}`)}`
  }
  read(sim: Sim, where: Map<number, number[]>, moved: Set<number>) {
    const { build } = sim,
      all = this.revision !== build.revision,
      changed: Part[] = [],
      gone: number[] = []
    this.revision = build.revision
    if (all) {
      this.active = []
      this.activeMeta.clear()
      for (const p of build.parts.values()) {
        const d = p.def
        if (d.lift || d.hover || d.thrust || d.seat || d.joint) {
          this.active.push(p)
          this.activeMeta.set(p.id, [p.up, p.channel, p.keys])
        }
        const sign = this.signOf(p)
        if (this.known.get(p.id) !== sign) {
          this.known.set(p.id, sign)
          changed.push(p)
        }
      }
      for (const id of [...this.known.keys()])
        if (!build.parts.has(id)) {
          this.known.delete(id)
          gone.push(id)
        }
      const live = new Set<number>()
      for (const o of build.groups) live.add(o.id)
      for (const id of [...where.keys()])
        if (!live.has(id)) {
          where.delete(id)
          moved.delete(id)
        }
    } else {
      // Fast path when structure has not changed: only balloons, hover pads, channels and seat keys mutate in place.
      for (let i = 0; i < this.active.length; i++) {
        const p = this.active[i],
          prev = this.activeMeta.get(p.id)
        if (prev && prev[0] === p.up && prev[1] === p.channel && prev[2] === p.keys) continue
        this.activeMeta.set(p.id, [p.up, p.channel, p.keys])
        const sign = this.signOf(p)
        if (this.known.get(p.id) !== sign) {
          this.known.set(p.id, sign)
          changed.push(p)
        }
      }
    }
    const { terrain } = sim,
      marked = terrain.marks !== this.marks
    this.marks = terrain.marks
    const patch: Patch | null =
      changed.length || gone.length || marked ? { ...build.describe(changed), gone, ...terrain.told } : null

    return patch
  }
}
