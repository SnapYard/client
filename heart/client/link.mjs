import R from '@dimforge/rapier3d-compat'
import { Island } from '../sim/island.mjs'
import { dt } from '../sim/course.mjs'
import { Playback, blend } from '../sim/view.mjs'
import { Following, Telling } from '../sim/stream.mjs'
import { validEvent, validMoment } from './checked.mjs'
import { sharedVisit, validBench, validRoom } from './manifest.mjs'
import { Pace } from './pace.mjs'
import { still } from '../sim/player.mjs'

/** Milliseconds between two answers to one visitor, and the least and the most between two looks at the workbench while somebody
 * builds. A helper waits for the look before the next edit, so it is never long. */
const ANSWER = 400,
  LOOK = 100,
  LONG = 200
/** Characters a millisecond that the workbench should take of the line, to all friends together: a large body is shown less often. */
const SHARE = 60

export class Link {
  constructor(handlers) {
    this.h = handlers
    this.port = window.frameElement.snapyardPassage
    this.id = this.port.id
    this.net = new Playback()
    this.bank = 0
    this.last = 0
    this.sent = 0
    this.lost = 0
    this.pingAt = 0
    this.ping = 0
    this.lastMsg = new Map()
    this.joining = this.id !== 0
    this.pace = new Pace()
    /** What a visitor has still to be told about something refused. */
    this.owed = new Map()
    this.telling = new Telling()
    this.following = new Following(validMoment)
  }
  async start(identity) {
    if (!this.joining) {
      await R.init()
      this.sim = new Island(
        R,
        event => {
          this.h.event(event)
          this.send({ kind: 'event', event })
        },
        // The clock is always further on when this page loads again, so friends never take a new room for the one they know.
        { ...identity, epoch: Math.floor(Date.now() / 10) },
      )
      this.sim.register(0, identity)
      this.updateInfo()
    }
    this.port.attach(message => (this.sim ? this.hear(message) : this.receive(message)), this.h.unseen)
    addEventListener('pagehide', () => this.port.detach(), { once: true })
  }
  send(message) {
    if (this.sim && !this.sim.connected) return
    this.port.send(message)
  }
  /** At the owner, from a visitor. */
  hear(m) {
    switch (m.kind) {
      case 'hello':
        if (this.sim.visitors.has(m.id)) this.pace.ask('hello' + m.id, performance.now(), () => this.repeat(m.id))
        else {
          this.sim.register(m.id)
          this.telling.base = null
          this.updateInfo()
        }
        break
      case 'ping':
        this.send({ kind: 'pong', to: m.id, t: m.t })
        break
      case 'left':
        this.sim.remove(m.id)
        this.lastMsg.delete(m.id)
        this.owed.delete(m.id)
        for (const name of ['hello', 'no']) this.pace.drop(name + m.id)
        this.updateInfo()
        break
      case 'act':
        if (this.sim.epoch === m.epoch) this.run(m.id, m.action)
        break
      case 'input':
        if (this.sim.epoch === m.epoch) {
          this.lastMsg.set(m.id, performance.now())
          this.sim.input(m.id, m.controls)
        }
        break
    }
  }
  /** At a friend, from the owner, who may send anything. At worst the visit ends with a word about it. */
  receive(m) {
    if (this.broken) return
    try {
      this.follow(m)
    } catch (error) {
      console.error(error)
      this.stop()
    }
  }
  stop() {
    this.broken = true
    this.h.closed('scene')
  }
  follow(m) {
    switch (m.kind) {
      case 'rejoining':
        this.net = new Playback()
        this.following.base = null
        this.resuming = true
        break
      case 'info': {
        const { info } = m
        if (!validRoom(info)) return this.stop()
        // Sent before the owner had heard of us.
        if (!info.visitors.includes(this.id)) return
        if (this.info?.epoch !== info.epoch) this.net = new Playback()
        const joined = this.resuming
        this.resuming = false
        this.show(info)
        if (joined) this.h.error('Back with your friends.')
        break
      }
      case 'bench':
        if (!this.info?.bench || this.resuming || m.epoch !== this.info.epoch) return
        if (validBench(m.bench, this.info.visitors)) this.show({ ...this.info, bench: m.bench })
        break
      case 'scene':
      case 'frame': {
        const sample = this.following.hear(m)
        if (sample && this.fits(sample)) this.net.add(sample, performance.now() / 1000)
        break
      }
      case 'error':
        // The workbench goes back to how it stands at the owner, and the tools work again.
        if (m.again === true && this.info && !this.resuming) this.h.info(this.info)
        if (typeof m.message === 'string' && m.message) this.h.error(m.message.slice(0, 140))
        break
      case 'event':
        if (validEvent(m.event) && m.event.epoch === this.info?.epoch) this.h.event(m.event)
        break
      case 'pong':
        if (Number.isFinite(m.t)) this.ping = performance.now() - m.t
        break
    }
  }
  /** Whether this moment is of the room that we are in, with the same bodies. */
  fits(sample) {
    const { info } = this
    return (
      !!info &&
      info.revision === sample.revision &&
      info.epoch === sample.epoch &&
      info.stage === sample.stage &&
      sample.players.length === info.people.length &&
      sample.players.every(p => info.people.some(o => o.id === p.id))
    )
  }
  show(info) {
    this.info = info
    this.h?.info?.(info)
  }
  updateInfo() {
    if (this.info?.revision === this.sim.revision) return
    this.pace.drop('bench')
    this.show(this.sim.describe())
    // Share the active model and draft. Saved bodies, training data and weights stay with the owner.
    this.send({ kind: 'info', info: sharedVisit(this.info) })
  }
  /** Everything once more, for one visitor whose line was cut. */
  repeat(to) {
    this.send({ kind: 'info', to, info: sharedVisit(this.sim.describe()) })
    const { scene } = this.telling
    if (scene) this.send({ ...scene, to })
    return ANSWER
  }
  /** Only the workbench has changed. Edits can come faster than anybody can see: the last one is always shown. */
  tellBench() {
    const { bench, epoch, connected } = this.sim
    if (this.info.bench?.ticket !== bench.ticket) this.show({ ...this.info, bench })
    const message = { kind: 'bench', epoch, bench }
    this.send(message)
    return Math.min(LONG, Math.max(LOOK, (JSON.stringify(message).length * connected) / SHARE))
  }
  /** Tells one visitor why not, now or as soon as they were not told anything for a while. `again` gives them back the tools. */
  refuse(id, message, again) {
    this.owed.set(id, { message, again: again || !!this.owed.get(id)?.again })
    this.pace.ask('no' + id, performance.now(), () => {
      this.send({ kind: 'error', to: id, ...this.owed.get(id) })
      this.owed.delete(id)
      return ANSWER
    })
  }
  run(id, action) {
    const { ticket } = this.sim
    const err = this.sim.action(id, action)
    if (id !== 0) {
      // An edit that changed nothing has an answer too, as the page waits for one.
      const edit = action.type !== 'point'
      if (err || (edit && ticket === this.sim.ticket)) this.refuse(id, err, edit)
    } else if (err) this.h.error(err)
    if (err) return false
    this.updateInfo()
    if (this.sim.bench && this.info.bench.ticket !== this.sim.ticket) {
      // The owner sees their own edit at once.
      if (id === 0) this.show({ ...this.info, bench: this.sim.bench })
      this.pace.ask('bench', performance.now(), () => this.tellBench())
    }
    return true
  }
  act(type, args = {}) {
    const action = { ...args, type }
    if (this.sim) return this.run(0, action)
    if (this.resuming || !this.info) {
      this.h.error('Rejoining your friends…')
      return false
    }
    const message = { kind: 'act', epoch: this.info?.epoch, action }
    this.send(message)
    return true
  }
  tick(delta, controls) {
    if (!this.info || this.resuming) return
    const now = performance.now()
    if (this.sim) {
      const w = this.sim
      this.pace.run(now)
      this.bank += Math.min(0.15, delta)
      this.lost += Math.max(0, delta - 0.15)
      w.input(0, controls)
      for (const [id, time] of this.lastMsg) {
        if (now - time > 450) {
          w.input(id, { ...still(), yaw: w.members.get(id)?.pet?.heading || 0 })
          this.lastMsg.delete(id)
        }
      }
      // Render the fraction between two solved ticks. A raw sample
      // repeats and skips steps on 90 Hz screens and variable refresh.
      while (this.bank >= dt) {
        if (this.bank < dt * 2) this.previous = w.sample()
        w.step()
        this.bank -= dt
      }
      const sample = w.sample()
      if (w.revision !== this.info.revision) this.updateInfo()
      if (w.connected && now - this.sent >= 1000 / 24) {
        // Rounded only here, so the owner's screen keeps full solver precision.
        this.send(this.telling.next(sample, now))
        this.sent = now
      }
      return blend(this.previous, sample, Math.max(1e-8, this.bank / dt))
    }
    if (now - this.sent >= 1000 / 24) {
      this.send({ kind: 'input', epoch: this.info.epoch, controls })
      this.sent = now
    }
    if (now - this.pingAt > 1400) {
      this.pingAt = now
      this.send({ kind: 'ping', t: now })
    }
    const sample = this.net.sample(delta)
    return sample?.revision === this.info.revision ? sample : null
  }
}
