import { randomBytes } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import type { WebSocket } from 'ws'
import { capPayload } from './frames.ts'
import type { Day } from './day.ts'
import type { Guard } from './guard.ts'
import { CLOSED, type Options } from './options.ts'
import type { Lines } from './rooms/lines.ts'
import { keptOut, same } from './seats.ts'
import { noPlace } from './share.ts'

/** What a party needs to know of a world that its leader opened. */
export interface Meeting {
  code: string
  guests: Map<number, unknown>
}
/** What parties need of the relay around them. `Rooms` is that. */
interface Surroundings {
  readonly o: Options
  readonly guard: Guard
  readonly day: Pick<Day, 'word'>
  readonly lines: Pick<Lines, 'refuse'>
  /** Closes a world. */
  end(w: Meeting): void
}
interface Member {
  /** Their number in the party, by which the others know who leads. */
  n: number
  key: string
  socket: WebSocket | null
  timer?: NodeJS.Timeout
  /** Their page is loading again until about then, so that silence means nothing. */
  until: number
  /** Their page said that it was going. */
  going: boolean
  /** Their number as a guest in the party's world. */
  guest: number
  said: number
  since: number
}
interface Party {
  address: string
  /** Whoever has been in it longest comes first, and leads. */
  members: Member[]
  /** Everybody who ever came, and which party of its link this is. */
  count: number
  nth: number
  island: string
  world: Meeting | null
  barred: Set<string>
  /** Runs while there is no world: a leader who does not open one in time is given up. */
  due?: NodeJS.Timeout
}
const LINK = /^[a-z0-9]{20,40}$/,
  ISLAND = /^[a-z0-9-]{1,40}$/,
  /** Words a minute that a member may say, and the most bytes in one. */
  WORDS = 40,
  LONGEST = 64

/**
 * The people who came by one link and stay together from world to world. Whoever makes the link makes up its id, and the relay hears of it
 * when the first of them comes. Each keeps a line here beside the one to the world, and on it hears who leads, which island they are on, and
 * the code of the leader's world once it is open. A party has as many places as a world. Whoever comes after that begins another under the same link.
 */
export class Parties {
  private readonly links = new Map<string, Party[]>()
  /** Told to drain: no link that is not here yet begins a party here any more. See cell.ts. */
  draining = false
  private readonly o: Options
  private readonly guard: Guard
  private readonly r: Surroundings
  constructor(r: Surroundings) {
    this.o = r.o
    this.guard = r.guard
    this.r = r
  }
  private get all() {
    return [...this.links.values()].flat()
  }
  get size() {
    return this.all.length
  }
  /** Whether anybody who came by this link is here. */
  has(link: string) {
    return this.links.has(link)
  }
  /** How many are in one, with those who are cut off or loading. */
  get people() {
    return this.all.reduce((n, p) => n + p.members.length, 0)
  }
  private memberOf(p: Party | undefined, key: unknown) {
    return p?.members.find(m => same(m.key, key))
  }
  /** Places taken: its members, and whoever is in its world by that world's own code. */
  private taken(p: Party) {
    const ours = p.members.filter(m => p.world?.guests.has(m.guest)).length
    return p.members.length + (p.world?.guests.size ?? 0) - ours
  }

  /** Somebody opens the link, or comes back with their key. Its `who` is how worlds know those whom they sent away. */
  come(socket: WebSocket, address: string, m: Record<string, unknown>, greedy: boolean, nearly: boolean) {
    const { party: link, island, key } = m,
      who = typeof m.who === 'string' && /^[\w-]{8,64}$/.test(m.who) ? m.who : `@${address}`
    if (typeof link !== 'string' || !LINK.test(link) || typeof island !== 'string' || !ISLAND.test(island)) {
      this.r.lines.refuse(socket, 'nonsense')
      return
    }
    const parties = this.links.get(link) ?? []
    if (this.draining && !parties.length) {
      this.r.lines.refuse(socket, 'again')
      return
    }
    if (greedy) {
      this.r.lines.refuse(socket, 'busy')
      return
    }
    let p = parties.find(p => this.memberOf(p, key)),
      me = this.memberOf(p, key)
    if (!p || !me) {
      // Another party of the same link would be a way back to those who sent them away.
      if (parties.some(p => keptOut(p.barred, who[0] === '@' ? '' : who, address, p.address))) {
        this.r.lines.refuse(socket, 'away')
        return
      }
      // Those who are in it already go on together, from island to island. Nobody is added to them.
      if (nearly) {
        this.r.lines.refuse(socket, 'nearly')
        return
      }
      p = parties.find(p => this.taken(p) <= this.o.guests)
      if (!p) {
        const all = this.all,
          mine = all.filter(p => p.address === address).length
        if (noPlace(all.length, this.o.parties, mine, this.o.worldsPerAddress)) {
          this.r.lines.refuse(socket, all.length >= this.o.parties ? 'parties' : 'busy')
          return
        }
        p = { address, members: [], count: 0, nth: parties.length, island, world: null, barred: new Set() }
        this.links.set(link, [...parties, p])
        this.await(p)
      }
      me = {
        n: ++p.count,
        key: randomBytes(18).toString('base64url'),
        socket: null,
        until: 0,
        going: false,
        guest: 0,
        said: 0,
        since: 0,
      }
      p.members.push(me)
    }
    this.sit(p, me, socket)
  }
  private sit(p: Party, me: Member, socket: WebSocket) {
    clearTimeout(me.timer)
    me.socket?.close(CLOSED.moved)
    me.socket = socket
    me.going = false
    me.until = 0
    capPayload(socket, LONGEST)
    this.guard.on(socket, 'message', data => {
      if (me.socket !== socket) return
      const now = performance.now(),
        text = data.toString()
      if (now - me.since > 60_000) {
        me.since = now
        me.said = 0
      }
      if (++me.said > WORDS) this.part(p, me, CLOSED.away)
      else if (text === 'q') this.part(p, me, CLOSED.over)
      else if (text === 'z') me.going = true
      else if (text[0] === 't' && p.members[0] === me && ISLAND.test(text.slice(1))) this.move(p, text.slice(1))
    })
    this.guard.on(socket, 'close', () => {
      if (me.socket !== socket) return
      me.socket = null
      const wait = Math.max(me.going ? this.o.brief : this.o.grace, me.until - performance.now())
      me.timer = setTimeout(() => this.guard.run('giving a member up', () => this.part(p, me, CLOSED.gone)), wait)
      me.timer.unref()
    })
    socket.send(`w${JSON.stringify({ key: me.key })}`, { binary: false })
    socket.send(`.${this.o.still * 2 + 2000}`, { binary: false })
    this.tell(p, me)
  }
  private tell(p: Party, only?: Member) {
    for (const m of only ? [only] : p.members)
      if (m.socket?.readyState === 1)
        m.socket.send(
          `P${JSON.stringify({ me: m.n, lead: p.members[0].n, island: p.island, code: p.world?.code ?? null, nth: p.nth })}`,
          { binary: false },
        )
  }
  /** The leader takes everybody to another island. */
  private move(p: Party, island: string) {
    p.island = island
    this.loading(p.members)
    this.without(p)
  }
  /** Every one of these pages has to load again now. */
  private loading(members: Member[]) {
    for (const m of members) m.until = performance.now() + this.o.moving
  }
  /** Closes the world that they had, says so, and waits for the leader to open the next. */
  private without(p: Party) {
    const w = p.world
    p.world = null
    for (const m of p.members) m.guest = 0
    this.tell(p)
    this.await(p)
    if (w) this.r.end(w)
  }
  private await(p: Party) {
    clearTimeout(p.due)
    const late = () => {
      if (p.members.length) this.part(p, p.members[0], CLOSED.gone)
    }
    p.due = setTimeout(() => this.guard.run('giving a leader up', late), this.o.moving)
    p.due.unref()
  }
  /** Somebody has left for good. If they led, the next in line does, on the same island. */
  private part(p: Party, me: Member, why: number) {
    const at = p.members.indexOf(me)
    if (at < 0) return
    p.members.splice(at, 1)
    clearTimeout(me.timer)
    const s = me.socket
    me.socket = null
    s?.close(why)
    if (!p.members.length) this.forget(p)
    else if (!at) {
      this.loading(p.members)
      this.without(p)
    }
  }
  private forget(p: Party) {
    clearTimeout(p.due)
    for (const [link, parties] of this.links) {
      if (!parties.includes(p)) continue
      if (parties.length > 1)
        this.links.set(
          link,
          parties.filter(o => o !== p),
        )
      else this.links.delete(link)
    }
  }

  // ---- what worlds ask and tell
  /** The party that somebody leads who opens a world for it. */
  ledBy(link: unknown, key: unknown) {
    // It may be anything, also something that cannot be made into text.
    if (typeof link !== 'string') return undefined
    return this.links.get(link)?.find(p => this.memberOf(p, key) === p.members[0])
  }
  /** Its leader has opened a world, perhaps in place of one that was cut off. */
  opened(p: Party, w: Meeting) {
    const old = p.world
    clearTimeout(p.due)
    p.world = w
    for (const m of p.members) m.guest = 0
    if (old) this.loading(p.members.slice(1))
    this.tell(p)
    if (old) this.r.end(old)
  }
  private at(w: Meeting) {
    return this.all.find(p => p.world === w)
  }
  /**
   * Somebody comes to a world. Gives the number of the place in it that a member never gave up, 0 for none, or -1 if what is left is for
   * members who are still loading.
   */
  place(w: Meeting, key: unknown) {
    const p = this.at(w)
    if (!p) return 0
    return this.memberOf(p, key)?.guest ?? (this.taken(p) > this.o.guests ? -1 : 0)
  }
  /** Whether somebody who comes to a world is a member of the party that it is for. */
  knows(w: Meeting, key: unknown) {
    return !!this.memberOf(this.at(w), key)
  }
  /** Notes which guest is a member. */
  sits(w: Meeting, key: unknown, guest: number) {
    const m = this.memberOf(this.at(w), key)
    if (m) m.guest = guest
  }
  /** The leader sent a guest away for good. */
  bar(w: Meeting, guest: number, names: string[]) {
    const p = this.at(w)
    if (!p) return
    for (const n of names) p.barred.add(n)
    const m = p.members.find(m => m.guest === guest)
    if (m) this.part(p, m, CLOSED.away)
  }
  /**
   * The leader hands the party to one of its members, by their number as a guest in its world. The world closes, and they open the island
   * as they have it. Whoever led is next in line, so that it is theirs again if the new leader goes. Always true: it was the leader's to ask.
   */
  hand(w: Meeting, guest: number) {
    const p = this.at(w),
      next = guest > 0 ? p?.members.find((m, i) => i && m.guest === guest) : undefined
    if (!p || !next) return true
    p.members = [next, ...p.members.filter(m => m !== next)]
    this.loading(p.members)
    this.without(p)
    return true
  }
  /** A world has closed. Its leader may be back in a moment. */
  drop(w: Meeting) {
    const p = this.at(w)
    if (!p) return
    this.loading(p.members.slice(1))
    this.without(p)
  }
  halt() {
    for (const p of this.all) {
      this.forget(p)
      for (const m of p.members.splice(0)) {
        clearTimeout(m.timer)
        m.socket?.close(CLOSED.busy, this.r.day.word(CLOSED.busy))
      }
    }
  }
}
