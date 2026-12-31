/** A stride and its sound share a clock. One low point of the body for each boot. `advance` keeps the time of whatever is posed with
 * straight legs. On foot `follow` has the last word, and `plant` is then a boot of figure/stride.ts that comes down.
 * At a sprint the steps get longer as well as faster, even when running down a slope. */
export class Gait {
  private phase = 0
  swing = 0
  rise = 0
  plant = false
  /** When swimming, flying or riding, keep the existing movement with no footfalls. */
  advance(speed: number, dt: number, grounded: boolean, otherRate = 0) {
    const before = this.phase
    const steps = Math.min(speed, 1.38 + speed * 0.355, 4.32)
    this.phase += dt * (otherRate ? otherRate * speed : steps * Math.PI)
    this.swing = Math.sin(this.phase)
    this.rise = otherRate ? Math.abs(Math.cos(this.phase)) * 0.05 : 0.017 + 0.051 * this.swing * this.swing
    // A heel reaches the floor just before the legs pass beneath the hips.
    this.plant =
      !otherRate &&
      grounded &&
      speed > 0.48 &&
      Math.floor(this.phase / Math.PI + 0.12) !== Math.floor(before / Math.PI + 0.12)
  }
  /** Goes by the boots of somebody whose steps are worked out one by one: see figure/stride.ts. */
  follow(swing: number, plant: boolean) {
    this.swing = swing
    this.phase = Math.asin(swing)
    this.plant = plant
  }
}
