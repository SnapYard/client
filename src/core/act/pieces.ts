import { Quaternion, Vector3 } from 'three'
import type { Done } from '../act.ts'
import { overladen } from '../boatyard.ts'
import type { Link } from '../build.ts'
import { KEPT, NO_BUILDING } from '../build/grid.ts'
import { onPuzzle } from '../build/jacks.ts'
import { wild } from '../build/stamps.ts'
import { def, glues, isColor, PART_BY_ID, type PartDef } from '../catalog.ts'
import { bringFort } from '../kept-fort.ts'
import { flaw, isKit, Plan, tidyKit } from '../kit.ts'
import { type Asked, GONE, NO, nums, type Of, OK, unit } from './asked.ts'

// Putting pieces and builds into the world, moving them and taking them away.

/** Whether a piece can be held where no studs meet: resting on the ground, or glued to another. */
const sticks = (d: PartDef, to: Link | 'ground' | null, touching: boolean) =>
  touching && !!to && (to === 'ground' || glues(d, to.part.def))

export function place({ sim, who, build, people, link, near }: Asked, a: Of<'place'>): Done {
  if (
    !PART_BY_ID.has(a.def) ||
    (def(a.def).game && !sim.match) ||
    !isColor(a.color) ||
    !nums(a.pos, 3, 1e4) ||
    !nums(a.quat, 4, 1.01) ||
    !unit(a.quat)
  )
    return NO
  const group = a.group ? build.group(a.group) : null,
    d = def(a.def),
    pose = { pos: new Vector3(...a.pos), quat: new Quaternion(...a.quat) }
  if (a.group && !group) return GONE
  const world = build.inWorld(pose, group),
    clip = a.clip === 'ground' ? a.clip : a.clip ? link(a.clip) : null
  if (!near(world.pos)) return NO
  if (build.barred(d, pose, group)) return { why: NO_BUILDING }
  if (a.clip && !sticks(d, clip, who.here || !!build.support(d, world, group, people))) return GONE
  if (!who.here && build.overlaps(d, world, people)) return { why: 'Something is in the way' }
  const part = build.place(a.def, a.color, pose, group, clip, !d.game)
  if (part && d.game) sim.match?.moved(who.id, part)
  return part ? { why: '', parts: [part] } : GONE
}

export function remove({ build, reach }: Asked, a: Of<'remove'>): Done {
  const p = build.parts.get(a.id)
  if (!p) return GONE
  if (!reach(p.links[0])) return NO
  if (p.kept) return { why: KEPT }
  build.remove(p)
  return OK
}

export function move({ build, people, reach }: Asked, a: Of<'move'>): Done {
  const p = build.parts.get(a.id)
  if (!p) return GONE
  if (!reach(p.links[0]) || !nums(a.by, 3, 2)) return NO
  return { why: build.move(p, new Vector3(...a.by), people) }
}

export function chip({ sim, build, near }: Asked, a: Of<'chip'>): Done {
  const plan = sim.terrain.plan(a.building)
  if (!plan || !Number.isInteger(a.piece)) return NO
  const { pos, quat, pieces } = plan,
    piece = pieces[a.piece]
  if (!piece) return NO
  if (!near(piece.pos.clone().applyQuaternion(quat).add(pos))) return NO
  const parts = build.open(a.building)
  if (!parts) return GONE
  build.remove(parts[a.piece])
  return OK
}

export function raze({ sim, build, near }: Asked, a: Of<'raze'>): Done {
  const plan = sim.terrain.plan(a.building)
  if (!plan || !near(plan.pos)) return NO
  return build.raze(a.building) ? OK : GONE
}

export function stamp({ sim, who, build, near }: Asked, a: Of<'stamp'>): Done {
  if (sim.match) return nums(a.at, 3, 1e4) && near(new Vector3(...a.at)) ? bringFort(sim, who.id, a) : NO
  const kit = { parts: a.kit?.parts, edges: a.kit?.edges, id: '', name: '', at: 0 }
  if (!isKit(kit) || !nums(a.at, 3, 1e4) || !Number.isInteger(a.turns)) return NO
  // What the owner of a world built and saved goes back into it, however big.
  if (kit.parts.length > 3000 && !who.here) return { why: 'Friends can’t add a build of more than 3,000 pieces' }
  const plan = new Plan(tidyKit(kit), a.turns & 3),
    at = new Vector3(...a.at)
  if (!near(at)) return NO
  if (wild(build, plan, at)) return { why: NO_BUILDING }
  const why = flaw(plan, who.here) || (!who.here && build.blocked(plan, at) ? 'Something is in the way' : '')
  if (why) return { why }
  return { why: '', parts: build.stamp(plan, at) }
}

export function release({ sim, build, link, reach }: Asked, a: Of<'release'>): Done {
  const l = link(a.at)
  if (!l) return GONE
  if (!reach(l)) return NO
  return { why: overladen(sim, l) || (build.release(l) ? '' : GONE.why) }
}

export function unground({ build, link, reach }: Asked, a: Of<'unground'>): Done {
  const l = link(a.at)
  if (!l) return GONE
  if (!reach(l)) return NO
  return { why: onPuzzle(l) ? KEPT : build.unground(l) ? '' : 'It isn’t fixed to the ground' }
}

export function lift({ build, link, reach }: Asked, a: Of<'lift'>): Done {
  const l = link(a.at)
  if (!l) return GONE
  if (!reach(l) || !isColor(a.color)) return NO
  return { why: build.hoist(l, a.color) }
}

export function undo({ build }: Asked): Done {
  return { why: build.undo() ? '' : build.undoStack.length ? 'Something is in the way' : 'Nothing to undo' }
}

export function redo({ build }: Asked): Done {
  return { why: build.redo() ? '' : 'Nothing to redo' }
}
