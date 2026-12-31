import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { boundsOf, def, glues } from '../catalog.ts'
import { nearestSquareYaw } from '../orientation.ts'
import { PLATE, STUD } from '../units.ts'
import { connections, KEPT, NO_BUILDING, overSand } from './grid.ts'
import { mechanism, recompute } from './groups.ts'
import { make, connect, destroy } from './parts.ts'
import { recordOf, v3, q4 } from './records.ts'
import { clash, spotOf, touching } from './shapes.ts'
import type { Collider, Edge, Link, Part, Pose, PartRecord, Blueprint } from './types.ts'

export function jacksOf(link: Link) {
  return [...mechanism(link)].filter(l => l.part.def.jack).map(l => l.part)
}

/** Removes every jack under this build and lets physics have it. */
export function release(build: BuildWorld, link: Link): boolean {
  const jacks = jacksOf(link)
  if (!jacks.length) return false
  const rest = new Set([...mechanism(link)].map(l => l.part).filter(p => !p.def.jack && !p.kept))
  const at = jacks.map(j => ({ ...build.worldPose(j.links[0]), color: j.color }))
  const bp: Blueprint = { parts: new Map([...rest].map(p => [p.id, recordOf(p)])) }
  for (const p of rest) p.blueprint = bp
  const touched = new Set<Link>()
  for (const j of jacks) for (const l of destroy(build, j)) touched.add(l)
  recompute(build, touched)
  build.forget(new Set([...bp.parts.keys(), ...jacks.map(j => j.id)]))
  const free = [...rest].some(p => p.links.some(l => !l.group.fixed))
  build.emit({ type: 'release', parts: [...rest], jacks: at, free })
  return true
}

/** Whether anything here is held up by a puzzle. */
export const onPuzzle = (link: Link) => [...mechanism(link)].some(l => l.part.kept)
/** Pops a build off the ground studs it was started on. Nothing that is fixed to a puzzle comes loose. */
export function unground(build: BuildWorld, link: Link) {
  const parts = new Set([...mechanism(link)].map(l => l.part))
  let any = false
  if (onPuzzle(link)) return false
  for (const p of parts)
    if (p.ground && !p.def.jack) {
      p.ground = 0
      any = true
    }
  if (any) {
    recompute(build, link.part.links)
    build.forget(new Set([...parts].map(p => p.id)))
  }
  return any
}

const STUCK = 'It can’t go on a jack here'
/** Puts a loose build back on a jack: level, square to the grid, and with any lost parts restored. Says why not, or nothing once it is up. */
export function lift(build: BuildWorld, link: Link, color: number, bay?: Pose): string {
  // A turntable or an axle on the wall has a loose half, and all of the puzzle is behind it.
  if (onPuzzle(link)) return KEPT
  // Nor does a door or a crane's arm take with it the house or the tower that stands on the ground.
  const whole = [...mechanism(link)]
  if (whole.some(l => l.group.fixed)) return STUCK
  const members = new Map(whole.map(l => [l.part.id, l.part]))
  const records = new Map([...members].map(([id, p]) => [id, recordOf(p)]))
  const bp = link.part.blueprint
  if (bp) for (const r of lostFrom(build, bp, [...records.values()])) records.set(r.id, r)
  const glue = new Set([...members.values()].flatMap(p => p.edges).filter(e => e.kind === 'clip'))
  const from = new Map<number, Pose>()
  for (const id of records.keys()) {
    const p = build.parts.get(id)
    if (p) from.set(id, build.worldPose(p.links[0]))
  }

  const t = v3(link.group.body.translation()),
    yaw = bay
      ? nearestSquareYaw(bay.quat.clone().multiply(link.quat.clone().invert()))
      : nearestSquareYaw(q4(link.group.body.rotation()))
  const com = v3(link.group.body.worldCom())
  // Keep the center of mass over the same spot while the frame turns square.
  const local = v3(link.group.body.localCom()).applyQuaternion(yaw)
  const shift = new Vector3(Math.round((com.x - local.x) / STUD) * STUD, 0, Math.round((com.z - local.z) / STUD) * STUD)
  if (!Number.isFinite(t.x + shift.x)) return STUCK
  for (const [id, r] of records)
    records.set(id, { ...r, pos: r.pos.clone().applyQuaternion(yaw).add(shift), quat: yaw.clone().multiply(r.quat) })

  const spot = jackSpot([...records.values()], new Vector3(com.x, 0, com.z))
  if (bay) {
    // Move the whole blueprint rigidly, placing the jack at the marked center of the bay.
    const offset = bay.pos.clone().sub(spot.pos).setY(0)
    for (const r of records.values()) r.pos.add(offset)
    spot.pos.add(offset)
  }
  const jack = def('jack')
  let ground = -Infinity
  for (const ox of [-1.9, 1.9])
    for (const oz of [-1.9, 1.9])
      ground = Math.max(ground, build.terrain?.heightAt(spot.pos.x + ox * STUD, spot.pos.z + oz * STUD) ?? 0)
  const base = Math.ceil(ground / PLATE - 0.01) * PLATE
  const raise = base + jack.h * PLATE - spot.pos.y
  const standPose = { pos: new Vector3(spot.pos.x, base, spot.pos.z), quat: new Quaternion() }
  for (const r of records.values()) r.pos.y += raise
  // On the jack every piece stands on the world's grid, so none may hang over the open sand.
  for (const r of [...records.values(), { def: 'jack', ...standPose }]) {
    const { min, max } = boundsOf(def(r.def), r.quat)
    if (overSand(build, min.add(r.pos), max.add(r.pos))) return NO_BUILDING
  }
  // Never dismantle a build unless it fits. Test the restored parts too, including wheels that are gone.
  // Out in the open it may be stuck in a slope or have somebody beside it, which is no reason to leave it there.
  const own = (c: Collider) => {
    const l = build.byCollider.get(c.handle)
    return l ? records.has(l.part.id) : !bay && !build.terrain?.solid.has(c.handle)
  }
  if (build.overlaps(jack, standPose, own)) return STUCK
  for (const r of records.values()) if (build.overlaps(def(r.def), r, own)) return STUCK
  const touched = new Set<Link>()
  for (const id of records.keys()) {
    const p = build.parts.get(id)
    if (p) for (const l of destroy(build, p)) touched.add(l)
  }
  recompute(build, touched)
  const made: Part[] = []
  for (const r of records.values()) made.push(make(build, r, null))
  const stand = make(build, { id: build.nextId, def: 'jack', color, ...standPose }, null)
  stand.ground = 1
  const inside = new Set<Part>([...made, stand])
  for (const p of inside) {
    const list = connections(p.def, p.links[0], build.worldIndex, l => inside.has(l.part) && l.part.id > p.id)
    connect(p, list)
  }
  reglue(build, glue)
  if (mechanism(stand.links[0]).size === 1 && made[0])
    connect(stand, [{ own: 0, link: made[0].links[0], studs: 1, kind: 'clip' }])
  hang(build, made, stand)
  recompute(build, stand.links)
  build.forget(new Set(records.keys()))
  build.emit({ type: 'lift', from })
  return ''
}

/** What the jack has to put back. Where something has been fitted since, in place of a lost piece, that stays instead. */
function lostFrom(build: BuildWorld, bp: Blueprint, members: PartRecord[]) {
  const spot = (r: PartRecord) => spotOf(def(r.def), r),
    there = members.map(spot),
    have = new Set(members.map(r => r.id)),
    lost: PartRecord[] = []
  // The newest first: of two that were lost from one place, it is the one that was there last.
  for (const r of [...bp.parts.values()].reverse()) {
    const live = build.parts.get(r.id)
    if (have.has(r.id) || (live && live.loose === undefined)) continue
    const s = spot(r)
    if (there.some(t => clash(build, s, t))) continue
    there.push(s)
    lost.push(r)
  }
  return lost.reverse()
}
/** Glues the parts that have been made again to the same parts as before. */
function reglue(build: BuildWorld, glue: Iterable<Edge>) {
  for (const { a, b, studs } of glue) {
    const p = build.parts.get(a.part.id),
      link = build.parts.get(b.part.id)?.links[b.index]
    if (p && link && !p.edges.some(e => e.a.part === link.part || e.b.part === link.part))
      connect(p, [{ own: a.index, link, studs, kind: 'clip' }])
  }
}
/** Glues on whatever nothing holds yet: to something it touches, or failing that to anything. */
function hang(build: BuildWorld, made: Part[], stand: Part) {
  const spots = new Map(made.map(p => [p, spotOf(p.def, p.links[0])]))
  let main = mechanism(stand.links[0])
  const held = (p: Part) => main.has(p.links[0])
  for (let left = made.filter(p => !held(p)); left.length; left = left.filter(p => !held(p))) {
    let p = left[0],
      on: Part | undefined
    for (const x of left) {
      on = made.find(
        m => held(m) && (glues(x.def, m.def) || glues(m.def, x.def)) && touching(build, spots.get(x)!, spots.get(m)!),
      )
      if (on) {
        p = x
        break
      }
    }
    on ??= made.find(held) ?? stand
    connect(p, [{ own: 0, link: on.links[0], studs: 1, kind: 'clip' }])
    main = mechanism(stand.links[0])
  }
}

export function jackSpot(records: PartRecord[], com: Vector3): { pos: Vector3 } {
  const jack = def('jack')
  const tubes: Vector3[] = []
  const boxes = records.map(r => {
    const b = boundsOf(def(r.def), r.quat)
    return { min: b.min.add(r.pos), max: b.max.add(r.pos) }
  })
  const at = (v: Vector3) =>
    `${Math.round((v.x / STUD) * 2)},${Math.round(v.y / PLATE)},${Math.round((v.z / STUD) * 2)}`
  for (const r of records)
    for (const c of def(r.def).connectors)
      if (c.type === 'tube' && c.dir.clone().applyQuaternion(r.quat).y < -0.99)
        tubes.push(c.pos.clone().applyQuaternion(r.quat).add(r.pos))
  const have = new Set(tubes.map(at)),
    tried = new Set<string>()
  let best: Vector3 | null = null,
    score = -Infinity
  const studs = jack.connectors.filter(c => c.type === 'stud')
  for (const tube of tubes)
    for (const s of studs) {
      const pos = new Vector3(tube.x - s.pos.x, tube.y, tube.z - s.pos.z)
      const k = at(pos)
      if (tried.has(k)) continue
      tried.add(k)
      const e = 0.03,
        half = 2 * STUD
      if (
        boxes.some(
          b =>
            b.min.y < pos.y - e &&
            b.min.x < pos.x + half - e &&
            b.max.x > pos.x - half + e &&
            b.min.z < pos.z + half - e &&
            b.max.z > pos.z - half + e,
        )
      )
        continue
      let hits = 0
      for (const c of studs) if (have.has(at(new Vector3(pos.x + c.pos.x, pos.y, pos.z + c.pos.z)))) hits++
      const value = hits - Math.hypot(pos.x - com.x, pos.z - com.z) * 9
      if (value > score) {
        score = value
        best = pos
      }
    }
  return {
    pos:
      best ??
      new Vector3(
        Math.round(com.x / STUD) * STUD,
        Math.min(...boxes.map(b => b.min.y)),
        Math.round(com.z / STUD) * STUD,
      ),
  }
}
