import type { Island } from './spec.ts'

/** The line a road takes through its points, as `terrain/road.ts` lays it. A test compares the two. */
function bends(route: Island['road']) {
  const n = route.length
  return route.flatMap((_, i) => {
    const p = [-1, 0, 1, 2].map(o => route[(i + o + n) % n])
    return Array.from({ length: 40 }, (_, k) => {
      const t = k / 40
      return [0, 1].map(
        a =>
          0.5 *
          (2 * p[1][a] +
            (p[2][a] - p[0][a]) * t +
            (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t +
            (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t * t * t),
      )
    })
  })
}
/** How near a road comes to the middle of the map. */
export function roadGap(route: Island['road']) {
  const line = bends(route)
  return line.reduce((least, [x, z], i) => {
    const [a, b] = line[(i + 1) % line.length],
      dx = a - x,
      dz = b - z,
      k = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1)))
    return Math.min(least, Math.hypot(x + dx * k, z + dz * k))
  }, Infinity)
}
