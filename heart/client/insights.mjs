// These are observations about an actual inference. The controller has
// already chosen the route before any of this copy is used.
import { sites } from '../sim/recollection.mjs'
import { traits, feel } from '../sim/personality.mjs'
import { pct } from './mind-map.mjs'

const plans = {
  scramble: 'I’ll go straight up with the core.',
  switchback: 'Those little steps look safer.',
  clock: 'I’ll race across the planks!',
  brake: 'That blue brake looks worth a try!',
  duet: 'I’ll ask the keeper for help.',
  direct: 'I’ll fly straight across!',
  thermal: 'I’ll ride the warm air on the left.',
  duct: 'I’ll follow the gold trail.',
  vent: 'I’ll ask the keeper for a way in.',
  ascend: 'I’ll fly straight up to the socket.',
  spiral: 'I’ll follow the rings up.',
  match: 'I’ll stay by your side.',
  lead: 'I’ll run ahead to the next pad.',
}
// Personal wording depends on a real encounter. For example, knowing
// the keeper's face does not mean that friendship caused a decision.
export function insight(idea, identity) {
  const { source, path, k, goal, score } = idea
  const name = identity.name
  const home = sites[source]
  const base = identity.examples?.base
  const initial = base && feel(base, idea.mask).values[k]
  const was = base && pct(goal ? initial : 1 - initial)
  const tag = traits[k][goal]
  let line = plans[path]
  if (path === 'brake' && identity.story?.events?.includes('gearSwitch'))
    line = 'Blue stopped the gears. I’ll try that brake!'
  if (path === 'vent' && identity.story?.events?.includes('keeper'))
    line = 'My friend from the bridge! I’ll ask for help.'
  return {
    title: home ? name + ' remembers ' + home : name + ' has an idea',
    line,
    tag,
    label: tag + ' · ' + pct(score),
    reason:
      (source === 'keeper'
        ? 'I remembered asking the keeper for help. '
        : home
          ? 'I remembered your advice at ' + home + '. '
          : 'I made this choice on my own. ') +
      (was && pct(score) !== was
        ? 'My ' + tag + ' score here is ' + pct(score) + '. Before your lessons it was ' + was + '.'
        : 'I didn’t need a new lesson.'),
  }
}
export const reply = {
  bold: 'I’ll slip between the gears!',
  cautious: 'I’ll wait for a gap.',
  curious: 'I’ll take a look around!',
}
export function response(q) {
  return [
    reply,
    { bold: 'Straight up the big steps!', cautious: 'I’ll try the smaller steps.' },
    { bold: plans.clock, curious: plans.brake, friendly: plans.duet },
    { bold: plans.direct, curious: plans.thermal },
    { focused: plans.duct, friendly: plans.vent, rings: plans.spiral, rise: plans.ascend },
    { close: plans.match, independent: plans.lead },
  ][q.level][q.pick]
}
