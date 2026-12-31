import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { indexLink, unindexLink, Index } from './grid.ts'
import { v3 } from './records.ts'
import { addColliders, dropColliders } from './shapes.ts'
import type { Body, Link, Part, Group, Motion } from './types.ts'

const motionOf = (b: Body): Motion => ({ v: v3(b.linvel()), w: v3(b.angvel()), com: v3(b.worldCom()) })
/** How much the air slows whatever is loose. */
export const DRAG = 0.01

export function isIdentity(b: Body) {
  const t = b.translation(),
    r = b.rotation()
  return Math.hypot(t.x, t.y, t.z) < 1e-4 && Math.abs(r.w) > 0.999999
}

export function newGroup(build: BuildWorld, from: Group | null, fixed: boolean): Group {
  const { RigidBodyDesc } = build.rapier
  const desc = (fixed ? RigidBodyDesc.fixed() : RigidBodyDesc.dynamic())
    .setLinearDamping(DRAG)
    .setAngularDamping(0.12)
    .setCcdEnabled(true)
  if (from) {
    const t = from.body.translation()
    desc.setTranslation(t.x, t.y, t.z).setRotation(from.body.rotation())
  }
  const body = build.physics.createRigidBody(desc)
  const g: Group = {
    id: build.nextGroup++,
    body,
    links: new Set(),
    fixed,
    index: from ? from.index : build.worldIndex,
    bornAt: build.time,
  }
  build.groups.add(g)
  return g
}

export function dropGroup(build: BuildWorld, g: Group) {
  build.groups.delete(g)
  build.physics.removeRigidBody(g.body)
}

export function assign(build: BuildWorld, link: Link, g: Group) {
  if (link.group === g && link.colliders.length) return
  dropColliders(build, link)
  unindexLink(link)
  link.group.links.delete(link)
  link.group = g
  g.links.add(link)
  addColliders(build, link)
  indexLink(link)
}

export function reindex(g: Group, index: Index) {
  for (const l of g.links) unindexLink(l)
  g.index = index
  for (const l of g.links) indexLink(l)
}

/** Every link reachable through connections and joints. */
export function mechanism(start: Link): Set<Link> {
  const seen = new Set<Link>([start]),
    queue = [start]
  for (let l = queue.pop(); l; l = queue.pop()) {
    const push = (n: Link) => {
      if (!seen.has(n)) {
        seen.add(n)
        queue.push(n)
      }
    }
    l.part.links.forEach(push)
    for (const e of l.part.edges) {
      push(e.a)
      push(e.b)
    }
  }
  return seen
}

/** Re-derives rigid bodies and joints for everything the given links touch. */
export function recompute(build: BuildWorld, seeds: Iterable<Link>) {
  build.revision++
  const visited = new Set<Link>()
  for (const seed of seeds) {
    if (visited.has(seed) || !build.parts.has(seed.part.id)) continue
    const mech = mechanism(seed)
    mech.forEach(l => visited.add(l))
    const parts = new Set([...mech].map(l => l.part))
    for (const p of parts) {
      mount(build, p)
      if (p.joint) {
        if (p.joint.isValid()) build.physics.removeImpulseJoint(p.joint, true)
        p.joint = null
      }
    }
    const jacked = [...parts].some(p => p.def.jack)
    // Rigid components.
    const left = new Set(mech)
    const components: Link[][] = []
    for (const start of mech) {
      if (!left.delete(start)) continue
      const comp = [start]
      for (let i = 0; i < comp.length; i++)
        for (const e of comp[i].part.edges) {
          const other = e.a === comp[i] ? e.b : e.b === comp[i] ? e.a : null
          if (other && left.delete(other)) comp.push(other)
        }
      components.push(comp)
    }
    components.sort((a, b) => b.length - a.length)
    const claimed = new Set<Group>(),
      old = new Set<Group>()
    for (const comp of components) {
      const tally = new Map<Group, number>()
      for (const l of comp) {
        old.add(l.group)
        tally.set(l.group, (tally.get(l.group) ?? 0) + 1)
      }
      const [best] = [...tally].sort((a, b) => b[1] - a[1])[0]
      // Links outside this mechanism may still live in the old body after a split.
      let target = best
      const fixed = jacked || comp.some(l => l.part.ground > 0 && l.index === 0)
      const motion = best.fixed ? null : motionOf(best.body)
      if (claimed.has(best) || [...best.links].some(l => !mech.has(l))) target = newGroup(build, best, fixed)
      claimed.add(target)
      const changed = target.links.size !== comp.length || comp.some(l => l.group !== target)
      for (const l of comp) assign(build, l, target)
      settle(build, target, fixed, changed ? motion : null)
    }
    for (const g of old) if (!g.links.size) dropGroup(build, g)
    for (const p of parts) if (p.def.joint && p.links[0].group !== p.links[1].group) addJoint(build, p)
  }
}

/** A wheel on an axle has a smaller solid core than a loose one. */
export function mount(build: BuildWorld, p: Part) {
  const mounted = !!p.def.wheel && p.edges.some(e => e.kind === 'pin')
  if (mounted === p.mounted) return
  p.mounted = mounted
  for (const l of p.links)
    if (l.colliders.length) {
      dropColliders(build, l)
      addColliders(build, l)
    }
}

export function settle(build: BuildWorld, g: Group, fixed: boolean, motion: Motion | null) {
  const { RigidBodyType } = build.rapier
  if (g.fixed !== fixed || g.body.isFixed() !== fixed) {
    g.fixed = fixed
    g.body.setBodyType(fixed ? RigidBodyType.Fixed : RigidBodyType.Dynamic, true)
  }
  // Loose builds carry their own grid with them.
  const wants = fixed && isIdentity(g.body) ? build.worldIndex : g.index === build.worldIndex ? new Index() : g.index
  if (!fixed && [...build.groups].some(o => o !== g && o.index === wants)) reindex(g, new Index())
  else if (wants !== g.index) reindex(g, wants)
  if (!fixed) {
    g.body.recomputeMassPropertiesFromColliders()
    if (motion) {
      const com = v3(g.body.worldCom())
      g.body.setLinvel(motion.w.clone().cross(com.sub(motion.com)).add(motion.v), true)
      g.body.setAngvel(motion.w, true)
    }
    g.body.wakeUp()
  }
}

export function addJoint(build: BuildWorld, p: Part) {
  const { JointData, MotorModel } = build.rapier
  const j = p.def.joint!,
    [a, b] = p.links
  const axis = new Vector3(...j.axis).applyQuaternion(a.quat)
  const at = (l: Link) => new Vector3(...j.pos).applyQuaternion(l.quat).add(l.pos)
  const joint = build.physics.createImpulseJoint(
    JointData.revolute(at(a), at(b), axis),
    a.group.body,
    b.group.body,
    true,
  ) as RAPIER_NS.RevoluteImpulseJoint
  joint.setContactsEnabled(false)
  if (j.limits) joint.setLimits(j.limits[0], j.limits[1])
  joint.configureMotorModel(MotorModel.ForceBased)
  joint.configureMotorVelocity(0, j.motor ? 9000 : 3)
  p.joint = joint
}
