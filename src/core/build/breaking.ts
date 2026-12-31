import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { pieceAt } from '../blueprints.ts'
import type { BuildWorld } from '../build.ts'
import { STEP } from '../units.ts'
import { Index } from './grid.ts'
import { newGroup, mechanism, recompute } from './groups.ts'
import { make, disconnect, destroy } from './parts.ts'
import type { Link, Part } from './types.ts'

/** Impulse (N s) needed to knock a part off. */
export function strength(p: Part) {
  const studs = p.edges.reduce((n, e) => n + (e.kind === 'pin' ? 14 : e.kind === 'clip' ? 1 : e.studs), p.ground)
  // Wheels, axles, runners and the hull of a ship take the knocks of ordinary driving; it takes a real crash to tear one off.
  return (
    (500 + 260 * Math.min(studs, 24) + p.def.mass * 4) *
    (p.def.wheel || p.def.axle || p.def.marine === 'hull' ? 3.5 : p.def.runner ? 14 : 1)
  )
}

/** What a person weighs, in kilograms. */
const FIGURE = 75
/**
 * The hardest that a person can knock something: what they weigh, times how fast the two come together. To the physics a
 * person is not moved by anything, so a wing that rocks up under their feet is stopped as if by a wall, and without this
 * walking along it knocked off whatever stood on one stud.
 */
function knock(build: BuildWorld, figure: number, other: number) {
  const a = build.physics.getCollider(figure)?.parent(),
    b = build.physics.getCollider(other)?.parent()
  if (!a || !b) return 0
  const at = a.translation(),
    va = a.linvel(),
    vb = b.velocityAtPoint(at)
  return FIGURE * Math.hypot(va.x - vb.x, va.y - vb.y, va.z - vb.z)
}

/** Called after each physics step with the frame's contact forces. */
export function impacts(build: BuildWorld, queue: RAPIER_NS.EventQueue) {
  build.time += STEP
  const hits = build.impactHits
  let bushes: Map<number, { wall: number; other: number; impulse: number }> | undefined
  let worst = 0
  let where: Link | null = null
  queue.drainContactForceEvents(e => {
    const a = e.collider1(),
      b = e.collider2()
    let impulse = e.maxForceMagnitude() * STEP
    if (build.figures.has(a)) impulse = Math.min(impulse, knock(build, a, b))
    else if (build.figures.has(b)) impulse = Math.min(impulse, knock(build, b, a))
    const l1 = build.byCollider.get(a)
    if (l1) {
      hits.set(l1.part, Math.max(hits.get(l1.part) ?? 0, impulse))
      if (impulse > worst) {
        worst = impulse
        where = l1
      }
    }
    const l2 = build.byCollider.get(b)
    if (l2) {
      hits.set(l2.part, Math.max(hits.get(l2.part) ?? 0, impulse))
      if (impulse > worst) {
        worst = impulse
        where = l2
      }
    }
    // Only a blow strong enough to dislodge a single stud can start breaking
    // a bush. Never change colliders while Rapier is draining the event queue.
    if (build.rules.breakage && impulse * build.rules.brittle > 760 && (l1 || l2) && !(l1 && l2)) {
      const wall = l1 ? b : a,
        n = build.terrain?.walls.get(wall)
      if (
        n !== undefined &&
        build.terrain?.bushes.has(n) &&
        !build.terrain.island.match &&
        impulse > (bushes?.get(n)?.impulse ?? 0)
      ) {
        bushes ??= new Map()
        bushes.set(n, { wall, other: l1 ? a : b, impulse })
      }
    }
  })
  if (!where) return
  if (bushes)
    for (const [n, { wall, other, impulse }] of bushes) {
      const plan = build.terrain!.plan(n)!
      const collider = build.physics.getCollider(wall),
        striker = build.physics.getCollider(other)
      const point = collider.contactCollider(striker, 0.1)?.point1 ?? striker.translation()
      const local = new Vector3(point.x, point.y, point.z).sub(plan.pos).applyQuaternion(plan.quat.invert())
      const part = build.open(n)?.[pieceAt(plan.pieces, local)]
      if (part) hits.set(part, impulse)
    }
  if (build.struck) for (const [p, j] of hits) build.struck(p, j)
  // Shock runs on into whatever the struck part is attached to.
  for (const [p, j] of [...hits])
    if (j > 1200) {
      // Tons of armor soak up most of a knock before it gets to what stands on the deck.
      const through = p.def.marine === 'hull' ? 0.03 : 0.55
      for (const e of p.edges) {
        const o = e.a.part === p ? e.b.part : e.a.part
        hits.set(o, Math.max(hits.get(o) ?? 0, j * through))
      }
    }
  if (worst > 90) build.emit({ type: 'impact', pos: build.worldPose(where).pos, impulse: worst })
  if (build.rules.breakage) {
    const broken = [...hits]
      .filter(
        ([p, j]) =>
          !p.kept &&
          p.edges.length + p.ground > 0 &&
          (build.time - p.links[0].group.bornAt > 0.5 || (p.of !== undefined && bushes?.has(p.of))) &&
          j * build.rules.brittle > strength(p),
      )
      .sort((a, b) => b[1] / strength(b[0]) - a[1] / strength(a[0]))
    for (const [p, j] of broken.slice(0, build.rules.most)) breakOff(build, p, j)
  }
  hits.clear()
}

/** Knocks a part loose from everything it was attached to. */
export function breakOff(build: BuildWorld, part: Part, force = 0) {
  if (part.def.jack || part.kept || (!part.edges.length && !part.ground)) return
  const touched = disconnect(part)
  part.ground = 0
  recompute(build, [...touched, ...part.links])
  for (const l of part.links) l.group.bornAt = build.time
  strew(build, [...touched, ...part.links], part.blueprint?.parts.size ?? 0)
  build.emit({ type: 'break', part, pos: build.worldPose(part.links[0]).pos, force })
}

/**
 * After something comes apart, whatever is not fixed down is debris, except the biggest piece if that is still
 * at least half of the `whole`. Taken apart by hand, a piece you could still drive is left alone as well.
 */
export function strew(build: BuildWorld, ends: Link[], whole: number, byHand = false) {
  const done = new Set<Link>(),
    pieces: { links: Set<Link>; size: number }[] = []
  for (const l of ends)
    if (!done.has(l)) {
      const links = mechanism(l)
      links.forEach(x => done.add(x))
      pieces.push({ links, size: new Set([...links].map(x => x.part)).size })
    }
  if (!pieces.length) return
  const main = pieces.reduce((a, b) => (b.size > a.size ? b : a))
  whole = Math.max(
    whole,
    pieces.reduce((n, p) => n + p.size, 0),
  )
  for (const p of pieces) {
    if (
      (p === main && p.size * 2 >= whole) ||
      [...p.links].some(l => l.group.fixed) ||
      (byHand && p.size > 3 && [...p.links].some(l => l.part.def.seat))
    )
      continue
    for (const { part } of p.links) {
      // The jack puts it back as it was when it came off, not as it was when the jack went away.
      const kept = part.loose === undefined && part.blueprint?.parts.get(part.id)
      if (kept) kept.up = part.up
      part.loose ??= build.time
    }
  }
}

/** Wreckage lying or floating about: pieces that came off something and that nobody has built onto since. */
export function debris(build: BuildWorld) {
  const out: Part[] = [],
    done = new Set<Part>()
  for (const p of build.parts.values())
    if (p.loose !== undefined && !done.has(p)) {
      const all = [...mechanism(p.links[0])]
      for (const l of all) done.add(l.part)
      if (all.every(l => l.part.loose !== undefined && !l.group.fixed))
        for (const q of new Set(all.map(l => l.part))) out.push(q)
    }
  return out
}

/** Takes the wreckage away. What it came off still remembers it, so the jack can put it back. */
export function clearDebris(build: BuildWorld) {
  return sweep(build, debris(build))
}

/** Takes pieces away for good, without a word and with no undoing it. */
export function sweep(build: BuildWorld, gone: Part[]) {
  const touched = new Set<Link>()
  gone = gone.filter(p => !p.kept)
  for (const p of gone) for (const l of destroy(build, p)) touched.add(l)
  for (const l of [...touched]) if (!build.parts.has(l.part.id)) touched.delete(l)
  recompute(build, touched)
  build.revision++
  return gone.length
}

/**
 * Takes away what a hoist has raised: its rail, kept though it was, and the pieces that lifted it. Whoever draws the
 * world shows them going up, and nothing that cannot be seen stays where they stood. Nobody takes it back.
 */
export function carryOff(build: BuildWorld, gone: Part[]) {
  for (const p of gone) delete p.kept
  build.forget(new Set(gone.map(p => p.id)))
  return sweep(build, gone)
}

/** Throws a piece into the world, flying free. */
export function toss(build: BuildWorld, id: string, color: number, pos: Vector3, vel: Vector3) {
  const g = newGroup(build, null, false)
  g.index = new Index()
  g.body.setTranslation(pos, true)
  const part = make(build, { id: build.nextId, def: id, color, pos: new Vector3(), quat: new Quaternion() }, g)
  part.loose = build.time
  g.body.setLinvel(vel, true)
  build.revision++
  return part
}

export function pop(build: BuildWorld, part: Part) {
  part.up = false
  build.emit({ type: 'pop', part, pos: build.worldPose(part.links[0]).pos })
}
