/**
 * Makes a wall of pairs that can be solved in one way only, ready to be put into a destination's file.
 *
 *     npm run pairs -- 10 7 7        ten cells across, seven up, seven pairs
 *     npm run pairs -- 10 7 7 5 60   the same from another number, looking for 60 seconds for the best one
 */
import { fileURLToPath } from 'node:url'
import { beside, solve, type Ends } from '../src/core/puzzles/paths.ts'

export interface Made {
  solution: string[]
  stones: string[]
  /** How good it is: bends and stones that are far apart count for it, short paths and very long ones against it. */
  score: number
}

/** Numbers that look random and are the same again from the same start. */
function dice(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (n + 0x6d2b79f5) >>> 0
    let t = Math.imul(n ^ (n >>> 15), 1 | n)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fills the grid with short paths that never touch themselves, then joins them end to end until there are as many as were asked for. */
function draw(next: number[][], pairs: number, any: () => number) {
  const owner = Array<number>(next.length).fill(-1),
    order = next.map((_, n) => [any(), n]).sort((a, b) => a[0] - b[0])
  let paths: number[][] = []
  for (const [, start] of order) {
    if (owner[start] >= 0) continue
    const id = paths.length,
      path = [start],
      most = 3 + Math.floor(any() * 7)
    owner[start] = id
    while (path.length < most) {
      const head = path.at(-1)!,
        ways = next[head].filter(n => owner[n] < 0 && next[n].every(m => owner[m] !== id || m === head))
      if (!ways.length) break
      const n = ways[Math.floor(any() * ways.length)]
      owner[n] = id
      path.push(n)
    }
    paths.push(path)
  }
  /** Whether the end of one meets the start of the other, and they touch nowhere else. */
  const joins = (a: number[], b: number[]) => {
    const there = new Set(b)
    return a.every((c, i) => next[c].every(n => !there.has(n) || (i === a.length - 1 && n === b[0])))
  }
  while (paths.length > pairs) {
    let best: { i: number; j: number; path: number[]; cost: number } | undefined
    paths.forEach((p, i) =>
      paths.forEach((q, j) => {
        if (i === j) return
        for (const a of [p, p.toReversed()])
          for (const b of [q, q.toReversed()]) {
            if (!next[a.at(-1)!].includes(b[0]) || !joins(a, b)) continue
            // Short ones first, so that none is left a stub.
            const cost = a.length + b.length + any() * 4
            if (!best || cost < best.cost) best = { i, j, path: [...a, ...b], cost }
          }
      }),
    )
    if (!best) return null
    const { i, j, path } = best
    paths = [...paths.filter((_, n) => n !== i && n !== j), path]
  }
  return paths.length === pairs && paths.every(p => p.length > 2) ? paths : null
}
function rate(w: number, paths: number[][]) {
  let score = 0
  for (const p of paths) {
    const [a, b] = [p[0], p.at(-1)!]
    for (let i = 1; i < p.length - 1; i++) if (p[i] - p[i - 1] !== p[i + 1] - p[i]) score++
    score += (Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w))) / 2
    if (p.length < 6) score -= 3
  }
  return score - 1.5 * Math.max(0, Math.max(...paths.map(p => p.length)) - 16)
}
/** The first wall that has one solution, or the best one found within so many seconds. Null when there was none. */
export function makePairs(w: number, h: number, pairs: number, seed = 1, seconds = 0, tries = 400_000): Made | null {
  const next = beside(w, h),
    any = dice(seed),
    until = performance.now() + seconds * 1000
  let best: Made | null = null
  for (let i = 0; i < tries; i++) {
    if (seconds ? performance.now() > until : best) break
    const paths = draw(next, pairs, any)
    if (!paths) continue
    const ends = paths.map(p => [p[0], p.at(-1)!] as Ends)
    if (ends.some(([a, b]) => next[a].includes(b))) continue
    const score = rate(w, paths)
    if (best && score <= best.score) continue
    const { found, sure } = solve(w, h, ends, 60_000)
    if (!sure || found.length !== 1) continue
    const letters = paths.map((_, n) => String.fromCharCode(97 + n)),
      solution = Array<string>(w * h).fill('.'),
      stones = [...solution]
    paths.forEach((p, k) => p.forEach(n => (solution[n] = letters[k])))
    ends.forEach((e, k) => e.forEach(n => (stones[n] = letters[k])))
    const rows = (all: string[]) => Array.from({ length: h }, (_, y) => all.slice(y * w, y * w + w).join(''))
    best = { solution: rows(solution), stones: rows(stones), score }
  }
  return best
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [w = 8, h = 6, pairs = 5, seed = 1, seconds = 10] = process.argv.slice(2).map(Number)
  if (
    ![w, h, pairs, seed, seconds].every(Number.isFinite) ||
    w < 3 ||
    h < 3 ||
    w > 16 ||
    h > 12 ||
    pairs < 2 ||
    pairs > 12
  ) {
    console.error(
      'Cells across (3 to 16) and up (3 to 12), pairs (2 to 12), then a number to start from and seconds to look for',
    )
    process.exit(1)
  }
  const made = makePairs(w, h, pairs, seed, seconds, Infinity)
  if (!made) {
    console.error('None found. Try another number to start from, more seconds, or more pairs')
    process.exit(1)
  }
  const lines = (name: string, rows: string[]) => `  "${name}": [\n${rows.map(r => `    "${r}"`).join(',\n')}\n  ]`
  console.log(`${lines('solution', made.solution)},\n${lines('stones', made.stones)}`)
}
