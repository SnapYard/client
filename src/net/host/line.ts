import { Bucket, LINE } from '../budget.ts'
import type { Host } from '../host.ts'
import type { Down } from '../messages.ts'
import type { Visitor } from './visitor.ts'

/** Sends to one of those who are here or to all of them, and knows how much of it is still on its way. */
export class Line {
  private readonly host: Host
  private readonly load = new Bucket(LINE.rate)
  /** Characters sent to each guest so far. */
  sent = 0
  constructor(host: Host) {
    this.host = host
  }
  /** Counts this much more as on its way, and gives how much is. */
  add(much: number, now: number) {
    return this.load.add(much, now)
  }
  /** Whether so much is on its way that anything big has to wait. */
  get full() {
    return this.add(0, this.host.clock) > LINE.wait
  }
  /** Whether even what is small and will soon be out of date had better wait. */
  get busy() {
    return this.full || !!this.host.door.busy?.()
  }
  /** `drop` is for what may be left out for somebody who is behind, because the next word makes up for it. */
  tell(g: Visitor, m: Down, drop = false) {
    const text = JSON.stringify(m)
    this.sent += text.length
    this.add(text.length, this.host.clock)
    g.wire.send(text, drop)
  }
  all(m: Down, drop = false) {
    const { door, guests, clock } = this.host,
      text = JSON.stringify(m),
      to = [...guests.values()].filter(g => g.ready).map(g => g.wire)
    if (!to.length) return
    this.sent += text.length
    this.add(text.length * to.length, clock)
    if (door.all) door.all(to, text, drop)
    else for (const w of to) w.send(text, drop)
  }
}
