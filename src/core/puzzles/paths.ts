/**
 * Paths on a grid of cells: two ends to each color, joined so that no cell is left over. Cells are counted along the
 * rows, from the top left. Plain arithmetic, so that a tool can use it as well as the game.
 */
export type Ends = readonly [number, number]

/** The cells beside each cell. */
export function beside(w: number, h: number) {
  return Array.from({ length: w * h }, (_, c) => {
    const x = c % w,
      out: number[] = []
    if (x > 0) out.push(c - 1)
    if (x < w - 1) out.push(c + 1)
    if (c >= w) out.push(c - w)
    if (c < w * (h - 1)) out.push(c + w)
    return out
  })
}

/** The shortest way from one cell to another over cells that `on` says yes to, or null. The same everywhere: a tie always goes the same way. */
export function wayBetween(next: readonly number[][], from: number, to: number, on: (cell: number) => boolean) {
  const came = new Map([[from, -1]]),
    queue = [from]
  for (const c of queue) {
    if (c === to) {
      const way: number[] = []
      for (let at = to; at >= 0; at = came.get(at)!) way.unshift(at)
      return way
    }
    for (const n of next[c])
      if (!came.has(n) && on(n)) {
        came.set(n, c)
        queue.push(n)
      }
  }
  return null
}

/** How many ways to go on are looked at before giving up. */
export const PATIENCE = 400_000
export interface Answer {
  /** Up to two ways to color the grid, as the number of the pair on each cell. */
  found: number[][]
  /** False when it gave up before it had looked everywhere. */
  sure: boolean
  steps: number
}
/**
 * Every way to color the grid in which each pair is joined by a path of its own and no cell is left over, up to two.
 * Paths may run along beside themselves here: a player may build one that does, so it has to be counted.
 */
export function solve(w: number, h: number, ends: readonly Ends[], patience = PATIENCE): Answer {
  const next = beside(w, h),
    all = w * h,
    grid = new Int16Array(all).fill(-1),
    head = ends.map(e => e[0]),
    done = ends.map(() => false),
    found = new Map<string, number[]>(),
    zone = new Int16Array(all),
    queue = new Int16Array(all)
  let steps = 0,
    gave = false
  ends.forEach(([a, b], k) => (grid[a] = grid[b] = k))
  const live = (c: number) => grid[c] >= 0 && !done[grid[c]] && (c === head[grid[c]] || c === ends[grid[c]][1])

  /** Whether a bare cell cannot be passed through any more, or some of them are out of reach of every pair that is left. */
  function stuck() {
    zone.fill(-1)
    let zones = 0
    for (let c = 0; c < all; c++) {
      if (grid[c] >= 0) continue
      let ways = 0
      for (const n of next[c]) if (grid[n] < 0 || live(n)) ways++
      if (ways < 2) return true
      if (zone[c] >= 0) continue
      let last = 0
      queue[last++] = c
      zone[c] = zones
      for (let i = 0; i < last; i++)
        for (const n of next[queue[i]])
          if (grid[n] < 0 && zone[n] < 0) {
            zone[n] = zones
            queue[last++] = n
          }
      zones++
    }
    const reached = new Set<number>()
    for (let k = 0; k < ends.length; k++) {
      if (done[k]) continue
      let joined = false
      for (const n of next[head[k]]) {
        if (n === ends[k][1]) joined = true
        if (zone[n] < 0) continue
        for (const m of next[ends[k][1]])
          if (zone[m] === zone[n]) {
            joined = true
            reached.add(zone[n])
          }
      }
      if (!joined) return true
    }
    return reached.size < zones
  }
  function go() {
    if (++steps > patience) gave = true
    if (gave) return
    if (done.every(Boolean)) {
      if (!grid.includes(-1)) found.set(grid.join(), [...grid])
      return
    }
    if (stuck()) return
    // The pair with the fewest ways to go on is the quickest to be wrong about.
    let pair = -1,
      ways: number[] = []
    for (let k = 0; k < ends.length; k++) {
      if (done[k]) continue
      const mine = next[head[k]].filter(n => grid[n] < 0 || n === ends[k][1])
      if (!mine.length) return
      if (pair < 0 || mine.length < ways.length) {
        pair = k
        ways = mine
      }
    }
    const from = head[pair]
    for (const n of ways) {
      if (n === ends[pair][1]) {
        done[pair] = true
        go()
        done[pair] = false
      } else {
        grid[n] = pair
        head[pair] = n
        go()
        head[pair] = from
        grid[n] = -1
      }
      if (found.size > 1 || gave) return
    }
  }
  go()
  return { found: [...found.values()], sure: !gave, steps }
}
