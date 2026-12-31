// The few sums that everything about the gait is made of.

export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v)),
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  /** From 0 at `a` to 1 at `b`, gently at both ends. */
  ease = (a: number, b: number, v: number) => {
    const t = clamp((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
  },
  /** Up from `a` to a peak at `b` and down again to `c`. */
  bump = (a: number, b: number, c: number, v: number) => ease(a, b, v) * (1 - ease(b, c, v)),
  /** The share of the way that something with this rate covers in a moment. */
  near = (rate: number, dt: number) => 1 - Math.exp(-rate * dt),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** A way over the ground, turned to the left by an angle. */
export function turned(x: number, z: number, yaw: number): [number, number] {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return [c * x + s * z, c * z - s * x]
}
