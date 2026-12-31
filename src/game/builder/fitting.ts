import * as THREE from 'three'
import { def } from '../../core/catalog.ts'
import type { Builder } from '../builder.ts'
import { suggest } from './turning.ts'

const _still = new THREE.Vector3()

/** Where the held piece would go along this line of sight, or why it cannot: `Builder.snap`. */
export function fit(b: Builder, held: { id: string }, from: THREE.Vector3, dir: THREE.Vector3, reach: number) {
  const { pin } = b,
    jig = b.game.workshop?.jig,
    snapper = jig?.snapper ?? b.game.sim.snapper,
    { hoists } = b.game.sim.puzzles,
    ignore = jig ? undefined : b.ignore
  const d = def(held.id)
  if (pin?.snap && !pin.placed) b.snap = pin.snap = b.game.sim.snapper.shifted(d, pin.snap, _still, b.ignore)
  else if (d.jack && b.aim?.link && !b.aim.link.group.fixed) {
    const w = b.game.sim.build.worldPose(b.aim.link)
    b.snap = {
      pose: w,
      world: {
        pos: w.pos.clone().setY(b.game.sim.terrain.heightAt(w.pos.x, w.pos.z)),
        quat: new THREE.Quaternion(),
      },
      group: null,
      clip: null,
      valid: true,
      reason: '',
      studs: 0,
      action: 'lift',
    }
  } else {
    const meant = snapper.meant(d, from, dir, reach, b.aim, ignore, b.orientation.flat),
      aim = hoists.aim(d, meant)
    if (!jig) suggest(b, d, aim)
    const solved = snapper.solve(d, b.orientation, aim, from, dir, reach, ignore)
    if (jig) b.cell = null
    b.snap = jig ? solved : hoists.checked(d, b.onCell(d, solved))
    if (jig && b.snap?.valid) {
      const reason = jig.proposal(d.id, b.snap.world)
      if (reason) b.snap = { ...b.snap, reason, valid: false }
    }
  }
}
/** In a match, a place that is fine in itself may be against the rules. */
export function obey(b: Builder, held: { id: string }) {
  const { match } = b.game.sim
  if (!b.snap?.valid || !match) return
  const { pos: p, quat: q } = b.snap.pose,
    why = match.refuses(b.game.matching.myId, {
      do: 'place',
      def: held.id,
      color: 0,
      pos: [p.x, p.y, p.z],
      quat: [q.x, q.y, q.z, q.w],
      group: b.snap.group?.id ?? 0,
      clip: null,
    })
  if (why) b.snap = { ...b.snap, valid: false, reason: why }
}
