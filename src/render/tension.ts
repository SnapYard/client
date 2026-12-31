import { smooth } from '../core/noise.ts'
import { FLIGHT, STAGGER } from '../core/rider.ts'

/** Time since each point bit. Negative while the harpoon pays out its rope. */
export function caught(since: number, side: number) {
  return since - (side < 0 ? FLIGHT : FLIGHT + STAGGER)
}

/** The winch jerks the rider's hand open, then they brace against it. */
export function tug(age: number) {
  if (age <= 0 || age > 0.36) return 0
  return (
    smooth(0, 0.055, age) * (1 - smooth(0.055, 0.16, age)) -
    0.48 * smooth(0.085, 0.19, age) * (1 - smooth(0.19, 0.36, age))
  )
}

/** The two lines take the rider's weight together. One short, smooth pull and return. */
export function brace(since: number) {
  const age = caught(since, 1)
  return age > 0 && age < 0.32 ? smooth(0, 0.082, age) * (1 - smooth(0.082, 0.32, age)) : 0
}

/** Displacement in meters. A crest runs from the hook back to the hand, never moving either end. */
export function bow(t: number, age: number, length: number, pull: number) {
  if (t <= 0 || t >= 1) return 0
  const tight = smooth(-0.055, 0.038, age),
    slack = (0.1 * Math.max(0, -pull) + 0.012) * length,
    sag = (1 - tight) * Math.min(length * 0.16, 0.46) + tight * slack
  let height = -sag
  if (age > 0 && age < 0.31) {
    const phase = age / 0.14 - (1 - t)
    if (phase > 0 && phase < 1.2) height += 0.38 * Math.sin(phase * Math.PI * 2) * (1 - phase / 1.2) ** 2
  }
  return height * Math.sin(t * Math.PI)
}
