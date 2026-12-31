import { Vector3 } from 'three'
import type { Machine } from '../../core/vehicle.ts'
import type { Pad } from '../../ui/pads.ts'
import type { Game } from '../game.ts'
import { key, mouse, type Needs as ButtonNeeds } from './buttons.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'driver' | 'sim'>> & ButtonNeeds

const _up = new Vector3()
/** Hints that the stick and the buttons around the thumb already answer. */
const COVERED = new Set([
  ...['Mouse', 'Hold click or Space', 'Let go', 'Click', 'Shift', 'Tab', 'Arrows', 'Space', 'Hold Space', 'Tap Space'],
  ...['W A S D', 'A D', 'W S', 'W', 'A', 'S', 'D', 'Q E', 'E Q', 'A Space', 'D Space'],
])
const codeOf = (k: string) =>
  /^[A-Z]$/.test(k) ? `Key${k}` : /^\d$/.test(k) ? `Digit${k}` : ({ Enter: 'Enter', Esc: 'Escape' } as const)[k]

/** Whether it stands on its wheels, more or less, and so needs no turning over. */
function upright(g: Needs, m: Machine | null) {
  const q = m?.seat && g.sim.build.worldPose(m.seat.links[0]).quat
  return !q || _up.set(0, 1, 0).applyQuaternion(q).y > 0.6
}
/** A hint as a button, unless something else already does it. */
export function chip(g: Needs, k: string, t: string): Pad[] {
  if (!k || (k === 'W' && t.startsWith('Walk'))) return [{ id: `say${t}`, kind: 'note', text: t }]
  if (k === 'B') return [] // it has a button of its own
  if (COVERED.has(k) || (k === 'Esc' && g.sim.match?.phase === 'play') || /↑/.test(k)) return []
  // Until it is down there is nothing else to do in the seat.
  if (k === 'G' && g.driver.machine && !g.sim.garage.visit(g.driver.machine))
    return [{ ...key(g, 'KeyG', t), kind: 'chip', on: true }]
  if (k === 'J') return [{ ...key(g, 'KeyJ', 'Flight keys'), kind: 'chip' }]
  if (k === 'R' && upright(g, g.driver.machine)) return []
  if (/^\d$/.test(k) && g.driver.machine) return [] // see boosters
  if (k === 'Right click' && (g.sim.battle || g.sim.match?.phase === 'play')) return []
  if (k === 'Right click') return [{ ...mouse(g, 2, t), kind: 'chip' }]
  if (k === 'Hold F') return [{ ...key(g, 'KeyF', `Hold: ${t[0].toLowerCase()}${t.slice(1)}`), kind: 'chip', on: true }]
  const code = codeOf(k)
  if (!code) return [{ id: `say${t}`, kind: 'note', text: t }]
  return [{ ...key(g, code, t), kind: 'chip' }]
}
