// The way of a boot through the air, from where it left the ground to where it is to land, and over whatever is between. The stride says when
// it goes, and where to.
import { AHEAD, SOLE, type Boot, type Ground, type Hips } from './boot.ts'
import { clamp, ease, mix, near, turned, wrap } from './math.ts'

/** As far from the hips as a boot in the air gets. */
const FAR = 0.6,
  /** How fast it turns at most, in radians a second. */
  WHIRL = 24,
  /** The share of a swing in which it comes up to its full height. */
  OFF = 0.3

/** How the hips move. */
interface Moves {
  vx: number
  vz: number
  speed: number
  run: number
  steep: number
}
/** Takes a boot on to where it is after the share `u` of its swing. True if no leg is that fast, and it is late. */
export function swings(
  b: Boot,
  h: Hips,
  { vx, vz, speed, run, steep }: Moves,
  side: number,
  ground: Ground,
  dt: number,
) {
  const { u, to, from, x: x0, z: z0, yaw: yaw0 } = b,
    left = (1 - u) * b.secs,
    s = Math.max(0.01, speed)
  // From the hips, a boot goes on backward a little as it leaves the ground, and comes back a little before it lands.
  const u2 = u * u,
    u3 = u2 * u,
    go = 3 * u2 - 2 * u3,
    swung = b.full * (h.robe ? 0.12 : 1),
    off = -Math.min(mix(0.2, 0.15, run), b.secs * s * 0.3) * (u3 - 2 * u2 + u) * swung,
    back = -Math.min(mix(0.4, 0.85, run), b.secs * s * mix(0.4, 0.55, run)) * (u3 - u2) * swung,
    hx = h.x + vx * left,
    hz = h.z + vz * left,
    arc = 16 * u2 * (1 - u) * (1 - u),
    // A step comes off the ground at once, stays clear of the studs all the way, and is set down at the end.
    rise0 = Math.min(1, u / OFF),
    clear = mix(arc, rise0 * (2 - rise0) * (1 - ease(0.64, 1, u)), b.full),
    [sx, sz] = turned(h.robe ? 0 : side * arc * 0.022, 0, h.yaw)
  b.x = h.x + mix(from.x, to.x - hx, go) + (off + back) * (vx / s) + sx
  b.z = h.z + mix(from.z, to.z - hz, go) + (off + back) * (vz / s) + sz
  // Somebody who stops short does not leave a leg behind.
  const far = Math.hypot(b.x - h.x, b.z - h.z)
  if (far > FAR) {
    b.x = h.x + ((b.x - h.x) * FAR) / far
    b.z = h.z + ((b.z - h.z) * FAR) / far
  }
  // However fast the hips whirl around, a boot only gets there as fast as a leg can swing.
  const way0 = Math.hypot(b.x - x0, b.z - z0),
    quick = (4.5 + 1.1 * s) * dt,
    late = way0 > quick
  if (late) {
    b.x = x0 + ((b.x - x0) * quick) / way0
    b.z = z0 + ((b.z - z0) * quick) / way0
  }
  b.yaw = yaw0 + clamp(wrap(from.yaw + wrap(to.yaw - from.yaw) * go - yaw0), -WHIRL * dt, WHIRL * dt)
  b.slope = mix(from.slope, to.slope, go)
  // Up to a higher step early, and down to a lower one late.
  const rise = to.y - from.y,
    down = Math.max(0, -steep),
    way = rise > 0 ? ease(0, mix(0.62, 0.9, Math.max(0, steep)), u) : ease(mix(0.4, 0, down), mix(1, 0.8, down), u)
  b.y = from.y + rise * way + clear * (1 - 0.7 * down) * (b.lift + Math.abs(rise) * 0.15)
  if (u > 0.05 && u < 0.95) {
    // Only what it passes on the way to its own step is in its way, and not the step after that.
    const most = steep > 0.15 ? Math.max(to.y, from.y) + 0.05 : Math.max(to.y, from.y, h.y) + 0.35,
      over = (ahead: number) => {
        const [ax, az] = ahead ? turned(0, -ahead, b.yaw) : [0, 0],
          under = ground(b.x + ax, b.z + az, h.y)
        return under !== null && under < most ? under + 0.012 - b.y : 0
      }
    // Going up, a toe rises before it gets to the next step. Going down, a heel stays above the one that it leaves.
    let need = Math.max(0, over(0))
    // A foot coming back down at rest must withdraw past the lip before it drops.
    const settling = !b.full && Math.abs(rise) > 0.1
    if (settling) need = Math.max(need, over(AHEAD + SOLE), over(AHEAD - SOLE))
    else if (Math.abs(steep) > 0.15) need = Math.max(need, over(steep > 0 ? AHEAD + SOLE + 0.05 : AHEAD - SOLE))
    b.over += (need - b.over) * near(need > b.over ? 45 : mix(18, 60, ease(0.55, 0.85, u)), dt)
    b.y += Math.max(b.over, settling ? need : over(0))
  }
  return late
}
