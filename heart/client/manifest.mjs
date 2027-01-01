import { layoutError } from '../sim/parts.mjs'
import { done } from '../sim/trials.mjs'
import { cages } from '../sim/transit.mjs'
import { bool, has, int, list, may, num, record, text } from './checked.mjs'

const stage = int(0, done)
const person = has({
  id: int(0, 6),
  who: has({ seed: num(-1e12, 1e12), name: text(48) }),
  design: d => !layoutError(d),
})
const flags = ['cleared', 'charged', 'waking', 'arrival', 'walkIn']
const room = has({
  epoch: int(1, 4e11),
  revision: int(0, 1e9),
  // The one size of island that the adventure has.
  budget: n => n === 1500,
  stage,
  progress: stage,
  fork: int(0, 2),
  passage: may(n => Object.hasOwn(cages, n)),
  echoWalk: may(has({ stage })),
  garden: may(has({ stage, layout: int(0, 99), beds: list(list(num(-12, 12), 2, 2), 20) })),
  deliveredBy: may(int(0, 6)),
  study: v => v === undefined,
  ...Object.fromEntries(flags.map(f => [f, bool])),
})

/** The workbench as everybody sees it, whoever has the tools. */
export function validBench(bench, visitors) {
  return (
    record(bench) &&
    Number.isSafeInteger(bench.ticket) &&
    bool(bench.undo) &&
    (bench.editor === 0 || visitors.includes(bench.editor)) &&
    !layoutError(bench.design)
  )
}

// The owner is player zero. The three visiting builders have no separate
// Hearts. At the end, the owner's former bodies can roam as echoes 4–6.
export function validRoom(info) {
  if (!record(info) || !info.expedition || !room(info)) return false
  const { people, visitors, bench } = info
  if (!list(int(1, 3), 3)(visitors) || new Set(visitors).size !== visitors.length) return false
  if (!list(person, 4, 1)(people) || people[0].id !== 0 || people[0].echo) return false
  const deck = info.stage === done
  if (info.room !== (deck ? 'titan' : 'complex')) return false
  if (deck ? info.passage != null || info.fork : info.arrival) return false
  const echoes = people.slice(1)
  if (echoes.length && !deck) return false
  if (
    !echoes.every(p => p.echo === true && p.bot === true && p.id >= 4) ||
    new Set(echoes.map(p => p.id)).size !== echoes.length
  )
    return false
  return bench == null || validBench(bench, visitors)
}
export const validVisit = (info, id) => validRoom(info) && info.visitors.includes(id)

export function sharedVisit(description) {
  const { examples, stories, personalities, ...scene } = description
  return scene
}
