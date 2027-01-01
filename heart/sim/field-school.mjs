// A Heart arrives with these skills. A sighting records what actually
// happened on this route. It never waits for an action lesson.
import { fetchIt, dodge, wait, follow, fly } from './brain.mjs'
import { dt } from './course.mjs'

export const situation = {
  gears: { mask: 5, action: dodge },
  return: { mask: 4, action: dodge },
  prize: { mask: 1, action: fetchIt },
  pad: { mask: 64, action: wait },
  gap: { mask: 8, action: fly },
  pace: { action: follow },
  rest: { action: wait },
  wheel: { action: dodge },
}
export function encounter(m, where, site = where, mask = situation[where].mask) {
  const b = m.brain
  if (b.encounter?.site === site) return
  m.turn = (m.turn || 0) + 1
  b.encounter = { id: m.turn, where, site, mask, choice: situation[where].action, at: b.age }
}
export function showEncounter(b, pet, mind) {
  const c = b.encounter
  if (!c || b.age - c.at > 3.35) return
  const { id, where, mask, scene, attention, temperRev, choice } = c
  mind.encounter = { id, where, mask, scene, attention, temperRev, choice }
  if (b.settle) mind.settle = Math.min(1, b.settle / dwell)
}
export const dwell = 1.1
// Stay within reach with the actual payload for a continuous beat.
export function settle(b, onPad) {
  b.settle = onPad ? (b.settle || 0) + dt : 0
  return b.settle >= dwell
}
