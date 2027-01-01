// The pedestals out in the room, one for each Heart that is up on one. They come up out of the floor, and go down into it
// once the body on them can stand by itself. Both are shown larger than they are, as `showing` says, and the body comes to
// its own size as it steps down. That is done here, to the picture alone: where a body is and how large stays as it was sent.
import { Pedestal } from './dais.mjs'
import { release } from './mesh.mjs'
import { measure, showing, upheld } from '../sim/pedestal.mjs'
import { clamp, ease, mix } from '../sim/parts.mjs'

/** Seconds that it takes to come up and to go down, and how far under the floor it waits, as a part of its height. */
const RISES = 0.42,
  SINKS = 0.7,
  UNDER = 1.04
/** Meters from its pedestal where a body that wakes up has nothing to do with it any more. */
const AWAY = 2
export class Pedestals {
  all = new Map()
  /** One that is there from the start: `fresh` until its model has come. */
  begin(parent, id) {
    const it = { stand: new Pedestal(parent), out: 1, fresh: true }
    this.all.set(id, it)
    return it
  }
  /** The workbench is open, and nobody here sees the room. The body is up on its pedestal when they see it again. */
  meanwhile(parent, id) {
    const it = this.all.get(id) || this.begin(parent, id)
    it.out = 1
    it.fresh = true
    it.floor = null
  }
  /** Shows the pedestal of this body, and the body on it, which has just been drawn where it is. */
  place(parent, { a, info, group }, { p, sleep }, walks, delta) {
    const up = !walks && upheld({ sleep, a })
    let it = this.all.get(info.id)
    if (!it) {
      if (!up) return
      it = this.begin(parent, info.id)
    }
    const { stand } = it
    if (it.design !== info.design && (up || it.out)) {
      it.design = info.design
      it.size = measure(a, info.design)
      it.times = showing(a, info.design)
      stand.fit(a, info.design, it.size, it.times)
    }
    const { base, rise } = it.size
    if (stand.unavailable) it.out = 0
    else if (it.fresh) it.fresh = !stand.ready
    else it.out = clamp(it.out + delta / (up ? RISES : -SINKS), 0, 1)
    if (up) it.floor = { x: p.x, y: p.y - rise, z: p.z }
    else it.floor ??= { x: p.x, y: p.y - a.stance - 0.03, z: p.z }
    const { floor, times } = it,
      out = ease(0, 1, it.out),
      top = base * times * Math.max(0, 1 - (1 - out) * UNDER)
    stand.group.visible = it.out > 0 && !stand.unavailable
    stand.group.position.set(floor.x, floor.y + rise * times - (1 - out) * base * times * UNDER, floor.z)
    it.shown = Math.hypot(p.x - floor.x, p.z - floor.z) > AWAY ? 1 : mix(1, times, out)
    if (it.out && it.shown > 1) group.position.y = floor.y + top + (up ? rise - base : p.y - floor.y) * it.shown
    it.y = group.position.y
    group.scale.setScalar(it.shown)
  }
  /** Where this player's body is seen, and how many times larger than it is. */
  seen({ id, pet: { p } }) {
    const it = this.all.get(id)
    return it?.shown > 1 ? { at: { ...p, y: it.y }, times: it.shown } : { at: p, times: 1 }
  }
  sync(t) {
    for (const { stand } of this.all.values()) stand.sync(t)
  }
  /** Those of everybody who is no longer there. */
  keep(people) {
    for (const [id, { stand }] of this.all)
      if (!people.some(p => p.id === id)) {
        release(stand.group)
        this.all.delete(id)
      }
  }
}
