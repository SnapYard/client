/** Quarter length is a lobby setting. A zero length keeps the short, equal-drive game. */
export const lengths = [0, 180, 300] as const
export const notices = [
  '',
  'Opening kick',
  'Second quarter',
  'Two-minute warning',
  'Second half',
  'Fourth quarter',
  'Overtime',
  'Timeout',
  'Hurry up',
  'Delay of game',
] as const
export const packages = [
  'regular',
  'kickoff',
  'punt',
  'field goal',
  'point',
  'two',
  'kneel',
  'spike',
  'onside',
] as const
export type Package = (typeof packages)[number]
export type Format = (typeof lengths)[number]
export interface Clock {
  size: Format
  period: number
  time: number
  running: boolean
  breaks: [number, number]
  notice: (typeof notices)[number]
  /** Team which took the current timeout. */
  caller: number
  /** The host's own note of which sides have called one since the last down. */
  called?: [boolean, boolean]
  /** The host's own note of the time before a late delay cost ten seconds. A timeout gives it back. */
  runoff?: number
  warned: boolean
  /** Sides that have had their turn with the ball in overtime. After two, the next score wins. */
  extra: number
  /** The host's own count of overtime periods. */
  rounds?: number
  hurry: boolean
}
export const clock = (size: Format = 0): Clock => ({
  size,
  period: 0,
  time: size,
  running: false,
  breaks: [3, 3],
  notice: '',
  caller: -1,
  warned: false,
  extra: 0,
  hurry: false,
})
export const freeKick = (p: Package) => p === 'kickoff' || p === 'onside'
export const isKick = (p: Package) => p === 'field goal' || p === 'point' || freeKick(p) || p === 'punt'
export const isTry = (p: Package) => p === 'point' || p === 'two'
export const atPosts = (p: Package) => p === 'field goal' || p === 'point'
export const phases = ['power', 'accuracy', 'approach', 'air', 'return', 'down'] as const
export interface Kick {
  onside?: boolean
  stage: (typeof phases)[number]
  /** Signed distance from the timing sweet spot and launch angle. */
  power: number
  miss: number
  aim: number
  elapsed: number
  wind: number
  from: number
  /** Where across the field it is kicked from. Each screen has it from the snap. */
  side: number
  range: number
  drift: number
  hang: number
  fair: boolean
  /** Field coordinate where the ball was secured, including a fair catch. */
  caught: number
  /** Which defender attempted to block the kick, if any. */
  jump: number
  leap: number
}
export const kickState = (): Kick => ({
  stage: 'power',
  power: 0,
  miss: 0,
  aim: 0,
  elapsed: 0,
  wind: 0,
  from: 0,
  side: 0,
  range: 0,
  drift: 0,
  hang: 0,
  fair: false,
  caught: 0,
  jump: -1,
  leap: 0,
})
export function readTime(t: number) {
  const n = Math.ceil(Math.max(0, t))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
export const periodName = (c: Clock) => (c.period === 5 ? 'OT' : 'Q' + c.period)
export function shortClock(c: Clock, time = c.time) {
  return (c.period === 2 || c.period >= 4) && time <= 120
}
