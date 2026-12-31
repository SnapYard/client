/** Meters across a cell of the map of the sea. Fine enough for how loud the waves are, and made in a moment. */
const CELL = 4

/**
 * How far out to sea a place is from an island's own coast, in meters: less than nothing on land, by how far inland it is.
 * The sea is the water that reaches the edge of the map through water at least three cells wide. A pond, a moat or a stream
 * is not the sea, however near it is. `sunk` says whether the ground is under water somewhere, and `half` is half the map.
 */
export function offshoreOf(sunk: (x: number, z: number) => boolean, half: number) {
  const n = Math.ceil((2 * half) / CELL),
    at = (i: number) => -half + (i + 0.5) * CELL,
    wet = new Uint8Array(n * n),
    sea = new Uint8Array(n * n),
    wide = (i: number, j: number) => {
      for (let b = j - 1; b <= j + 1; b++)
        for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < n && b < n && !wet[b * n + a]) return false
      return true
    }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) wet[j * n + i] = sunk(at(i), at(j)) ? 1 : 0
  // From the edge inwards, through open water only.
  const open: number[] = []
  const reach = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= n || j >= n || sea[j * n + i] || !wide(i, j)) return
    sea[j * n + i] = 1
    open.push(i, j)
  }
  for (let k = 0; k < n; k++)
    for (const [i, j] of [
      [k, 0],
      [k, n - 1],
      [0, k],
      [n - 1, k],
    ])
      reach(i, j)
  for (let k = 0; k < open.length; k += 2) {
    const i = open[k],
      j = open[k + 1]
    reach(i + 1, j)
    reach(i - 1, j)
    reach(i, j + 1)
    reach(i, j - 1)
  }
  // The water right at the shore has land beside it, and is the sea all the same.
  const shore = sea.slice()
  for (let k = 0; k < open.length; k += 2)
    for (let b = open[k + 1] - 1; b <= open[k + 1] + 1; b++)
      for (let a = open[k] - 1; a <= open[k] + 1; a++)
        if (a >= 0 && b >= 0 && a < n && b < n && wet[b * n + a]) shore[b * n + a] = 1
  // How far each cell is from the nearest one of the other kind: over the map and back, a step or a diagonal at a time.
  const far = new Float32Array(n * n).fill(1e9),
    other = (k: number, a: number, b: number) => a >= 0 && b >= 0 && a < n && b < n && shore[b * n + a] !== shore[k],
    near = (k: number, a: number, b: number, step: number) => {
      if (a < 0 || b < 0 || a >= n || b >= n) return
      const d = shore[b * n + a] === shore[k] ? far[b * n + a] + step : step / 2
      if (d < far[k]) far[k] = d
    }
  const pass = (i: number, j: number, way: number) => {
    const k = j * n + i
    if (other(k, i - 1, j) || other(k, i + 1, j) || other(k, i, j - 1) || other(k, i, j + 1)) far[k] = CELL / 2
    near(k, i - way, j, CELL)
    near(k, i, j - way, CELL)
    near(k, i - way, j - way, CELL * Math.SQRT2)
    near(k, i + way, j - way, CELL * Math.SQRT2)
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pass(i, j, 1)
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) pass(i, j, -1)
  const cell = (i: number, j: number) => {
    const k = Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))
    return shore[k] ? far[k] : -far[k]
  }
  return (x: number, z: number) => {
    // Past the edge of the map there is only more sea.
    const past = Math.hypot(Math.max(0, Math.abs(x) - half), Math.max(0, Math.abs(z) - half)),
      u = (Math.min(half, Math.max(-half, x)) + half) / CELL - 0.5,
      v = (Math.min(half, Math.max(-half, z)) + half) / CELL - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      s = u - i,
      t = v - j
    return (
      past +
      (cell(i, j) * (1 - s) + cell(i + 1, j) * s) * (1 - t) +
      (cell(i, j + 1) * (1 - s) + cell(i + 1, j + 1) * s) * t
    )
  }
}

/** How much of the sea on the shore is heard so many meters out from the coast: all of it, and inland less and less for 50 meters. */
export const shoreFade = (offshore: number) => Math.min(1, Math.max(0, 1 + offshore / 50))
