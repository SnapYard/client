import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { impacts, breakOff, carryOff, debris, clearDebris, sweep, toss, pop } from './build/breaking.ts'
import { place, remove, move, setKey, setChannel, undo, redo } from './build/change.ts'
import { barred, connections, groundStuds, support, Index } from './build/grid.ts'
import { mechanism } from './build/groups.ts'
import { jacksOf, release, unground, lift } from './build/jacks.ts'
import { v3, q4 } from './build/records.ts'
import { save, load, clear, describe, patch } from './build/saving.ts'
import { open, raze } from './build/opening.ts'
import { queryShapes, overlaps } from './build/shapes.ts'
import { pack, blocked, stamp } from './build/stamps.ts'
import type {
  R,
  Collider,
  Link,
  Part,
  FlyKey,
  Group,
  Pose,
  Connection,
  BuildEvent,
  Told,
  QueryShape,
  Patch,
  SaveData,
  Step,
} from './build/types.ts'
import type { PartDef } from './catalog.ts'
import type { KitBuild, Plan } from './kit.ts'
import type { Terrain } from './terrain.ts'

export type { Connector } from './catalog.ts'
export type {
  Link,
  Part,
  FlyKey,
  FlyKeys,
  Edge,
  Group,
  Pose,
  PartRecord,
  Blueprint,
  Connection,
  BuildEvent,
  Told,
  QueryShape,
  PartState,
  GroupState,
  Patch,
  SaveData,
} from './build/types.ts'
export { Index } from './build/grid.ts'
export { strength } from './build/breaking.ts'
export { q4, v3 } from './build/records.ts'

/** How many steps each player can take back. */
export const STEPS = 2000

/**
 * Everything that has been built. Each kind of job has a file of its own in `build/`, and the methods here only pass on to it.
 * `nextId`, `nextGroup`, `shapes`, `impactHits`, `histories`, the undo and redo stacks, `did`, `forget`, `emit` and `mine` are for those files alone, but for a frog that is moved in a siege, which forgets too.
 */
export class BuildWorld {
  readonly parts = new Map<number, Part>()
  readonly groups = new Set<Group>()
  readonly worldIndex = new Index()
  readonly byCollider = new Map<number, Link>()
  readonly listeners: ((e: Told) => void)[] = []
  /** `brittle` divides the strength of everything, and at most `most` pieces come off in one step. */
  rules = { clips: true, breakage: true, brittle: 1, most: 5 }
  /** Hears how hard each piece is hit. */
  struck: ((part: Part, force: number) => void) | null = null
  /** The colliders of people. Nothing moves them, so a piece they brush feels the weight of the whole build it stands on (`impacts`). */
  readonly figures = new Set<number>()
  time = 0
  revision = 0
  /** How often a saved world has been put in here. What came with it has not just happened. */
  loads = 0
  /** Whether this only copies somebody else's world. */
  copied = false
  nextId = 1
  nextGroup = 1
  shapes = new Map<string, QueryShape[]>()
  readonly impactHits = new Map<Part, number>()
  /** Whose doing the next change is. Everyone undoes only their own. */
  actor = 0
  readonly histories = new Map<number, { undo: Step[]; redo: Step[] }>()
  private get history() {
    let h = this.histories.get(this.actor)
    if (!h) this.histories.set(this.actor, (h = { undo: [], redo: [] }))
    return h
  }
  get undoStack() {
    return this.history.undo
  }
  get redoStack() {
    return this.history.redo
  }
  /** Keeps what was just done, to be taken back. The oldest goes when there are very many, or hours of building would never stop growing. */
  did(step: Step) {
    const { undo, redo } = this.history
    undo.push(step)
    if (undo.length > STEPS) undo.shift()
    redo.length = 0
  }
  /** How many pieces this player's next undo, or redo, takes down or puts up: what it will cost whoever has to do it. */
  stepSize(who: number, redo = false) {
    const h = this.histories.get(who),
      s = (redo ? h?.redo : h?.undo)?.at(-1)
    if (!s) return 0
    if (s.kind === 'stamp') return s.ids.length
    if (s.kind === 'move') return s.was.length
    return s.kind === 'raze' ? 200 : 1 + (s.fell?.length ?? 0)
  }
  /** Somebody else has this player's number from now on, and what the one before did is not theirs to take back. */
  disown(who: number) {
    this.histories.delete(who)
  }
  /** This player's steps no longer fit the world, nor do any that others took on the same parts. */
  forget(ids: ReadonlySet<number>) {
    const keep = (s: Step) =>
      s.kind === 'raze' ||
      !(s.kind === 'stamp' ? s.ids.some(id => ids.has(id)) : ids.has(s.kind === 'move' ? s.id : s.record.id))
    for (const [who, h] of this.histories)
      if (who === this.actor) h.undo.length = h.redo.length = 0
      else {
        h.undo = h.undo.filter(keep)
        h.redo = h.redo.filter(keep)
      }
  }
  readonly rapier: R
  readonly physics: RAPIER_NS.World
  readonly terrain: Terrain | null

  constructor(rapier: R, physics: RAPIER_NS.World, terrain: Terrain | null) {
    this.rapier = rapier
    this.physics = physics
    this.terrain = terrain
  }
  emit(e: BuildEvent) {
    this.tell({ ...e, by: this.actor })
  }
  /** Passes on something that happened, here or in the world this one copies. */
  tell(e: Told) {
    for (const f of this.listeners) f(e)
  }
  /** Something another player has built since is in the way of what is coming back; anything else is not. */
  readonly mine = (c: Collider) => {
    const l = this.byCollider.get(c.handle)
    return !l || l.part.by === this.actor
  }

  /** Puts real pieces in place of one of the island's buildings, in the order of its blueprint. */
  open(building: number) {
    return open(this, building)
  }
  /** Takes one of the island's buildings away, with all that is left of it. */
  raze(building: number) {
    const step = raze(this, building)
    if (!step) return false
    this.did(step)
    return true
  }

  // ---------------------------------------------------------------- shapes (build/shapes.ts)
  queryShapes(d: PartDef) {
    return queryShapes(this, d)
  }
  overlaps(d: PartDef, world: Pose, ignore?: (c: Collider) => boolean) {
    return overlaps(this, d, world, ignore)
  }

  // ---------------------------------------------------------------- what it would hold on to (build/grid.ts)
  connections(d: PartDef, pose: Pose, index: Index, only?: (l: Link) => boolean): Connection[] {
    return connections(d, pose, index, only)
  }
  groundStuds(d: PartDef, pose: Pose) {
    return groundStuds(this, d, pose, 'preview')
  }
  /** Whether this would be on the open sand, where nothing may be built. */
  barred(d: PartDef, pose: Pose, group: Group | null) {
    return barred(this, d, pose, group)
  }
  support(d: PartDef, world: Pose, group: Group | null, skip?: (c: Collider) => boolean): Link | 'ground' | null {
    return support(this, d, world, group, skip)
  }

  // ---------------------------------------------------------------- groups (build/groups.ts)
  mechanism(start: Link): Set<Link> {
    return mechanism(start)
  }

  // ---------------------------------------------------------------- changing (build/change.ts)
  place(
    id: string,
    color: number,
    pose: Pose,
    group: Group | null,
    clip: Link | 'ground' | null = null,
    record = true,
    reuse?: number,
  ): Part | null {
    return place(this, id, color, pose, group, clip, record, reuse)
  }
  remove(part: Part, record = true) {
    return remove(this, part, record)
  }
  move(part: Part, by: Vector3, skip?: (c: Collider) => boolean, record = true): string {
    return move(this, part, by, skip, record)
  }
  setKey(seat: Part, key: FlyKey, channels: number[]) {
    return setKey(seat, key, channels)
  }
  setChannel(part: Part, channel: number) {
    return setChannel(part, channel)
  }
  undo() {
    return undo(this)
  }
  redo() {
    return redo(this)
  }

  // ---------------------------------------------------------------- breaking and clearing up (build/breaking.ts)
  impacts(queue: RAPIER_NS.EventQueue) {
    return impacts(this, queue)
  }
  break(part: Part, force = 0) {
    return breakOff(this, part, force)
  }
  debris() {
    return debris(this)
  }
  clearDebris() {
    return clearDebris(this)
  }
  sweep(gone: Part[]) {
    return sweep(this, gone)
  }
  /** The lever of a hoist has been pulled, and this is what it did. What rose with it leaves the world. */
  pulled(e: Extract<BuildEvent, { type: 'pull' }>, gone: Part[] = []) {
    this.emit(e)
    if (gone.length) carryOff(this, gone)
  }
  carryOff(gone: Part[]) {
    return carryOff(this, gone)
  }
  toss(id: string, color: number, pos: Vector3, vel: Vector3) {
    return toss(this, id, color, pos, vel)
  }
  pop(part: Part) {
    return pop(this, part)
  }

  // ---------------------------------------------------------------- jacks (build/jacks.ts)
  jacksOf(link: Link) {
    return jacksOf(link)
  }
  release(link: Link): boolean {
    return release(this, link)
  }
  unground(link: Link) {
    return unground(this, link)
  }
  lift(link: Link, color: number, bay?: Pose): boolean {
    return !this.hoist(link, color, bay)
  }
  /** The same, saying why it cannot be done, or nothing when it has been. */
  hoist(link: Link, color: number, bay?: Pose): string {
    return lift(this, link, color, bay)
  }

  // ---------------------------------------------------------------- saved builds (build/stamps.ts)
  pack(link: Link): KitBuild | null {
    return pack(link)
  }
  blocked(plan: Plan, at: Vector3, ignore?: (c: Collider) => boolean) {
    return blocked(this, plan, at, ignore)
  }
  stamp(plan: Plan, at: Vector3): Part[] {
    return stamp(this, plan, at)
  }

  // ---------------------------------------------------------------- saving and copies (build/saving.ts)
  save(): SaveData {
    return save(this)
  }
  load(data: SaveData) {
    return load(this, data)
  }
  clear() {
    return clear(this)
  }
  describe(parts: Iterable<Part>): Patch {
    return describe(parts)
  }
  patch(d: Patch) {
    return patch(this, d)
  }

  // ---------------------------------------------------------------- the rest
  /** True when this group sits in the shared world grid, so parts of different builds can join up. */
  onGrid(g: Group) {
    return g.index === this.worldIndex
  }
  group(id: number) {
    for (const g of this.groups) if (g.id === id) return g
    return null
  }

  worldPose(l: Link, out: Pose = { pos: new Vector3(), quat: new Quaternion() }): Pose {
    const t = l.group.body.translation(),
      r = l.group.body.rotation()
    out.quat.set(r.x, r.y, r.z, r.w)
    out.pos.copy(l.pos).applyQuaternion(out.quat)
    out.pos.x += t.x
    out.pos.y += t.y
    out.pos.z += t.z
    out.quat.multiply(l.quat)
    return out
  }
  inWorld(pose: Pose, g: Group | null): Pose {
    if (!g) return { pos: pose.pos.clone(), quat: pose.quat.clone() }
    const q = q4(g.body.rotation())
    return { pos: pose.pos.clone().applyQuaternion(q).add(v3(g.body.translation())), quat: q.multiply(pose.quat) }
  }
}
