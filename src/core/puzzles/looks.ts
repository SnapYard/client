/**
 * What a hoist looks like, where its file says more than the plain game does: a style from a file of models, and where its stops, latches and
 * chains are. The style's instruments read the rig as its card does. None of it changes a rule.
 */
import { COLOR, flag, list, num, one, row, shape, text, WORD } from '../check.ts'
import { rigIn, rigKinds } from '../models.ts'
import { STUD } from '../units.ts'
import type { HoistSpec } from './hoist.ts'

/** A place by a rail, in meters: along it from its left end, up from its top, and out from its back edge toward the builder. */
export type Spot = [along: number, up: number, out: number]
/** A finger that holds something: the pin it swings on, and the way it points along the rail: 1 to the right. */
export type Finger = [...Spot, way: number]
export interface HoistLooks {
  /** Which set of models it is made with: one of the `rigs` in a file of models. */
  style: string
  /** Its lever stands by itself, and stays on the floor when the thing goes up. */
  stands?: boolean
  /** What the thing jumps against when there is too much lift. They swing out of its way when it goes up. */
  stops?: Finger[]
  /** What swings under it when it is all the way up. */
  latches?: Finger[]
  /** From its rail to what it lifts, and with it: slack until the lever is pulled. */
  chains?: [...Spot, ...Spot][]
  /** The color of the light behind the thing, which falls on the floor in front as its foot comes up. */
  light?: string
}

const m = num(-30, 30),
  way = one(['1', '-1']),
  finger = row(m, m, m, (v, at, say) => way(String(v), at, say))
export const LOOKS = shape({
  style: text(30, WORD),
  'stands?': flag,
  'stops?': list(finger, 1, 8),
  'latches?': list(finger, 1, 8),
  'chains?': list(row(m, m, m, m, m, m), 1, 6),
  'light?': text(7, COLOR),
})
/** What is wrong with the looks of a hoist that is sound otherwise. */
export function checkLooks({ looks }: HoistSpec, at: string): string[] {
  if (!looks) return []
  if (!rigIn(looks.style))
    return [`${at}.looks.style: no file of models has rigs called ${looks.style}. There is: ${rigKinds().join(', ')}`]
  return (looks.chains ?? []).flatMap((c, n) =>
    Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]) < 0.2 ? [`${at}.looks.chains[${n}] has no length`] : [],
  )
}

/**
 * Where the hand of the dial points, in degrees to the right of straight up: `enough` either side of the middle is as much lift as it
 * needs, from its weight to the most that it takes. An empty rail is `sweep` to the left. It passes the edge only as the verdict does.
 */
export function needle({ load, most }: Pick<HoistSpec, 'load' | 'most'>, lift: number, enough: number, sweep: number) {
  if (lift < load) return -sweep + ((sweep - enough) * lift) / load
  if (lift <= most) return enough * (most > load ? (2 * (lift - load)) / (most - load) - 1 : 0)
  return enough + (sweep - enough) * Math.min(1, (lift - most) / (load / 2))
}
/** Where the rider of the balance is, in meters along the rail from its left end: over the middle of the lift. Nowhere for a rail that is empty, or a hoist that does not care. */
export function riderAt({ center, rail }: Pick<HoistSpec, 'center' | 'rail'>, lift: number, off: number) {
  if (center === undefined || !lift) return null
  return Math.max(0, Math.min(rail, center - 0.5 + off)) * STUD
}
