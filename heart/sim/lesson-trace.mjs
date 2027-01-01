// An explanation is a read-only measurement. A previous lesson can be
// tested against new sights, but is never presented as training on them.
import { feel, traitGradient, traitLinks } from './personality.mjs'
export function inspectWeights(net, mask, lesson) {
  const live = feel(net, mask)
  const prior = lesson && lesson.expected?.rev === net.rev ? lesson : null
  const from = prior && feel(prior.net, mask)
  const trained = prior?.scene === mask
  const gradient = trained ? traitGradient(prior.net, from, prior.k, prior.goal) : null
  const wires = traitLinks(net).map(w => {
    const value = w.i === undefined ? live.h[w.j] : live.x[w.i]
    const old = prior ? prior.net.params[w.index] / 1e4 : w.weight
    return {
      ...w,
      old,
      value,
      contribution: w.weight * value,
      change: w.weight - old,
      gradient: gradient?.[w.index] ?? null,
    }
  })
  const score = w => Math.abs(prior ? w.change : w.contribution)
  const focus = wires.reduce((best, w, n) => (score(w) > score(wires[best]) ? n : best), 0)
  return {
    live,
    from,
    trained,
    prior,
    wires,
    focus,
    error: trained ? from.values[prior.k] - prior.goal : null,
  }
}
