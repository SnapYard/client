import { PLATE, STUD } from '../core/units.ts'
import type { PartDef } from '../core/catalog.ts'
import { rating } from '../core/rating.ts'

export const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const kg = (n: number) => `${n < 10 ? n.toFixed(1) : Math.round(n)} kg`
/** What a working piece does, to weigh against the mass beside it: "lifts 255 kg", "pushes 917 kg", "65 kW". */
export function work(d: PartDef) {
  const r = rating(d)
  if (!r) return []
  if (r.does === 'power') return [`${Math.round(r.amount)} kW`]
  if (r.does === 'turns') return [`${r.amount.toFixed(1)} turns per minute`]
  return [`${r.does} ${kg(r.amount)}`]
}
/** Size, what it does and weight in the words a builder would use. */
export function facts(d: PartDef) {
  const tall = d.wheel
    ? `${(d.h * PLATE).toFixed(1)} m across`
    : d.h % 3
      ? `${many(d.h, 'plate')} tall`
      : `${many(d.h / 3, 'brick')} tall`
  return [
    d.wheel ? `${(d.w * STUD).toFixed(1)} m wide` : `${d.w} × ${d.d} studs`,
    tall,
    ...(d.axle?.springs === 1 ? [d.axle.steer ? '1 wheel · Steers' : '1 wheel · Fixed'] : []),
    ...(d.axle?.springs ? [`${Math.round(d.axle.travel * 100)} cm wheel travel`] : []),
    ...work(d),
    kg(d.mass),
  ]
}
