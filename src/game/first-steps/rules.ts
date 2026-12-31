import type { Island } from '../../core/island.ts'
import { VEHICLES } from '../../core/starter.ts'
import type { Line, Words } from '../../ui/steps.ts'
import { DOWN, DRIVE, DROP, GAS, OUT, PILOT, UP } from '../names.ts'

/** The rules of the box of first steps: who sees it, what counts as done, and what it says. Nothing here knows of the page or the game. */

/** Which of the two they sit in: what is driven, or what is flown. */
export type Kind = 'car' | 'plane'
/** Each is true from the first moment that it was. */
const CHECKS = ['dropped', 'seated', 'driven', 'aloft', 'flown', 'left'] as const
export type Check = (typeof CHECKS)[number]
export type Checks = ReadonlySet<Check>

type Place = Pick<Island, 'id' | 'vehicles' | 'match' | 'battle' | 'football' | 'engineering'>
/** Whether a car and a flyer wait there for whoever comes to build as they please. Every island names two, and a game has no use for them. */
export const offers = (i: Place) => !i.match && !i.battle && !i.football && !i.engineering

/** What is kept of somebody who has begun: the island they are on and what they have done there. On another one all is still on its jack. */
export const written = (island: string, done: Checks) => [island, ...done].join(' ')
function begun(text: string, island: string) {
  const [at, ...done] = text.split(' ')
  return new Set(at === island ? CHECKS.filter(c => done.includes(c)) : [])
}
/**
 * What somebody who arrives has done already, if they are to see the box. `seen` is that they never will: they have built before, which
 * `fresh` tells and takes long to, so it is asked last. Null is only that it is not for this place.
 */
export function welcome(who: {
  island: Place
  visiting: boolean
  /** They finished it, or did not want it. */
  over: boolean
  halfway: string
  fresh: () => boolean
}): Set<Check> | 'seen' | null {
  if (who.visiting || who.over || !offers(who.island)) return null
  if (who.halfway) return begun(who.halfway, who.island.id)
  return who.fresh() ? new Set() : 'seen'
}

/** What the game says of them and of what they sit in. */
export interface Now {
  /** One of the two has come off its jack. */
  dropped: boolean
  /** What they sit in, if it is one of the two. */
  kind: Kind | null
  jacked: boolean
  /** Whether its engine is at work. */
  pulling: boolean
  /** Meters a second along the ground. */
  speed: number
  /** Hanging from its lift, and meters above what is below. */
  aloft: boolean
  height: number
}
/** Meters a second that are no rolling back or drifting, and meters up that are no hop. */
const MOVES = 2,
  FLIES = 3,
  HIGH = 2.5
/** Whether they have got to where they were going to, and only have to get out. */
const went = (done: Checks) => done.has('driven') || done.has('flown')
/** What is done now that was not before. */
export function achieved(done: Checks, now: Now): Check[] {
  const { kind, jacked } = now,
    up = kind === 'plane' && !jacked && now.aloft && now.height > HIGH,
    is: Record<Check, boolean> = {
      dropped: now.dropped,
      seated: !!kind,
      driven: kind === 'car' && !jacked && now.pulling && now.speed > MOVES,
      aloft: up,
      flown: up && now.speed > FLIES,
      // In the air as well, or the box might never go.
      left: !kind && went(done),
    }
  return CHECKS.filter(c => is[c] && !done.has(c))
}
export const finished = (done: Checks) => done.has('dropped') && done.has('seated') && went(done) && done.has('left')

/** What the words depend on beside what is done. */
export interface Telling {
  vehicles: Island['vehicles']
  touch: boolean
  kind: Kind | null
  jacked: boolean
  /** What they would get into, on foot. */
  near: Kind
  /** The channel that lifts what they fly, or have flown. */
  lift: number
}
const key = (key: string) => ({ key }),
  drop = DROP[0].toLowerCase() + DROP.slice(1)
/** The lines of the box, each with whether it is done. The first that is not is the one they are at. */
export function lines(done: Checks, t: Telling): Line[] {
  const { touch, jacked } = t,
    over = finished(done),
    kind = !over ? t.kind : done.has('flown') ? 'plane' : 'car',
    either = `${VEHICLES[t.vehicles.car].plain} or ${VEHICLES[t.vehicles.flyer].plain}`,
    seated: Words = touch ? ['Tap ', key(DROP)] : ['Press ', key('G'), ` to ${drop}`],
    // Somebody who has let one down may sit in the other, which goes nowhere yet.
    stuck = !!kind && jacked && done.has('dropped') && !went(done),
    rows: [boolean, Words][] = [
      [
        done.has('dropped'),
        kind && jacked
          ? seated
          : touch
            ? [`Walk up to the ${either} and tap `, key(DROP)]
            : [`Walk up to the ${either} and press `, key('F'), ` to ${drop}`],
      ],
      [
        done.has('seated'),
        touch
          ? ['Tap ', key((kind ?? t.near) === 'plane' ? PILOT : DRIVE), ' to get in']
          : ['Press ', key('F'), ' to get in'],
      ],
    ]
  if (!kind) rows.push([went(done), ['Then drive or fly']])
  else if (kind === 'car')
    rows.push(
      [
        done.has('driven'),
        stuck ? seated : touch ? ['Hold ', key(GAS), ' and steer with the arrows'] : [key('W A S D'), ' to drive'],
      ],
      [done.has('left'), touch ? ['Tap ', key(OUT)] : ['Press ', key('F'), ' to get out']],
    )
  else
    rows.push(
      [
        done.has('aloft'),
        stuck ? seated : touch ? ['Tap ', key(UP), ' to take off'] : ['Press ', key(String(t.lift)), ' to take off'],
      ],
      [done.has('flown'), touch ? ['Push the stick to fly'] : [key('W A S D'), ' to fly']],
      [
        done.has('left'),
        touch
          ? ['Tap ', key(DOWN), ' to land, then tap ', key(OUT)]
          : ['Press ', key(String(t.lift)), ' to land, then ', key('F'), ' to get out'],
      ],
    )
  const at = rows.findIndex(([is]) => !is)
  return rows.map(([is, says], i) => ({ says, look: is ? 'done' : i === at ? 'now' : 'later' }))
}
