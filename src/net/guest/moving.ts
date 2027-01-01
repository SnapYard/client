import { Quaternion, Vector3 } from 'three'
import type { GroupState } from '../../core/build.ts'
import type { Eagle } from '../../core/eagle.ts'
import type { Sim } from '../../core/sim.ts'
import { Track } from '../../core/track.ts'
import type { Worm, WormEvent } from '../../core/worms.ts'
import { numbers } from '../checked.ts'
import type { Guest } from '../guest.ts'
import { isLying, RATE, unpackStance, type NowWire } from '../messages.ts'

const _p = new Vector3(),
  _p2 = new Vector3(),
  _q = new Quaternion(),
  _q2 = new Quaternion()

/** Adds where something is at a time. What has only just started moving did not spend the time since we last heard drifting there. */
function put(track: Track<number[]>, t: number, v: number[], pause = 1.6 / RATE) {
  const { last } = track
  if (last && t - last.t > pause) track.add(t - 1 / RATE, last.v)
  track.add(t, v)
}
const empty = (all: unknown[]) => all.map(() => new Track<number[]>())

/**
 * Puts everything that moves where the host says it is, smoothly from one word to the next. Each place in `NowWire` has a method
 * here that checks it and keeps it. What is kept in a track is emptied in `clear`, when the whole world is sent again.
 */
export class Following {
  private readonly sim: Sim
  private readonly builds = new Map<number, Track<number[]>>()
  /** Builds that lie where they were last said to be. */
  private readonly settled = new Map<number, number[]>()
  private worms: Track<number[]>[]
  private eagles: Track<number[]>[]
  /** How far each wheel is pushed up. */
  companion = new Track<number[]>()
  portrait?: number[]
  private readonly lifts = new Map<number, number>()

  constructor(sim: Sim) {
    this.sim = sim
    this.worms = empty(sim.worms.list)
    this.eagles = empty(sim.eagles.list)
  }
  clear() {
    this.companion = new Track()
    this.portrait = undefined
    this.builds.clear()
    this.settled.clear()
    this.lifts.clear()
    this.worms = empty(this.worms)
    this.eagles = empty(this.eagles)
  }
  /** Where loose builds are when the whole world comes. */
  start(t: number, groups: GroupState[]) {
    for (const g of groups)
      if (!g.fixed) {
        const track = new Track<number[]>()
        track.add(t - 1, [...g.t, ...g.r])
        this.builds.set(g.id, track)
      }
  }

  // ---------------------------------------------------------------- what the host says
  hear(guest: Guest, a: NowWire) {
    if (typeof a[0] !== 'number' || !Number.isFinite(a[0])) return
    const t = a[0] / 1e4,
      [, builds, machines, worms, people, eagles, companion] = a
    guest.clock.hear(t)
    this.hearBuilds(t, builds)
    this.hearWorms(t, worms)
    this.hearEagles(t, eagles)
    // Only drawing data. The companion renderer checks the dimensions,
    // articulation and optional body against the workbench before use.
    if (
      Array.isArray(companion) &&
      companion.length > 0 &&
      companion.length <= 900 &&
      companion.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 0xffffffff)
    ) {
      if (companion[1] & 16) this.portrait = companion
      put(this.companion, t, companion)
    }
    this.hearPeople(t, people)
    this.hearMachines(machines, guest.side.me().seat?.id)
  }
  private hearBuilds(t: number, g: NowWire[1]) {
    if (!numbers(g, 8)) return
    for (let i = 0; i + 8 <= g.length; i += 8) {
      if (!isLying(g, i)) continue
      let track = this.builds.get(g[i])
      if (!track) this.builds.set(g[i], (track = new Track()))
      put(track, t, [
        g[i + 1] / 1000,
        g[i + 2] / 1000,
        g[i + 3] / 1000,
        g[i + 4] / 1e4,
        g[i + 5] / 1e4,
        g[i + 6] / 1e4,
        g[i + 7] / 1e4,
      ])
    }
  }
  private hearWorms(t: number, w: NowWire[3]) {
    if (!Array.isArray(w)) return
    for (const r of w)
      if (numbers(r, 8)) {
        const track = this.worms[r[0]]
        if (!track) continue
        const out = r[6] < 0 ? -1 : r[6] / 100
        // Underground worms update at 10 Hz, so only guard against genuine pauses (> 0.2 s).
        put(track, t, [r[1] / 100, r[2] / 100, r[3] / 100, r[4] / 100, r[5] / 100, out, r[7] / 100, r[8] ?? 0], 0.2)
      }
  }
  private hearEagles(t: number, e: NowWire[5]) {
    if (!Array.isArray(e)) return
    e.forEach((r, i) => {
      if (this.eagles[i] && numbers(r, 8))
        put(
          this.eagles[i],
          t,
          r.map((v, j) => v / (j < 6 ? 1000 : 100)),
        )
    })
  }
  private hearPeople(t: number, p: NowWire[4]) {
    if (!Array.isArray(p)) return
    for (const entry of p)
      if (Array.isArray(entry) && Number.isInteger(entry[0])) {
        const s = unpackStance(entry, 1)
        if (s) this.sim.others.get(entry[0])?.hear(t, s)
      }
  }
  /** `mine` is the seat that we are in: what our own hands do is not for the host to say. */
  private hearMachines(m: NowWire[2], mine: number | undefined) {
    if (!Array.isArray(m)) return
    const { build, vehicles } = this.sim
    for (const r of m)
      if (numbers(r, 8)) {
        const part = build.parts.get(r[0]),
          v = part && vehicles.machineOf(part)
        if (!v) continue
        const flags = r[1],
          on = (flags >>> 6) & 1023
        v.aloft = !!(flags & 2)
        v.steer = r[2] / 100
        v.speed = r[3] / 100
        v.rpm = r[4]
        v.gear = (flags >>> 3) & 7
        v.load = r[5] / 100
        if (mine === undefined || v.seat?.id !== mine) {
          v.occupied = !!(flags & 1)
          v.controls = { throttle: r[6] / 100, steer: 0, brake: false, boost: !!(flags & 4), turn: 0, on }
        } else v.auto = on
        const contacts = r[7]
        for (let i = 8, wi = 0; i + 5 <= r.length; i += 5, wi++) {
          const wh = vehicles.wheels.get(r[i])
          if (!wh) continue
          wh.omega = r[i + 1] / 10
          this.lifts.set(r[i], r[i + 2] / 1000)
          wh.steer = r[i + 3] / 100
          wh.slip = r[i + 4] / 100
          wh.contact = !!((contacts >>> wi) & 1)
        }
      }
  }

  // ---------------------------------------------------------------- every step
  /** Moves builds and wheels to where they are at this moment. */
  step(dt: number, now: number) {
    const { sim } = this,
      { build, vehicles } = sim
    for (const g of build.groups)
      if (!g.fixed) {
        const track = this.builds.get(g.id),
          got = track?.at(now)
        if (!got) continue
        const [a, b, k] = got,
          done = k === 1 || a === b
        if (done && this.settled.get(g.id) === b) continue
        _p.fromArray(a).lerp(_p2.fromArray(b), k)
        _q.fromArray(a, 3).slerp(_q2.fromArray(b, 3), k).normalize()
        const t = g.body.translation()
        if (_p2.set(t.x, t.y, t.z).distanceToSquared(_p) > 9) {
          g.body.setTranslation(_p, true)
          g.body.setRotation(_q, true)
        }
        g.body.setNextKinematicTranslation(_p)
        g.body.setNextKinematicRotation(_q)
        if (done) this.settled.set(g.id, b)
        else this.settled.delete(g.id)
      }
    if (sim.steps % 600 === 0)
      for (const id of [...this.builds.keys()])
        if (!build.group(id)) {
          this.builds.delete(id)
          this.settled.delete(id)
        }
    const ease = Math.min(1, dt * 25)
    for (const w of vehicles.wheels.values()) {
      const to = this.lifts.get(w.part.id)
      if (to !== undefined) w.lift += (to - w.lift) * ease
      // The changes of this step have been made already, and the list of wheels is only gone through after us: this one may have
      // gone, or another may stand here under its number. Rapier does not survive being asked about a body that is no more.
      if (w.contact && build.parts.get(w.part.id) === w.part) {
        const c = build.worldPose(w.part.links[0]).pos
        w.point.set(c.x, c.y - w.part.def.wheel!.radius, c.z)
      }
    }
  }
  eagle(e: Eagle, n: number, dt: number, now: number) {
    const got = this.eagles[n]?.at(now)
    if (got) e.follow(got[0], got[1], got[2], dt)
  }
  worm(w: Worm, n: number, now: number): WormEvent | null {
    const got = this.worms[n]?.at(now)
    if (!got) {
      w.s0 = w.s
      return null
    }
    const [a, b, k] = got,
      mix = (i: number) => a[i] + (b[i] - a[i]) * k
    const call = k < 0.5 ? a[7] : b[7]
    w.call = call === 1 || call === 2 || call === 3 ? call : 0
    return w.follow(
      mix(0),
      mix(1),
      mix(2),
      a[3] + Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3])) * k,
      mix(4),
      k < 0.5 ? a[5] : b[5],
      mix(6),
    )
  }
}
