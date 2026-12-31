import type { Vector3 } from 'three'
import type { Part } from './build.ts'
import { colorIndex } from './catalog.ts'
import { cellsOf, puzzleKey, wallOf, type HoistSpec, type PuzzleSpec } from './puzzles.ts'
import { boardTop, middleOf, type BoardSpec } from './puzzles/board.ts'
import { grooved, grooveWay, type Frame } from './puzzles/groove.ts'
import { railOf } from './puzzles/hoist.ts'
import { Hoists } from './puzzles/hoists.ts'
import { moldsOf } from './puzzles/molds.ts'
import { BURST, pairsOf } from './puzzles/pairs.ts'
import { beside, wayBetween, type Ends } from './puzzles/paths.ts'
import { makeRig, type Rig } from './puzzles/rig.ts'
import type { Sim } from './sim.ts'
import { PLATE, STUD, STUD_HEIGHT } from './units.ts'

/** Two stones of a wall, and what joins them. Or one crucible of a board of molds, and what is poured around it. */
export interface Pair {
  /** Its place in the file, from 0. */
  n: number
  /** The color of its stones, by its place in the list of colors. */
  color: number
  /** The cells its stones stand on. A mold has one crucible, so both are the same. */
  ends: Ends
  /** The number on a crucible: how many cells it pours. Stones that are joined in pairs have none. */
  count?: number
  /** Of a mold: the cells that the finished board gives it, row by row. */
  home?: readonly number[]
  /**
   * The cells from one stone to the other, both included, while an unbroken chain of its color joins them. Of a mold,
   * its own cells, while what is poured around its crucible is exactly those.
   */
  way: readonly number[] | null
  /**
   * On a wall that joins its stones by a groove: the cell where the groove breaks off, while tiles of its color reach
   * from stone to stone and the groove does not. A tile there is the wrong shape, or turned the wrong way.
   */
  snag?: number
  /** The time of the world when that was last joined or broken. Long ago for one that was found so. */
  since: number
}
/** How far a puzzle has got. */
export interface Progress {
  /** `<destination>/<puzzle>`. */
  key: string
  spec: PuzzleSpec
  /** The middle of the wall, at its foot. Of a floor, its middle. */
  at: Vector3
  /** Bare studs that hold the right color, those that hold nothing, and all of them. */
  right: number
  dark: number
  all: number
  /**
   * What is still to be covered, in the puzzle's own squares: the cells of a board that have a stud with nothing on it,
   * each the place of one tile or plate. A picture with gaps has no cells, and counts its studs.
   */
  bare: number
  /** The stones to join, on a wall that has some, or the molds to pour. */
  pairs: readonly Pair[]
  /** The color of each cell of such a wall, or -1 while a stud of it is bare or two colors meet on it. */
  colors: number[]
  /** How far what is built on each cell of such a wall stands out from its back, in meters. */
  proud: Float32Array
  /** The piece on each cell of such a wall, where a single one covers it. */
  over: (Part | undefined)[]
  /** Of a hoist: its rail, what is on it and what its lever last did. */
  rig?: Rig
  /** Once solved it stays so, whatever is taken out of it. */
  readonly solved: boolean
  /** The time of the world when it was solved, or long ago for one that was found so. */
  solvedAt: number
}
/** Something that has just happened to a wall, for whoever draws it or makes it heard. Everybody works it out for themselves from what is built. */
export type WallEvent = { type: 'linked' | 'unlinked'; wall: Progress; pair: Pair } | { type: 'solved'; wall: Progress }

type Spot = ReturnType<typeof cellsOf>[number] & { cell?: number }
type Riddle = Progress & {
  cells: Spot[]
  out: Vector3
  /** Across and up the wall, in the world. */
  frame: Frame
  /** Whether its stones are joined by a groove, and not by color alone. */
  grooved: boolean
  spot: ReturnType<typeof wallOf>['spot']
  next: number[][]
  pairs: Pair[]
}
const LONG_AGO = -1e9

/** The stones of a puzzle that has some: two to a pair, or one crucible with its number. */
function stonesOf(spec: PuzzleSpec): Pick<Pair, 'color' | 'ends' | 'count' | 'home'>[] {
  if (spec.kind === 'pairs') return pairsOf(spec).map(({ color, ends }) => ({ color: colorIndex(color), ends }))
  if (spec.kind !== 'molds') return []
  const board = [...spec.solution.join('')]
  return moldsOf(spec).map(({ letter, color, cell, cells }) => ({
    color: colorIndex(color),
    ends: [cell, cell],
    count: cells,
    home: board.flatMap((l, n) => (l === letter ? [n] : [])),
  }))
}
function riddle(sim: Sim, key: string, spec: PuzzleSpec, x: number, z: number): Riddle {
  const cells: Spot[] = cellsOf(spec, x, z),
    { out, spot, right, up } = wallOf(spec, x, z),
    { terrain } = sim,
    [w, h] = spec.kind === 'pairs' || spec.kind === 'molds' ? spec.field.cells : [0, 0]
  return {
    key,
    spec,
    // A hoist has no wall and no studs to cover: the middle of its rail is where it is.
    rig: spec.kind === 'hoist' ? makeRig(key, spec, x, z, terrain.doors, (x, z) => terrain.heightAt(x, z)) : undefined,
    at:
      spec.kind === 'hoist'
        ? railOf(spec, x, z).spot(spec.rail / 2)
        : spot(spec.size[0] / 2, spec.faces === 'up' ? spec.size[1] / 2 : 0),
    right: 0,
    dark: cells.length,
    all: cells.length,
    bare: new Set(cells.map((c, n) => c.cell ?? -1 - n)).size,
    pairs: stonesOf(spec).map((stone, n) => ({ ...stone, n, way: null, since: LONG_AGO })),
    colors: [],
    proud: new Float32Array(w * h),
    over: [],
    // Asked for each time: a world that has only just been loaded knows it before its first step.
    get solved() {
      return terrain.solved.has(key)
    },
    solvedAt: LONG_AGO,
    cells,
    out,
    frame: { right, up },
    grooved: spec.kind === 'pairs' && grooved(spec),
    spot,
    next: beside(w, h),
  }
}

/** Watches the puzzles of a world. Everybody sees how far each has got, and whoever runs the world says when one is solved. */
export class Puzzles {
  readonly listeners: ((e: WallEvent) => void)[] = []
  /** Those of them that are hoists: their levers, and what goes on their rails. */
  readonly hoists: Hoists
  private readonly sim: Sim
  private readonly riddles: Riddle[]
  private revision = -1
  private marks = -1
  private loads = -1
  /** Whether this was a copy of another world when it was last looked at, and which puzzles were solved. */
  private copied = false
  private readonly known = new Set<string>()

  constructor(sim: Sim) {
    this.sim = sim
    this.riddles = sim.terrain.offshore.flatMap(o =>
      (o.spec.puzzles ?? []).map(spec => riddle(sim, puzzleKey(o.spec, spec.id), spec, o.x, o.z)),
    )
    this.hoists = new Hoists(
      sim,
      this.riddles.filter((r): r is Riddle & { rig: Rig; spec: HoistSpec } => !!r.rig),
    )
  }
  get list(): readonly Progress[] {
    return this.riddles
  }
  of(key: string): Progress | undefined {
    return this.riddles.find(r => r.key === key)
  }
  /**
   * The cell of a board of pairs or of molds that a place on it is over, and the middle of that cell on its studs:
   * where a piece that covers one cell exactly belongs.
   */
  cellAt(p: Vector3): { wall: Progress; cell: number; middle: Vector3 } | undefined {
    for (const r of this.riddles) {
      if (!r.pairs.length || r.at.distanceTo(p) > 30) continue
      const spec = r.spec as BoardSpec,
        half = spec.field.cell / 2,
        off = p.clone().sub(r.spot(0, 0)),
        across = off.dot(r.frame.right) / STUD,
        rise = off.dot(r.frame.up) / STUD
      // On the board, or on what is built on it: not on the wall behind, nor far out in the room.
      if (Math.abs(off.dot(r.out) - boardTop(spec) * PLATE) > 0.6) continue
      for (let cell = 0; cell < r.proud.length; cell++) {
        const [i, j] = middleOf(spec, cell)
        if (Math.abs(across - i) <= half && Math.abs(rise - j) <= half)
          return { wall: r, cell, middle: placeOn(r, cell) }
      }
    }
    return undefined
  }
  /** The pair that a piece of a wall is a stone of, and which of its two. Of a crucible, its mold. */
  stoneOf(part: Part): { wall: Progress; pair: Pair; end: 0 | 1 } | undefined {
    if (!part.kept) return undefined
    const { pos } = part.links[0]
    for (const wall of this.riddles) {
      if (!wall.pairs.length || wall.at.distanceTo(pos) > 25) continue
      for (const pair of wall.pairs)
        for (const end of [0, 1] as const) {
          const off = placeOn(wall, pair.ends[end]).sub(pos),
            deep = off.dot(wall.out)
          off.addScaledVector(wall.out, -deep)
          // On the board, not a piece of the board.
          if (off.length() < ((wall.spec as BoardSpec).field.cell * STUD) / 2 - 0.01 && deep < 0.01)
            return { wall, pair, end }
        }
    }
    return undefined
  }

  step(dt: number) {
    if (!this.riddles.length) return
    const { build, terrain, mirror } = this.sim
    if (this.revision !== build.revision || this.marks !== terrain.marks) {
      // What was there before we came has not just happened.
      const first = this.loads !== build.loads || this.copied !== build.copied
      this.loads = build.loads
      this.revision = build.revision
      this.copied = build.copied
      for (const r of this.riddles) this.look(r, first)
      this.hoists.look()
      // Where a groove joins the stones, the right colors are not enough: every groove has to run through.
      // A hoist has no studs to cover, and is never solved by what is built: its lever does that.
      const done = this.riddles.filter(
        r => !r.rig && r.right === r.all && !terrain.solved.has(r.key) && (!r.grooved || r.pairs.every(p => p.way)),
      )
      if (done.length && !mirror) terrain.solve([...terrain.solved, ...done.map(r => r.key)])
      this.marks = terrain.marks
      for (const r of this.riddles) this.tell(r, first)
    }
    this.hoists.step(dt)
    // The light of a wall of pairs bursts first, and then the stone moves. Molds flare in turn for as long.
    const wait = this.riddles.filter(r => r.pairs.length && this.sim.time - r.solvedAt < BURST).map(r => r.key)
    terrain.moveDoors(dt, [this.sim.character, ...this.sim.others.values()], wait)
  }
  /** Whether it has just been solved, or put up afresh. */
  private tell(r: Riddle, first: boolean) {
    if (r.solved === this.known.has(r.key)) return
    if (r.solved) this.known.add(r.key)
    else this.known.delete(r.key)
    const now = r.solved && !first
    r.solvedAt = now ? this.sim.time : LONG_AGO
    if (now) this.emit({ type: 'solved', wall: r })
  }
  private emit(e: WallEvent) {
    for (const f of this.listeners) f(e)
  }
  /** Any piece whose underside is on the stud counts, whatever its shape. */
  private look(r: Riddle, first: boolean) {
    r.right = r.dark = 0
    r.proud.fill(0)
    const colors: number[] = (r.colors = []),
      over: (Part | undefined)[] = (r.over = []),
      // The cells with a bare stud, and below zero each bare stud that is in no cell.
      open = new Set<number>()
    for (const [n, { pos, color, cell }] of r.cells.entries()) {
      let on: Part | undefined
      this.sim.build.worldIndex.near(pos, 0.03, ref => {
        if (ref.type === 'tube' && ref.dir.dot(r.out) < -0.99) on ??= ref.link.part
      })
      if (!on) {
        r.dark++
        open.add(cell ?? -1 - n)
      } else if (on.color === color) r.right++
      if (cell === undefined) continue
      const now = on ? on.color : -1
      over[cell] = colors[cell] === undefined || over[cell] === on ? on : undefined
      colors[cell] = colors[cell] === undefined || colors[cell] === now ? now : -1
      if (on) r.proud[cell] = Math.max(r.proud[cell], heightOf(on))
    }
    r.bare = open.size
    if (r.spec.kind === 'pairs' || r.spec.kind === 'molds') this.join(r, r.spec, colors, first)
  }
  /** Where the groove leads from one stone of a pair toward the other. */
  private led(r: Riddle, p: Pair, colors: number[]) {
    return grooveWay(r.next, (r.spec as BoardSpec).field.cells[0], p.ends, r.frame, tileOn(r, p, colors))
  }
  private join(r: Riddle, spec: BoardSpec & { kind: string }, colors: number[], first: boolean) {
    const board = boardTop(spec) * PLATE,
      pots = spec.kind === 'molds' ? new Set(r.pairs.map(p => p.ends[0])) : null
    for (let n = 0; n < r.proud.length; n++) r.proud[n] = board + (r.proud[n] || PLATE)
    for (const p of r.pairs) for (const n of p.ends) colors[n] = p.color
    for (const p of r.pairs) {
      const joined = pots ? poured(r.next, p, colors, pots) : wayBetween(r.next, ...p.ends, n => colors[n] === p.color),
        // Tiles of its color may reach across and their groove not: then it is not joined, and here is where.
        led = joined && r.grooved ? this.led(r, p, colors) : null,
        way = led ? led.way : joined,
        was = p.way
      p.snag = led && !led.way ? led.snag : undefined
      // The same way stays the same list, so that whoever draws it can tell.
      if (!way || way.join() !== was?.join()) p.way = way
      if (!way === !was) continue
      p.since = first ? LONG_AGO : this.sim.time
      if (!first) this.emit({ type: way ? 'linked' : 'unlinked', wall: r, pair: p })
    }
  }
}
/** A tile of a pair's own color, as it is turned. */
const tileOn = (r: Riddle, p: Pair, colors: number[]) => (cell: number) => {
  const on = colors[cell] === p.color && !r.pairs.some(q => q.ends.includes(cell)) ? r.over[cell] : undefined
  return on && { def: on.def, quat: on.links[0].quat }
}
/**
 * The cells of a mold that is poured rightly, or null. Whatever of its color is joined to its crucible, side by side
 * and not through another crucible, must be the mold that the finished board has there. Another rectangle of its
 * number will not do: what a player sees filled is right, and stays right while the rest is worked out.
 */
function poured(next: number[][], p: Pair, colors: number[], pots: ReadonlySet<number>) {
  const home = p.home ?? [],
    mine = new Set([p.ends[0]])
  for (const c of mine) for (const n of next[c]) if (colors[n] === p.color && !pots.has(n)) mine.add(n)
  return mine.size === home.length && home.every(c => mine.has(c)) ? home : null
}
/** The middle of a cell in the world, at the studs of the board. */
function placeOn(r: Riddle, cell: number) {
  const spec = r.spec as BoardSpec
  return r.spot(...middleOf(spec, cell), boardTop(spec) * PLATE)
}
/** How far a piece stands out from the studs it is on, with its own. */
const heightOf = ({ def }: Part) =>
  def.h * PLATE + (def.connectors.some(c => c.type === 'stud' && c.dir.y > 0.9) ? STUD_HEIGHT : 0)
