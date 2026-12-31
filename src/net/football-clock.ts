import type { Field } from '../core/football/field.ts'
import { overtimeLength } from '../core/football/overtime.ts'
import { lengths, notices, packages, phases, isKick } from '../core/football/match.ts'

const pack = (n: number) => Math.round(n * 100)
export function timekeeper(s: Field) {
  const c = s.clock,
    k = s.kick
  // Never around an onside kick just shy of the line up to a legal distance for guests.
  const spot = k?.onside ? (n: number) => Math.floor(n * 100) : pack
  return [
    c.size,
    c.period,
    Math.ceil(c.time * 100),
    +c.running,
    ...c.breaks,
    notices.indexOf(c.notice),
    c.caller,
    +c.warned,
    c.extra,
    +c.hurry,
    packages.indexOf(s.unit),
    s.lane,
    s.wind,
    ...(k
      ? [
          phases.indexOf(k.stage),
          pack(k.power),
          pack(k.miss),
          pack(k.aim),
          pack(k.elapsed),
          k.from,
          spot(k.range),
          pack(k.drift),
          pack(k.hang),
          +k.fair,
          spot(k.caught),
          k.jump,
          pack(k.leap),
        ]
      : []),
  ]
}
export function readClock(s: Field, v: number[]) {
  if (
    !Array.isArray(v) ||
    !(v.length === 14 || v.length === 27) ||
    !v.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 1e6)
  )
    return false
  const [size, period, time, run, a, b, n, caller, warning, series, hurry, unit, lane, wind] = v
  const format = lengths.find(x => x === size)
  if (
    format === undefined ||
    period < 0 ||
    period > 5 ||
    time < 0 ||
    time > (period === 5 ? overtimeLength({ size: format }) : size) * 100 ||
    ![run, warning, hurry].every(x => x === 0 || x === 1) ||
    a < 0 ||
    b < 0 ||
    a > 3 ||
    b > 3 ||
    notices[n] === undefined ||
    caller < -1 ||
    caller > 1 ||
    series < 0 ||
    !packages[unit] ||
    lane < -1 ||
    lane > 2 ||
    Math.abs(wind) > 15 ||
    (!size && (period || unit || run)) ||
    (s.phase === 'lobby' && period > 0) ||
    (period === 0 && size && s.phase !== 'lobby')
  )
    return false
  s.clock = {
    size: format,
    period,
    time: time / 100,
    running: !!run,
    breaks: [a, b],
    notice: notices[n],
    caller,
    warned: !!warning,
    extra: series,
    hurry: !!hurry,
  }
  s.unit = packages[unit]
  s.lane = lane
  s.wind = wind
  if (v.length === 14) return !isKick(s.unit) || (s.phase !== 'set' && s.phase !== 'live')
  const [stage, power, miss, aim, age, from, range, drift, hang, fair, caught, jump, leap] = v.slice(14)
  const state = phases[stage]
  if (
    !isKick(s.unit) ||
    !state ||
    power < 0 ||
    power > 100 ||
    Math.abs(miss) > 100 ||
    Math.abs(aim) > 100 ||
    age < -150 ||
    age > 900 ||
    from < -9 ||
    from > 98 ||
    range < 0 ||
    range > 8000 ||
    Math.abs(drift) > 4100 ||
    hang < 0 ||
    hang > 500 ||
    (fair !== 0 && fair !== 1) ||
    caught < -950 ||
    caught > 11000 ||
    jump < -1 ||
    jump >= 22 ||
    leap < 0 ||
    leap > (s.unit === 'onside' ? 312 : 250) ||
    (state !== 'power' && state !== 'accuracy' && (!hang || !range))
  )
    return false
  s.kick = {
    ...(s.unit === 'onside' ? { onside: true } : {}),
    stage: state,
    power: power / 100,
    miss: miss / 100,
    aim: aim / 100,
    elapsed: age / 100,
    wind,
    from,
    // The board says where across the field the ball is, and the kick starts there.
    side: 0,
    range: range / 100,
    drift: drift / 100,
    hang: hang / 100,
    fair: !!fair,
    caught: caught / 100,
    jump,
    leap: leap / 100,
  }
  return true
}
