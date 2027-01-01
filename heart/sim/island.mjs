// The adventure owns exactly one live Heart. Visitors are builders in the
// same physics world, not members of the creature simulation. Lab trials can
// still exercise their original multi-creature rigs independently.
import { cages, fixtures } from './transit.mjs'
import { doors } from './trials.mjs'
import { Expedition } from './expedition.mjs'
import { copy, signature, ease } from './parts.mjs'
import { limits } from './trials.mjs'
import { behindEdge } from './grounds.mjs'
import { buildWalker, controls, still, walk, walkerSample } from './player.mjs'
import { makeRoom } from './elbow-room.mjs'
import { returnLift, visitorLookout, cradleZ, toLift, boardLift } from './return-lift.mjs'

const visitor = id => Number.isInteger(id) && id >= 1 && id <= 3
const ownerOnly = 'Only the owner can do that.'
const stale = 'The tools changed hands. Check the latest build.'
const edits = ['passTools', 'returnTools', 'draft', 'undoDraft']
/** How many edits the owner, or a friend with the tools, can take back. */
const steps = 100
/** How many of a friend's edits stay to be taken back when the tools return: the owner's own draft is never further away. */
const kept = 20

// The host owns both the draft and Undo. A ticket is invalidated by every
// edit, handoff, departure or new jack, including reuse of a visitor slot.
export class Island extends Expedition {
  visitors = new Map()
  ticket = 0
  bench = null
  history = []
  /** While a friend has the tools: which step of `history` is the owner's own draft. */
  lent = null
  get inLift() {
    return this.passage != null && this.t < cages[this.passage].end
  }
  begin(...args) {
    const next = args[0],
      connection = cages[next]
    this.passage =
      this.cleared &&
      this.stage + 1 === next &&
      connection &&
      !this.garden &&
      !this.pier &&
      !args[1] &&
      !args[2] &&
      !args[3]
        ? next
        : null
    super.begin(...args)
    if (!this.pier && !this.garden && !this.titan) {
      const base = this.world.createRigidBody(this.R.RigidBodyDesc.fixed())
      for (const b of fixtures(this.stage))
        this.world.createCollider(
          this.R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(b.x, b.y, b.z),
          base,
        )
    }
    // Expedition also calls begin during construction.
    if (!this.visitors) return
    this.closeBench()
    for (const id of this.visitors.keys()) this.placeVisitor(id)
  }
  crossThreshold() {
    // Walking onto the brass ring and using the shortcut board the same lift.
    const data = cages[this.stage + 1]
    if (!data) return super.crossThreshold()
    const leader = this.members.get(0)
    if (
      !this.cleared ||
      this.pier ||
      this.garden ||
      this.bench ||
      !leader ||
      leader.mounted != null ||
      this.opened[data.gate] < 1
    )
      return
    const gate = doors[data.gate],
      p = leader.walker.body.translation()
    if (p.z < gate.z - 1.6 && p.y >= gate.y && Math.abs(p.x) < gate.w / 2) this.begin(this.stage + 1)
  }
  get connected() {
    return this.visitors.size
  }
  register(id, info = {}) {
    if (id === 0) {
      if (!this.profiles.has(0)) super.register(id, info)
    } else if (visitor(id) && !this.visitors.has(id)) {
      this.placeVisitor(id)
      this.revision++
    }
  }
  home(id) {
    // Echo Walk only draws the owner's lane. Give visitors standing room
    // behind the last charged pair, outside both pads.
    if (visitor(id) && this.pier) {
      const { player, body } = super.home(0)
      return { body, player: { ...player, x: player.x + (id - 2) * 1.06, z: player.z + 1.54 } }
    }
    if (visitor(id) && this.arrival && this.t < returnLift.clear) return visitorLookout(id, this.profiles.get(0).design)
    return super.home(id)
  }
  awaken(m) {
    super.awaken(m)
    // Enter the last stretch of corridor behind the camera. Everyone
    // walks onto the lift while Pip approaches the Heart independently.
    for (const { id, walker } of [m, ...this.visitors.values()]) {
      const to = (walker.landing = toLift(id, this.members.get(0).pet.design))
      walker.body.setTranslation({ x: to.x, y: to.y + 0.87, z: cradleZ + 14.6 }, true)
      walker.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      walker.yaw = 0
    }
  }
  placeVisitor(id) {
    const boarding = this.waking != null
    const p = boarding ? toLift(id, this.members.get(0).pet.design) : this.home(id).player
    const walker = buildWalker(this.R, this.world, p)
    // Ordinary walls, stair treads and the other visitors have contacts.
    // A visitor cannot push the pet, owner or cargo to solve a puzzle.
    walker.body.collider(0).setCollisionGroups(0x00080009)
    walker.treads = !this.titan && !this.pier && !this.garden
    this.visitors.set(id, { id, walker, input: still() })
  }
  remove(id) {
    if (id === 0) return super.remove(id)
    const v = this.visitors.get(id)
    if (!v) return
    this.world.removeRigidBody(v.walker.body)
    this.visitors.delete(id)
    if (this.bench?.editor === id) this.takeBack()
    this.revision++
  }
  input(id, value) {
    if (id === 0) return super.input(id, value)
    const v = this.visitors.get(id)
    if (v) v.input = controls(value)
  }
  point(v, op) {
    if (this.waking != null || (this.arrival && this.t < returnLift.wide) || this.bench?.editor === v.id)
      return 'Wait until the view opens.'
    if (v.marker && this.t - v.marker.at < 0.46) return ''
    const { x, y, z } = op
    if (![x, y, z].every(Number.isFinite)) return 'Point at the ground or a gate.'
    const [width, near, far, low, high] = this.titan
      ? [38.2, 59.2, -59.2, -0.1, 22]
      : this.garden
        ? [12, 12, -12, -0.4, 10]
        : this.pier
          ? [3.85, 3, -23, -0.4, 16]
          : [16, 19, -224, -3, 24]
    if (Math.abs(x) > width || y < low || y > high || z > near || z < far) return 'Point inside the playable area.'
    v.marker = { x, y, z, at: this.t }
    return ''
  }
  closeBench() {
    this.history = []
    this.bench = this.lent = null
  }
  // An edit changes the ticket alone: nothing in the scene moves with it.
  updateBench(editor, design = this.bench.design) {
    if (this.bench?.editor !== editor) this.revision++
    const undo = this.history.length > (this.lent ?? 0)
    this.bench = { editor, design: copy(design), ticket: ++this.ticket, undo }
  }
  /** The owner has the tools again, with their own draft at most so many steps back. */
  takeBack() {
    if (this.lent != null) {
      const more = this.history.length - this.lent - kept
      if (more > 0) this.history.splice(this.lent + 1, more)
      this.history = this.history.slice(-steps)
      this.lent = null
    }
    this.updateBench(0)
  }
  remember(design) {
    const { history, lent } = this
    history.push(design)
    // A friend's many edits push out only their own.
    if (lent == null) {
      if (history.length > steps) history.shift()
    } else if (history.length - lent > steps) history.splice(lent + 1, 1)
  }
  edit(id, op) {
    const b = this.bench
    if (!b || op.ticket !== b.ticket) return stale
    if (op.type === 'passTools') {
      if (id !== 0) return ownerOnly
      if (op.to !== 0 && !this.visitors.has(op.to)) return 'That friend has left.'
      if (b.editor !== 0 && op.to !== 0) return 'Take the tools back first.'
      if (op.to === 0) this.takeBack()
      else {
        this.lent = this.history.length
        this.updateBench(op.to)
      }
      return ''
    }
    if (b.editor !== id) return stale
    if (op.type === 'returnTools') {
      this.takeBack()
      return ''
    }
    if (op.type === 'undoDraft') {
      if (this.history.length <= (this.lent ?? 0)) return 'No more edits to undo.'
      this.updateBench(id, this.history.pop())
      return ''
    }
    const error = limits(op.design, this.stage)
    if (error) return error
    if (signature(b.design) === signature(op.design)) return ''
    this.remember(b.design)
    this.updateBench(id, op.design)
    return ''
  }
  action(id, op) {
    if (!op || typeof op.type !== 'string') return 'Choose an action.'
    if (this.inLift) {
      if (id === 0 && op.type === 'skipLift') {
        this.passage = null
        this.revision++
        return ''
      }
      return 'The lift is moving.'
    }
    if (id !== 0) {
      const v = this.visitors.get(id)
      if (!v) return ownerOnly
      if (op.type === 'point') return this.point(v, op)
      if (!edits.includes(op.type)) return ownerOnly
    }
    if (edits.includes(op.type)) return this.edit(id, op)
    if (this.bench) {
      if (op.type === 'jack') return ''
      if (!['cancel', 'fit'].includes(op.type)) return 'Finish building first.'
      if (op.type === 'fit') {
        if (this.bench.editor !== 0) return 'Take the tools back to wake your companion.'
        // Only the currently displayed, validated draft can wake up.
        if (op.ticket !== this.bench.ticket) return stale
        op = { ...op, design: this.bench.design }
      }
    }
    const error = super.action(id, op)
    if (error) return error
    if (op.type === 'jack') {
      const current = this.profiles.get(0).design
      const saved = op.design && !limits(op.design, this.stage)
      // What the owner had before a friend's last edits is one step back, also after the page has been closed.
      if (saved && op.own && !limits(op.own, this.stage) && signature(op.own) !== signature(op.design))
        this.history = [copy(op.own)]
      this.updateBench(0, saved ? op.design : current)
    }
    if (op.type === 'fit' || op.type === 'cancel') {
      this.closeBench()
      this.revision++
    }
    return ''
  }
  step() {
    const frozen = this.inLift || this.waking !== null || this.locks || (this.arrival && this.t < returnLift.wide)
    for (const v of this.visitors.values()) {
      const p = v.walker.body.translation()
      if (!Number.isFinite(p.x + p.y + p.z) || p.y < -1.45 || p.y > 36) {
        this.world.removeRigidBody(v.walker.body)
        this.placeVisitor(v.id)
        continue
      }
      if (v.marker && this.t - v.marker.at > 3.5) v.marker = null
      const held = frozen || this.bench?.editor === v.id
      walk(v.walker, v.walker.landing ? boardLift(v.walker) : held ? still() : behindEdge(this.opened, p, v.input))
    }
    super.step()
    for (const m of this.members.values())
      makeRoom(
        m.pet,
        [...this.members.values(), ...this.visitors.values()]
          .filter(o => o.mounted == null)
          .map(o => o.walker.body.translation()),
      )
  }
  describe() {
    const info = super.describe()
    info.passage = this.passage
    info.visitors = [...this.visitors.keys()]
    info.bench = this.bench
    return info
  }
  sample() {
    const s = super.sample()
    if (this.inLift) s.passage = this.passage
    s.visitors = []
    for (const { id, walker, marker } of this.visitors.values()) {
      const v = { id, walker: walkerSample(walker) }
      if (marker) {
        const t = this.t - marker.at
        v.marker = marker
        v.walker.signal = ease(0, 0.21, t) * (1 - ease(0.81, 1.23, t))
      }
      s.visitors.push(v)
    }
    return s
  }
}
