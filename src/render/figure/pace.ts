// How fast the legs go, and how far, at every speed.
import { clamp, ease, mix } from './math.ts'

/** How deep a step of a stair is, or near enough. */
const TREAD = 0.37

/** How this fast is walked: strides of both legs in a second, how much of its way a boot stays on the ground, and how far that is. */
export function pace(speed: number, robe = false) {
  const run = ease(1.7, 5.2, speed),
    // A faster run has longer leaps more than quicker steps.
    rate = mix(0.86 + 0.27 * speed, 1.25 + 0.085 * speed, run) * (robe ? 1.25 : 1),
    span = robe ? Math.min(0.17, 0.1 + 0.06 * speed) : mix(Math.min(0.57, 0.26 + 0.26 * speed), 0.58, run),
    duty = Math.min(0.58, (span * rate) / Math.max(0.1, speed))
  return { run, rate, span: Math.min(span, (duty * speed) / rate), duty }
}

/** On stairs the steps are shorter and quicker: a tread for each, as long as legs can go that fast. */
export function climb(p: ReturnType<typeof pace>, speed: number, stairs: number) {
  if (!stairs) return p
  const rate = mix(p.rate, clamp(speed / (2 * TREAD), p.rate, 2.3), stairs),
    span = mix(p.span, Math.min(p.span, 0.4), stairs),
    duty = Math.min(0.58, (span * rate) / Math.max(0.1, speed))
  return { run: p.run, rate, span: Math.min(span, (duty * speed) / rate), duty }
}

/** Backward and sideways a leg reaches less far, and the steps are shorter and quicker. */
export function sidle(p: ReturnType<typeof pace>, speed: number, way: number) {
  const aside = ease(0.97, 0.65, way)
  if (!aside) return p
  const least = mix(0.32, 0.38, ease(-0.2, -0.8, way)),
    span = mix(p.span, Math.min(p.span, least), aside),
    rate = mix(p.rate, clamp((0.53 * speed) / least, p.rate, 2.4), aside),
    duty = Math.min(0.58, (span * rate) / Math.max(0.1, speed))
  return { run: p.run, rate, span: Math.min(span, (duty * speed) / rate), duty }
}

/** In a tight bend a toe on the ground soon points aside from the hips. A boot stands there for a shorter time, and the steps are shorter. */
export function bend(p: ReturnType<typeof pace>, speed: number, turn: number) {
  const most = 0.6 / Math.max(0.1, Math.abs(turn)),
    { run, duty } = p
  if (duty / p.rate <= most) return p
  const rate = Math.min(2.4, duty / most)
  return { run, rate: Math.max(p.rate, rate), span: Math.min(p.span, (duty * speed) / rate), duty }
}
