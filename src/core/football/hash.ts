import { clamp, SIDE, type Field } from './field.ts'

/** The inbounds lines are 70 feet 9 inches in from each sideline: how far each is from the middle of the field, in yards. */
export const INBOUNDS = SIDE - 70.75 / 3
/** The nearest place on or between the inbounds lines, to the hundredth of a yard that a guest is sent. */
export const inbounds = (x: number) => {
  const most = Math.floor(INBOUNDS * 100) / 100
  return clamp(Math.round(x * 100) / 100, -most, most) + 0
}
/** How far to the side of the ball something is. */
export const beside = (s: Field, x: number) => x - s.hash

/** Everybody who starts within this many yards of the ball lines up exactly as drawn. */
const BOX = 10
/** The widest a play may be drawn, in yards from the middle of the field. */
export const EDGE = SIDE - 0.9
/** Where something drawn `x` yards to the side of the ball is on the field. Both lines and everybody near them move with the
 * ball. Farther out the room between there and the sideline is shared: splits and routes are squeezed toward the near
 * sideline and stretched toward the far one, so that what is drawn along a sideline is run along it. */
export function across(s: Field, x: number) {
  const out = Math.abs(x) - BOX
  if (out <= 0) return s.hash + x
  const side = Math.sign(x)
  return s.hash + side * (BOX + (out * (EDGE - BOX - side * s.hash)) / (EDGE - BOX))
}
