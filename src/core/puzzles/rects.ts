/**
 * Rectangles on a grid of cells: every pot has a number and stands in one rectangle of that many cells, and the
 * rectangles fill the grid with none lying over another. Cells are counted along the rows, from the top left. Plain
 * arithmetic, so that a tool can use it as well as the game.
 */
import { PATIENCE, type Answer } from './paths.ts'

/** Where a pot stands, and how many cells its rectangle has. */
export interface Pot {
  cell: number
  cells: number
}
/** The cells from one corner to the opposite one, both included, row by row. */
export function block(w: number, a: number, b: number) {
  const [x0, x1] = [a % w, b % w].sort((p, q) => p - q),
    [y0, y1] = [Math.floor(a / w), Math.floor(b / w)].sort((p, q) => p - q),
    out: number[] = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * w + x)
  return out
}
/** Every rectangle of a pot's size that holds it and no other pot, as its cells. */
export function rectsOf(w: number, h: number, pots: readonly Pot[], k: number) {
  const { cell, cells } = pots[k],
    x = cell % w,
    y = Math.floor(cell / w),
    taken = new Set(pots.map(p => p.cell)),
    out: number[][] = []
  for (let wide = 1; wide <= Math.min(w, cells); wide++) {
    const tall = cells / wide
    if (!Number.isInteger(tall) || tall > h) continue
    for (let x0 = Math.max(0, x - wide + 1); x0 <= Math.min(x, w - wide); x0++)
      for (let y0 = Math.max(0, y - tall + 1); y0 <= Math.min(y, h - tall); y0++) {
        const all = block(w, y0 * w + x0, (y0 + tall - 1) * w + x0 + wide - 1)
        if (all.every(c => c === cell || !taken.has(c))) out.push(all)
      }
  }
  return out
}

/** Every way to cut the grid into one rectangle for each pot, up to two, as the number of the pot on each cell. */
export function split(w: number, h: number, pots: readonly Pot[], patience = PATIENCE): Answer {
  const all = w * h,
    grid = new Int16Array(all).fill(-1),
    shapes = pots.flatMap((_, pot) => rectsOf(w, h, pots, pot).map(cells => ({ pot, cells }))),
    /** The rectangles that reach each cell, and how many cells of each are taken. */
    over = Array.from({ length: all }, (): number[] => []),
    spoiled = new Int32Array(shapes.length),
    placed = pots.map(() => false),
    found: number[][] = []
  let steps = 0,
    gave = false
  shapes.forEach(({ cells }, s) => cells.forEach(c => over[c].push(s)))
  const fits = (s: number) => !spoiled[s] && !placed[shapes[s].pot]
  function go() {
    if (++steps > patience) gave = true
    if (gave) return
    // The bare cell that fewest rectangles can still take is the quickest to be wrong about.
    let bare = -1,
      ways: number[] = []
    for (let c = 0; c < all && ways.length !== 1; c++) {
      if (grid[c] >= 0) continue
      const mine = over[c].filter(fits)
      if (!mine.length) return
      if (bare < 0 || mine.length < ways.length) {
        bare = c
        ways = mine
      }
    }
    if (bare < 0) {
      found.push([...grid])
      return
    }
    for (const s of ways) {
      const { pot, cells } = shapes[s]
      placed[pot] = true
      for (const c of cells) {
        grid[c] = pot
        for (const o of over[c]) spoiled[o]++
      }
      go()
      for (const c of cells) {
        grid[c] = -1
        for (const o of over[c]) spoiled[o]--
      }
      placed[pot] = false
      if (found.length > 1 || gave) return
    }
  }
  go()
  return { found, sure: !gave, steps }
}
