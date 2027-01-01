import { yardScenes } from '../sim/yard-lessons.mjs'
import { inspectWeights } from '../sim/lesson-trace.mjs'
import { sites } from '../sim/recollection.mjs'
import { traits } from '../sim/personality.mjs'
import { mindMap, animateChange, gain } from './mind-map.mjs'

export { traitDisplay, animateChange, yardScenes }
const traitDisplay = traits
const signed = n => (Math.abs(n) < 0.005 ? '0.00' : (n > 0 ? '+' : '') + n.toFixed(2))
export function explainMoment(who, mask, change = null) {
  const net = who.personality
  const { live, wires, focus } = inspectWeights(net, mask, change)
  const wire = wires[focus]
  const high = live.values.map((value, k) => {
    const side = Number(value > 0.5)
    const n = Math.round(100 * (side ? value : 1 - value))
    return n < 55 ? 'Even' : traits[k][side] + ' ' + n + '%'
  })
  const examples = (who.story?.lessons || []).slice().reverse()
  const history = examples.map(r => ({
    place: yardScenes[r.site]?.place || sites[r.site] || 'Practice',
    habit: traits[r.k][r.y],
    progress: r.after == null || r.before == null ? '' : r.before + '% → ' + r.after + '%',
    mask: r.mask,
  }))
  const received = change && gain(change)
  const shifted = change && wires.some(e => e.old !== e.weight)
  // This is the exact 7–6–4 network. Only fixed signal names and computed
  // numeric values enter the shared SVG. No player-provided strings.
  return {
    high,
    history,
    received,
    map: mindMap(net, mask, change)
      .replace('>Prize<', '>Object<')
      .replace('>Friend<', '>Call / pal<')
      .replace('>Gear<', '>Obstacle<'),
    detail: !change
      ? ''
      : shifted
        ? 'Strongest weight change  ' + signed(wire.old) + ' → ' + signed(wire.weight)
        : 'This lesson was already strong.',
    count: net.count,
  }
}
