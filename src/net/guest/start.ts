import { Vector3 } from 'three'
import { tooBig } from '../ceiling.ts'
import { numbers } from '../checked.ts'
import { accept } from '../football.ts'
import type { Guest } from '../guest.ts'
import { hearMatch } from '../match.ts'
import { isPatch, type Down } from '../messages.ts'

/**
 * Puts the host's world in place of whatever is here: when we come, and again after a dropped connection. What a newcomer must know is
 * sent by `src/net/host/start.ts` and taken in here. A world that we cannot read means that the two games differ: calling again would bring
 * the same one, so we say that and leave.
 */
export function begin(guest: Guest, m: Extract<Down, { k: 'start' }>) {
  const { sim, clock, moving } = guest,
    { build, engineering } = sim
  if (tooBig(m.patch)) return guest.quit('huge') // building it would stop this page
  if (
    !isPatch(m.patch) ||
    !Number.isFinite(m.t) ||
    !numbers(m.at, 3) ||
    m.at.slice(0, 3).some(v => Math.abs(v) > 1e4)
  ) {
    console.warn('Their world could not be read')
    return guest.quit('versions')
  }
  // Nothing that was on its way to the old world may reach the new one.
  sim.emotes.playing.clear()
  guest.changes.clear()
  moving.clear()
  const here = new Set(m.patch.parts.map(p => p.id))
  m.patch.gone = [...build.parts.keys()].filter(id => !here.has(id))
  clock.hear(m.t)
  build.rules.clips = !!m.clips
  build.copied = false // the whole world again, with its doors as they stand now
  build.patch(m.patch)
  moving.start(m.t, m.patch.groups)
  if (Array.isArray(m.worms))
    sim.worms.list.forEach((w, i) => {
      if (numbers(m.worms[i], 7)) w.lay(m.worms[i])
    })
  if (m.fight) guest.battle?.start(m.fight, m.place)
  if (engineering && (!m.engineering || !engineering.receive(m.engineering, true, m.carried)))
    return guest.quit('versions')
  engineering?.freight.receive(m.freight)
  if (m.match && sim.match) hearMatch(sim, m.match, guest.entering)
  if (sim.football && (!m.football || !accept(sim.football, guest.id, m.football))) return guest.quit('versions')
  guest.entered(new Vector3().fromArray(m.at))
  guest.side.temple?.follow(m.turn, true)
}
