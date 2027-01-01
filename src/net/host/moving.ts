import { stanceOf, type Stance } from '../../core/other.ts'
import type { Sim } from '../../core/sim.ts'
import { sameInts } from '../checked.ts'
import type { Host } from '../host.ts'
import { packStance, type NowWire } from '../messages.ts'
import { report, wormReport } from '../telling.ts'

/** One word about where everything is, while it is put together. */
interface Word {
  /** Which word it is, for whatever is told of only now and then. */
  turn: number
  /** Whether somebody hears it who knows nothing yet. */
  all: boolean
  /** Set by whoever has something to say that must not be lost: that it has come to rest, or that it is another matter now. */
  sure: boolean
}

/** Loose builds: which, where, and how turned, eight numbers each. */
class Builds {
  /** Where each was when that was last told, and which of them have still to be told that they are at rest. */
  readonly where = new Map<number, number[]>()
  readonly moved = new Set<number>()
  read(sim: Sim, word: Word) {
    const out: number[] = []
    for (const o of sim.build.groups)
      if (!o.fixed) {
        const t = o.body.translation(),
          r = o.body.rotation()
        const x = Math.round(t.x * 1000),
          y = Math.round(t.y * 1000),
          z = Math.round(t.z * 1000)
        // All four: working one out from the others is a degree out when something faces the other way.
        const qx = Math.round(r.x * 1e4),
          qy = Math.round(r.y * 1e4),
          qz = Math.round(r.z * 1e4),
          qw = Math.round(r.w * 1e4)
        const last = this.where.get(o.id)
        if (
          !last ||
          last[0] !== x ||
          last[1] !== y ||
          last[2] !== z ||
          last[3] !== qx ||
          last[4] !== qy ||
          last[5] !== qz ||
          last[6] !== qw
        ) {
          if (last) {
            last[0] = x
            last[1] = y
            last[2] = z
            last[3] = qx
            last[4] = qy
            last[5] = qz
            last[6] = qw
          } else this.where.set(o.id, [x, y, z, qx, qy, qz, qw])
          out.push(o.id, x, y, z, qx, qy, qz, qw)
          this.moved.add(o.id)
        } else if (this.moved.delete(o.id)) {
          // Settled to rest: send final pose once reliably so slow guests stop on the exact spot.
          out.push(o.id, x, y, z, qx, qy, qz, qw)
          word.sure = true
        }
      }
    return out
  }
}

/** Machines that run or have a driver. */
class Machines {
  private readonly rolling = new Set<number>()
  private readonly last = new Map<number, number[]>()
  private readonly moved = new Set<number>()
  read(sim: Sim, word: Word) {
    const out: number[][] = []
    for (const v of sim.vehicles.machines) {
      const id = v.frameLink.part.id,
        on = v.moving || v.occupied
      if (!on && !this.rolling.has(id)) continue
      const rep = report(v),
        prev = this.last.get(id)
      if (!on) {
        out.push(rep)
        this.rolling.delete(id)
        this.last.delete(id)
        this.moved.delete(id)
        word.sure = true
      } else {
        const edge = !prev || rep[1] !== prev[1] || rep[6] !== prev[6] || rep[7] !== prev[7]
        if (edge || (word.turn % 2 === 0 && !sameInts(rep, prev))) {
          out.push(rep)
          this.last.set(id, rep)
          this.moved.add(id)
        }
        // Running steadily: say so once for certain, or a slow guest is left with the wrong throttle or an empty seat.
        else if (sameInts(rep, prev) && this.moved.delete(id)) {
          out.push(rep)
          word.sure = true
        }
        this.rolling.add(id)
      }
    }
    return out
  }
  again() {
    this.last.clear()
  }
}

class Worms {
  /** Which are above the sand. The others are told of less often. */
  private readonly up = new Map<number, boolean>()
  read(sim: Sim, word: Word) {
    const out: number[][] = []
    for (let i = 0; i < sim.worms.list.length; i++) {
      const o = sim.worms.list[i],
        up = o.out >= 0 || o.rider !== null,
        flipped = this.up.get(i) !== up
      if (!up && !flipped && word.turn % 3 !== 0 && !word.all) continue
      this.up.set(i, up)
      if (flipped) word.sure = true
      out.push([i, ...wormReport(o)])
    }
    return out
  }
}

/** The figures of all players, but in a battle, where they are their heroes. */
class People {
  private readonly last = new Map<number, number[]>()
  private readonly moved = new Set<number>()
  read({ sim, side, battle, guests }: Host, word: Word) {
    const out: number[][] = []
    if (battle) return out
    this.add(out, 0, side.me().stance, word)
    for (const g of guests.values())
      if (g.ready) this.add(out, g.who.id, stanceOf(g.other, g.other, sim.worms, sim.eagles), word)
    return out
  }
  private add(out: number[][], id: number, s: Stance, word: Word) {
    const packed = packStance(s, false),
      last = this.last.get(id)
    if (!sameInts(packed, last)) {
      // Sitting down and getting up must arrive.
      if (!last || (packed[0] & 128) !== (last[0] & 128)) word.sure = true
      this.last.set(id, packed)
      out.push([id, ...packed])
      this.moved.add(id)
    } else if (this.moved.delete(id)) {
      out.push([id, ...packed])
      word.sure = true
    }
  }
  again() {
    this.last.clear()
  }
  forget(id: number) {
    this.last.delete(id)
    this.moved.delete(id)
  }
}

const eagles = (sim: Sim) => sim.eagles.list.map(o => o.state.map((v, i) => Math.round(v * (i < 6 ? 1000 : 100))))

/**
 * Where everything is that moves, for `NowWire`. There is a class above for each kind of thing: its `read` gives what is new about
 * them, and remembers it. Another kind of thing that moves is another class, with its place at the end of `NowWire` and of the list in
 * `tell`, and a method in `src/net/guest/moving.ts` that takes it in.
 */
export class Moving {
  readonly builds = new Builds()
  private readonly machines = new Machines()
  private readonly worms = new Worms()
  private readonly people = new People()
  private turn = 0
  private all = false
  /** How many words in a row there was nothing to say. */
  private quiet = 0

  /** Somebody has come, or missed something: the next word says where everybody is, and arrives. */
  again() {
    this.people.again()
    this.machines.again()
    this.all = true
  }
  /** Somebody has left. */
  forget(id: number) {
    this.people.forget(id)
  }
  /** Says where everything is, if anything has moved. Now and then only what time it is. */
  tell(host: Host) {
    const { sim } = host,
      word: Word = { turn: ++this.turn, all: this.all, sure: this.all },
      rows = [
        this.builds.read(sim, word),
        this.machines.read(sim, word),
        this.worms.read(sim, word),
        this.people.read(host, word),
        eagles(sim),
        sim.companionPose?.(word.all) ?? [],
      ],
      t = Math.round(sim.time * 1e4)
    if (word.all || rows.some(x => x.length)) {
      const wire: NowWire = [t]
      for (const x of rows) wire.push(x.length ? (x as number[] & number[][]) : 0)
      while (wire.at(-1) === 0) wire.pop()
      host.line.all(wire, !word.sure)
      this.all = false
      this.quiet = 0
    } else if (++this.quiet >= 8) {
      host.line.all([t], true)
      this.quiet = 0
    }
  }
}
