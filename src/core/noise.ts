/** Repeatable randomness: the same place always gives the same number. */
export function hash(x: number, y: number, seed = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return (
    mix(
      mix(hash(ix, iy, seed), hash(ix + 1, iy, seed), u),
      mix(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), u),
      v,
    ) *
      2 -
    1
  )
}
export function fbm(x: number, y: number, seed: number, octaves = 4) {
  let sum = 0,
    amp = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, seed + i) * amp
    x = x * 2.03 + 17
    y = y * 2.03 - 9
    amp *= 0.5
  }
  return sum
}
