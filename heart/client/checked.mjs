// A friend's page draws what an owner sends, and the owner may be anybody. All of it is checked here before it is used:
// the right kinds, finite numbers, and no more of anything than a room can have.
import { doors, done } from '../sim/trials.mjs'
import { cages } from '../sim/transit.mjs'
import { stations } from '../sim/pier.mjs'

export const record = v => !!v && typeof v === 'object' && !Array.isArray(v)
export const num =
  (lo = -1e9, hi = 1e9) =>
  v =>
    typeof v === 'number' && v >= lo && v <= hi
export const int = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi
export const bool = v => typeof v === 'boolean'
export const text = most => v => typeof v === 'string' && v.length <= most
/** It may also be missing. */
export const may = check => v => v == null || check(v)
const either = (a, b) => v => a(v) || b(v)
export const list =
  (check, most, least = 0) =>
  v =>
    Array.isArray(v) && v.length >= least && v.length <= most && v.every(check)
/** Each of these fields is right. */
export const has = fields => v => record(v) && Object.keys(fields).every(k => fields[k](v[k]))
/** Each of these fields is right, and there are no others. */
const only = fields => {
  const right = has(fields)
  return v => right(v) && Object.keys(v).every(k => Object.hasOwn(fields, k))
}

const any = num(),
  place = num(-5000, 5000),
  word = text(200),
  who = int(0, 6),
  spot = only({ x: place, y: place, z: place })
const foot = only({ x: place, y: place, z: place, yaw: any, pitch: any, lift: any })
const turned = only({ x: any, y: any, z: any, w: any })
const rotation = q => turned(q) && Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) < 0.05
const all = (names, check) => Object.fromEntries(names.map(n => [n, check]))

const walker = only({
  p: spot,
  feet: list(may(foot), 2, 2),
  staircase: may(bool),
  ride: may(spot),
  ...all(['yaw', 'travel', 'speed', 'gait', 'run', 'effort', 'turn', 'focus', 'bank', 'absorb', 'ascent'], any),
  ...all(['lean', 'jump', 'impact', 'balanceX', 'balanceZ'], any),
  ...all(['signal', 'seatYaw'], may(any)),
})
const pet = only({
  p: spot,
  q: rotation,
  feet: list(may(foot), 128),
  sleep: bool,
  onFloor: bool,
  ...all(['turn', 'lean', 'air', 'gait', 'flap', 'wingPower', 'fold', 'jaw', 'look', 'speed', 'effort'], any),
  ...all(['flare', 'alert', 'paddling', 'praise'], may(any)),
})
const lane = only({
  lit: int(0, stations.length),
  auto: bool,
  open: list(num(0, 1), stations.length, stations.length),
  launched: may(bool),
  charge: any,
  pace: may(any),
  owner: bool,
  pet: bool,
  age: any,
})
const mind = only({
  mode: word,
  age: any,
  reason: may(word),
  offer: may(word),
  path: may(word),
  waiting: may(either(bool, word)),
  watching: may(word),
  watchingFor: may(any),
  point: may(spot),
  settle: may(any),
  ...all(['prompt', 'consider', 'received'], may(bool)),
  yard: may(only({ path: may(word) })),
  cross: may(only({ id: may(any), phase: word, path: may(word), since: any })),
})
const player = only({ id: who, pet, walker, mind, lane: may(lane), mounted: may(who) })
const echo = only({ id: int(4, 6), echo: v => v === true, pet })
const cargo = only({ p: spot, holder: may(who), delivered: bool })
const unlike = l => new Set(l.map(v => v.id)).size === l.length

/** A whole moment of the scene, as `shown` in stream.mjs makes it. */
const moment = only({
  t: num(0),
  epoch: int(1, 4e11),
  revision: int(0, 1e9),
  age: num(0),
  stage: int(0, done),
  waking: num(0),
  answer: num(0),
  charged: bool,
  cleared: bool,
  echoWalk: bool,
  key: may(cargo),
  ball: may(cargo),
  opened: list(num(0, 1), doors.length + 6, doors.length + 6),
  brake: may(any),
  friendAsked: may(any),
  passage: may(v => Object.hasOwn(cages, v)),
  garden: may(only({ hello: may(any), won: may(any) })),
  locks: may(
    only({
      id: who,
      index: int(0, 1),
      phase: word,
      side: int(0, 2),
      miss: int(0, 2),
      ...all(['at', 'turn', 'since'], any),
      step: may(any),
      calls: may(bool),
    }),
  ),
  span: may(
    only({
      id: who,
      path: may(word),
      begin: may(any),
      lock: may(bool),
      latched: may(bool),
      helper: may(who),
      splash: may(only({ at: any, x: place, z: place, unit: num(0, 1) })),
      ...all(['call', 'invited', 'stoppedAt', 'finished'], may(any)),
    }),
  ),
  players: list(either(player, echo), 4, 1),
  visitors: list(only({ id: int(1, 3), walker, marker: may(only({ x: place, y: place, z: place, at: any })) }), 3),
})
export const validMoment = s => moment(s) && s.players[0].id === 0 && unlike(s.players) && unlike(s.visitors)

/** Something that happens once, to be heard. */
export const validEvent = has({
  type: text(20),
  id: may(who),
  detail: may(either(any, word)),
  epoch: Number.isSafeInteger,
})
