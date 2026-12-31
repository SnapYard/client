import { type Seat, seat } from '../seats.ts'

/** A world as the relay knows it: who is in it, and nothing of what they do there. */
export interface World {
  code: string
  /** What the log calls it. Its code would let people in. */
  number: number
  address: string
  host: Seat
  guests: Map<number, Seat>
  next: number
  /** What its host says about it, while it is on the list. */
  text: string
  group: string
  /** Browsers that were sent away, and the addresses of all who were: see `keptOut`. */
  barred: Set<string>
  /** When somebody from each address took a place here and never arrived. */
  late: Map<string, number[]>
  /** And when somebody from each address took a new place here at all. */
  came: Map<string, number[]>
}
export const world = (code: string, number: number, address: string, group: string, now: number): World => ({
  code,
  number,
  address,
  host: seat(now, address),
  guests: new Map(),
  next: 1,
  text: '',
  group,
  barred: new Set(),
  late: new Map(),
  came: new Map(),
})
/** What the log calls the people in it. */
export const hostOf = (w: World) => `Island ${w.number}, host`
export const guestOf = (w: World, id: number) => `Island ${w.number}, guest ${id}`
