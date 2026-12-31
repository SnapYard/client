import type { Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { def } from '../catalog.ts'
import { strew } from './breaking.ts'
import { barred, indexLink, unindexLink, connections, groundStuds, KEPT, NO_BUILDING, support } from './grid.ts'
import { recompute } from './groups.ts'
import { raise, raze } from './opening.ts'
import { make, connect, disconnect, destroy } from './parts.ts'
import { recordOf, q4 } from './records.ts'
import { fallen, heldBy, rejoin, revive } from './restore.ts'
import { overlaps, addColliders, dropColliders } from './shapes.ts'
import { blocked, put } from './stamps.ts'
import type { Collider, Link, Part, FlyKey, Group, Held, Pose, Connection, Step, Op } from './types.ts'

/**
 * Places a part. `group` null means the shared world grid; otherwise the pose is in that group's frame.
 * `clip` is the surface to hold on to when no studs line up.
 */
export function place(
  build: BuildWorld,
  id: string,
  color: number,
  pose: Pose,
  group: Group | null,
  clip: Link | 'ground' | null = null,
  record = true,
  reuse?: number,
): Part | null {
  const d = def(id)
  if (barred(build, d, pose, group)) return null
  const studs = group && !build.onGrid(group) ? 0 : groundStuds(build, d, pose, 'open')
  const list = connections(d, pose, group ? group.index : build.worldIndex)
  if (!list.length && !studs && !clip) return null
  const part = make(
    build,
    { id: reuse ?? build.nextId, def: id, color, pos: pose.pos, quat: pose.quat },
    group && !build.onGrid(group) ? group : null,
  )
  connect(part, list)
  part.ground = studs
  if (!studs && !list.length) {
    if (clip === 'ground') part.ground = 1
    else if (clip) connect(part, [{ own: 0, link: clip, studs: 1, kind: 'clip' }])
  }
  const bp =
    list.find(c => c.link?.part.blueprint)?.link?.part.blueprint ??
    (clip && clip !== 'ground' ? clip.part.blueprint : null)
  if (bp) {
    part.blueprint = bp
    bp.parts.set(part.id, recordOf(part))
  }
  recompute(build, part.links)
  if (record) {
    build.did({ kind: 'place', grid: build.onGrid(part.links[0].group), ...heldBy(part) })
  }
  build.emit({ type: 'place', part, pos: build.worldPose(part.links[0]).pos })
  return part
}

export function remove(build: BuildWorld, part: Part, record = true) {
  if (part.kept || !build.parts.has(part.id)) return
  const { group } = part.links[0],
    op: Op = { kind: 'remove', grid: build.onGrid(group), ...heldBy(part) },
    wasFixed = group.fixed
  const pos = build.worldPose(part.links[0]).pos
  part.blueprint?.parts.delete(part.id)
  build.emit({ type: 'remove', part, pos })
  const touched = destroy(build, part)
  recompute(build, touched)
  if (record) {
    op.fell = fallen(touched, wasFixed)
    build.did(op)
  }
  strew(build, [...touched], 0, true)
}

/**
 * Slides a placed part, given an offset in its build's frame. Wheels travel with their axle.
 * Returns why it cannot move, or an empty string once it has. Nothing changes unless the move works.
 */
export function move(
  build: BuildWorld,
  part: Part,
  by: Vector3,
  skip?: (c: Collider) => boolean,
  record = true,
): string {
  const pinned = (p: Part) => p.edges.filter(e => e.kind === 'pin').map(e => (e.a.part === p ? e.b.part : e.a.part))
  if (part.kept) return KEPT
  if (part.def.wheel) part = pinned(part)[0] ?? part
  const moving = new Set([part, ...(part.def.axle ? pinned(part) : [])])
  const group = part.links[0].group,
    index = group.index
  if ([...moving].some(p => p.links.some(l => l.group.index !== index))) return 'Put it on a jack to move this piece'
  const still = (l: Link) => !moving.has(l.part)
  const own = (c: Collider) => {
    const l = build.byCollider.get(c.handle)
    return (!!l && !still(l)) || !!skip?.(c)
  }
  const plan: { p: Part; pose: Pose; list: Connection[]; ground: number; studs: number }[] = []
  for (const p of moving) {
    const world = build.worldPose(p.links[0]),
      r = q4(group.body.rotation())
    world.pos.add(by.clone().applyQuaternion(r))
    if (overlaps(build, p.def, world, own)) return 'Something is in the way'
    const pose = { pos: p.links[0].pos.clone().add(by), quat: p.links[0].quat }
    if (barred(build, p.def, pose, group)) return NO_BUILDING
    const studs = build.onGrid(group) ? groundStuds(build, p.def, pose, 'preview') : 0
    let ground = studs
    const list = connections(p.def, pose, index, still)
    if (p === part && !list.length && !ground && (build.rules.clips || p.def.jack)) {
      const s = support(build, p.def, world, group, own)
      if (s === 'ground') ground = 1
      else if (s) list.push({ own: 0, link: s, studs: 1, kind: 'clip' })
    }
    plan.push({ p, pose, list, ground, studs })
  }
  if (!plan.some(x => x.list.length || x.ground)) return 'Nothing to hold on to there'

  // Whatever was attached must still be held up afterwards, by this part or by something else.
  const reach = (from: Link) => {
    const seen = new Set([from]),
      queue = [from]
    for (let l = queue.pop(); l; l = queue.pop())
      for (const n of [...l.part.links, ...l.part.edges.flatMap(e => [e.a, e.b])])
        if (still(n) && !seen.has(n)) {
          seen.add(n)
          queue.push(n)
        }
    return seen
  }
  const anchored = (links: Set<Link>) => [...links].some(l => l.part.ground > 0 || l.part.def.jack)
  const joined = new Set<Link>()
  for (const x of plan)
    for (const c of x.list) if (c.link && !joined.has(c.link)) for (const l of reach(c.link)) joined.add(l)
  const wasFixed = group.fixed
  if (wasFixed && !anchored(joined) && !plan.some(x => x.ground || x.p.def.jack)) return 'Nothing to hold on to there'
  for (const p of moving)
    for (const e of p.edges)
      for (const l of [e.a, e.b]) {
        if (still(l) && !joined.has(l) && !(wasFixed && anchored(reach(l))))
          return 'Something attached to it would fall off'
      }

  const held = () =>
    [...moving].map(p => {
      const h = heldBy(p)
      return { ...h, neighbors: h.neighbors.filter(n => ![...moving].some(m => m.id === n.id)) }
    })
  // Nothing can refuse it now, so a bush it lands on may turn into pieces.
  for (const x of plan)
    if (x.studs) {
      x.ground = groundStuds(build, x.p.def, x.pose, 'open')
      x.list = connections(x.p.def, x.pose, index, still)
    }
  const was = held()
  slide(build, moving, by, p => {
    const { list, ground } = plan.find(x => x.p === p)!
    connect(p, list)
    p.ground = ground
  })
  if (record) {
    build.did({ kind: 'move', id: part.id, by: by.clone(), was, now: held() })
  }
  return ''
}
/** Moves parts within their build. Joints among them last; `hold` makes the ones to everything else. */
function slide(build: BuildWorld, moving: Set<Part>, by: Vector3, hold: (p: Part) => void) {
  const still = (l: Link) => !moving.has(l.part)
  const from = new Map<number, Pose>([...moving].map(p => [p.id, build.worldPose(p.links[0])]))
  const touched = new Set<Link>()
  const inner = new Set([...moving].flatMap(p => p.edges).filter(e => !still(e.a) && !still(e.b)))
  for (const p of moving) for (const l of disconnect(p)) touched.add(l)
  for (const e of inner) {
    e.a.part.edges.push(e)
    e.b.part.edges.push(e)
  }
  for (const p of moving) {
    for (const l of p.links) {
      dropColliders(build, l)
      unindexLink(l)
      l.pos.add(by)
      addColliders(build, l)
      indexLink(l)
      touched.add(l)
    }
    hold(p)
    p.blueprint?.parts.set(p.id, recordOf(p))
  }
  recompute(build, touched)
  build.emit({ type: 'move', from })
}
/** Takes a nudge back, or does it again: the parts return to what held them, not to what they would find there now. */
function slideBack(build: BuildWorld, by: Vector3, to: Held[]) {
  const moving = new Set<Part>()
  for (const h of to) {
    const p = build.parts.get(h.record.id)
    if (!p) return false
    moving.add(p)
  }
  const [first] = moving,
    { group } = first.links[0]
  if ([...moving].some(p => p.links.some(l => l.group.index !== group.index))) return false
  const own = (c: Collider) => {
    const l = build.byCollider.get(c.handle)
    return build.mine(c) || (!!l && moving.has(l.part))
  }
  if (build.histories.size > 1)
    for (const p of moving) {
      const world = build.worldPose(p.links[0])
      world.pos.add(by.clone().applyQuaternion(q4(group.body.rotation())))
      if (overlaps(build, p.def, world, own)) return false
    }
  slide(build, moving, by, p =>
    rejoin(
      build,
      p,
      to.find(h => h.record.id === p.id)!,
    ),
  )
  return true
}

/** Puts channels on one of the flying keys, or with none gives the key back its own choice. */
export function setKey(seat: Part, key: FlyKey, channels: number[]) {
  seat.keys = { ...seat.keys, [key]: channels.length ? [...channels].sort() : undefined }
  seat.blueprint?.parts.set(seat.id, recordOf(seat))
}

export function setChannel(part: Part, channel: number) {
  part.channel = channel
  part.blueprint?.parts.set(part.id, recordOf(part))
}

export function undo(build: BuildWorld) {
  return replay(build, build.undoStack, build.redoStack, 'place')
}

export function redo(build: BuildWorld) {
  return replay(build, build.redoStack, build.undoStack, 'remove')
}

export function replay(build: BuildWorld, from: Step[], to: Step[], removes: Op['kind']): boolean {
  for (let op = from.pop(); op; op = from.pop()) {
    let done: boolean
    if (op.kind === 'stamp') {
      const { ids } = op
      if (removes === 'place') {
        const gone = ids.map(id => build.parts.get(id)).filter(p => !!p)
        done = gone.length > 0
        recompute(
          build,
          gone.flatMap(p => [...destroy(build, p)]),
        )
      } else {
        done = build.histories.size < 2 || !blocked(build, op.plan, op.at, build.mine)
        if (done) put(build, op.plan, op.at, ids)
      }
    } else if (op.kind === 'raze') {
      if (removes === 'place') {
        // Too much to lose for somebody standing in the way: it can be tried again.
        if (!raise(build, op)) {
          from.push(op)
          return false
        }
        done = true
      } else {
        const again = raze(build, op.building)
        done = !!again
        if (again) op = again
      }
    } else if (op.kind === 'move') {
      done = removes === 'place' ? slideBack(build, op.by.clone().negate(), op.was) : slideBack(build, op.by, op.now)
    } else if (op.kind === removes) {
      const p = build.parts.get(op.record.id)
      done = !!p
      if (p) remove(build, p, false)
    } else done = !!revive(build, op)
    if (done) {
      to.push(op)
      return true
    }
  }
  return false
}
