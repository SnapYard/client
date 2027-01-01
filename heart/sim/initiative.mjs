// Decide whether to ask before a first attempt. The only evidence used
// here is the network response to the current sights. No gate flags,
// player history or predetermined solution participates in the decision.
import { plan, crossing, readChoice } from './paths.mjs'
import { demonstrate, lessonAt } from './examples.mjs'

const sites = [null, 'stairs', 'drive', 'sky', 'passage', 'pair']
// Some routes can come from different habits. E.g. the lift in the gorge
// appeals both to cautious flyers and to curious explorers.
const evidence = {
  scramble: [[0, 1]],
  switchback: [
    [0, 0],
    [1, 1],
  ],
  clock: [[0, 1]],
  brake: [[1, 1]],
  duet: [[3, 1]],
  direct: [[0, 1]],
  thermal: [
    [1, 1],
    [0, 0],
  ],
  vent: [
    [3, 1],
    [1, 1],
  ],
  duct: [[1, 0]],
  ascend: [[0, 1]],
  spiral: [
    [1, 1],
    [0, 0],
  ],
  lead: [[2, 0]],
  match: [[2, 1]],
}
const softened = (net, site, cue) => {
  const { mask, values } = plan(net, site, cue)
  return readChoice(
    site,
    mask,
    values.map(v => 0.5 + (v - 0.5) * 0.94),
  )
}
export function initiative(net, level, socket = false, cue) {
  const place = socket ? 'socket' : sites[level]
  if (!place) return null // The first encounter at the drain introduces giving advice.
  const bridge = place === 'drive'
  const choose = read => (bridge ? crossing(net, read).route : read(net, place, cue).path)
  const path = choose(plan)
  // A borderline decision, or a choice that would flip after a small
  // reduction in evidence, merits a check-in. The vault has a real tie.
  if (!evidence[path] || path !== choose(softened)) return null
  const site = path === 'duet' ? 'keeper' : path === 'clock' ? 'signal' : place
  const { mask, values } = plan(net, site, cue)
  let best = null
  for (const [k, goal] of evidence[path]) {
    const score = goal ? values[k] : 1 - values[k]
    if (score < 0.64 || (best && best.score >= score)) continue
    best = { path, site, mask, k, goal, score }
  }
  return best
}

// Explain an existing decision after it has been made. Find the start
// of the current unbroken run of this inference by replaying the actual
// saved examples. A decision learned before the ledger has no named source.
export function learnedAt(profile, level, socket, decision) {
  const { examples, who } = profile
  if (!examples?.base || !examples.rows.length) return null
  let source = null,
    net = examples.base
  const matches = x => x?.path === decision.path && x.k === decision.k && x.goal === decision.goal
  const prior = () => matches(initiative(net, level, socket, level === 5 ? decision.mask : undefined))
  let held = prior()
  for (const row of examples.rows) {
    const ex = lessonAt(row.level, row.pick)
    net = demonstrate(net, ex, who.seed)
    const now = prior()
    if (now && !held) source = ex.site
    held = now
  }
  return held ? source : null
}

export const thinkingTime = 2.9
export const learningTime = 2.65
