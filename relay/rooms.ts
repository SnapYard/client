import { randomInt } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import type { WebSocket } from 'ws'
import { Counts, ENDING } from './counts.ts'
import { Day, nearly } from './day.ts'
import { Guard } from './guard.ts'
import { Lists } from './listing.ts'
import { CLOSED, LONGEST, type Options } from './options.ts'
import { Parties } from './parties.ts'
import { noSeat, noWorld } from './refusals.ts'
import { guestSays } from './rooms/guest-says.ts'
import { hostSays } from './rooms/host-says.ts'
import { Lines } from './rooms/lines.ts'
import { sit } from './rooms/sitting.ts'
import { guestOf, hostOf, type World, world } from './rooms/world.ts'
import { Comebacks, Debts, returned, same, type Seat, seat, strike } from './seats.ts'

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** What a caller says first: which of these they are, and what goes with it. */
type Hello = Record<string, unknown>
type Welcome = (socket: WebSocket, address: string, m: Hello) => void

/** The worlds that are open: who opens one, who comes to it and leaves it, and when it ends. The folder rooms/ has what goes on in them. */
export class Rooms {
  readonly o: Options
  readonly counts = new Counts()
  readonly guard: Guard
  readonly day: Day
  readonly lines: Lines
  readonly lists = new Lists()
  readonly parties: Parties
  readonly debts = new Debts()
  private readonly comebacks = new Comebacks()
  readonly worlds = new Map<string, World>()
  readonly worldsByAddress = new Map<string, number>()
  /** Told to drain: no world begins here any more but those of the parties that it has. See cell.ts. */
  draining = false
  readonly note: (text: string) => void
  private opened = 0
  /** Everything that a caller can be, by what they say that they do. */
  private readonly welcomes = new Map<unknown, Welcome>([
    ['host', (socket, address, m) => this.host(socket, address, m)],
    ['join', (socket, address, m) => this.join(socket, address, m)],
    [
      'party',
      (socket, address, m) => this.parties.come(socket, address, m, this.day.greedy(address), nearly(this.day)),
    ],
  ])
  constructor(o: Options, note: (text: string) => void = () => {}) {
    this.o = o
    this.note = note
    this.guard = new Guard(note)
    this.day = new Day(o, this.counts)
    this.lines = new Lines(o, this.day, this.counts, this.guard, () => this.halt())
    this.parties = new Parties(this)
  }
  /** Somebody has called. Their first words say what for. */
  greet(socket: WebSocket, address: string) {
    this.lines.add(socket, address, m => {
      const welcome = this.welcomes.get(m?.does)
      if (m && welcome) welcome(socket, address, m)
      else this.lines.refuse(socket, 'nonsense')
    })
  }

  /** Somebody opens a world, or comes back to theirs with its code and key. */
  private host(socket: WebSocket, address: string, m: Hello) {
    const had = typeof m.code === 'string' ? this.worlds.get(m.code) : undefined
    if (m.code !== undefined && (!had || !same(had.host.key, m.key))) {
      this.lines.refuse(socket, 'gone')
      return
    }
    const w = had ?? this.open(socket, address, m)
    if (!w) return
    const name = hostOf(w)
    this.note(`${name} ${had ? 'came back' : 'opened'}`)
    sit(this, w.host, socket, { name, longest: LONGEST.host, hear: hostSays(this, w), gone: () => this.end(w) })
    this.lines.say(w.host, `w${JSON.stringify({ code: w.code, key: w.host.key, guests: [...w.guests.keys()] })}`)
    this.lines.say(w.host, this.lines.still)
    if (had)
      for (const [id, g] of w.guests) {
        this.lines.say(w.host, `~${id}`)
        this.lines.say(g, '~')
      }
  }
  /** A new world, unless whoever asks is turned away. */
  private open(socket: WebSocket, address: string, m: Hello) {
    const party = m.party === undefined ? null : this.parties.ledBy(m.party, m.seat),
      no = noWorld(this, address, party)
    if (no) {
      this.lines.refuse(socket, no)
      return null
    }
    let code = ''
    do code = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    while (this.worlds.has(code))
    const group = typeof m.group === 'string' && /^[a-z0-9-]{1,40}$/.test(m.group) ? m.group : '',
      w = world(code, ++this.opened, address, group, performance.now())
    this.worlds.set(code, w)
    this.worldsByAddress.set(address, (this.worldsByAddress.get(address) ?? 0) + 1)
    if (party) this.parties.opened(party, w)
    return w
  }

  /** Somebody comes to a world as a guest, or back to their place there with its key. */
  private join(socket: WebSocket, address: string, m: Hello) {
    const w = typeof m.code === 'string' ? this.worlds.get(m.code) : undefined
    if (!w) {
      this.lines.refuse(socket, 'gone')
      return
    }
    const back = m.key !== undefined,
      id = back ? this.placeOf(socket, w, m.key) : this.newPlace(socket, w, address, m)
    if (!id) return
    const g = w.guests.get(id)!,
      name = guestOf(w, id)
    this.note(`${name} ${back ? 'came back' : 'joined'}`)
    sit(this, g, socket, {
      name,
      longest: LONGEST.guest,
      hear: guestSays(this, w, id),
      gone: () => this.leave(w, id, CLOSED.gone),
    })
    g.fresh = true
    this.lines.say(g, `w${JSON.stringify({ key: g.key })}`)
    this.lines.say(g, this.lines.still)
    this.lines.say(w.host, `${back ? '~' : '+'}${id}`)
  }
  /** The place that a key is for, or 0 if it is for none or was come back to too often. */
  private placeOf(socket: WebSocket, w: World, key: unknown) {
    const now = performance.now()
    let id = 0
    for (const [n, g] of w.guests) if (same(g.key, key)) id = n
    if (id && !this.comebacks.may(w.guests.get(id)!, now)) {
      this.lines.refuse(socket, 'often')
      return 0
    }
    if (id && returned(w.guests.get(id)!, now)) return id
    if (id) this.lines.refuse(socket, 'busy')
    else this.lines.refuse(socket, 'gone')
    return 0
  }
  /** A new place, or 0 if whoever asks is turned away. */
  private newPlace(socket: WebSocket, w: World, address: string, m: Hello) {
    const old = this.parties.place(w, m.seat)
    if (old < 0) {
      this.lines.refuse(socket, 'kept')
      return 0
    }
    // A member who never gave up their place has a new page now. The old place goes first, or the world could be full of themselves.
    this.leave(w, old, CLOSED.gone)
    const who = typeof m.who === 'string' && /^[\w-]{8,64}$/.test(m.who) ? m.who : '',
      now = performance.now(),
      no = noSeat(this, w, address, who, m.seat, now)
    if (no) {
      this.lines.refuse(socket, no)
      return 0
    }
    const id = w.next++
    w.guests.set(id, seat(now, address, who))
    if (address !== w.address) strike(w.came, address, now)
    this.parties.sits(w, m.seat, id)
    return id
  }

  /** Empties a seat for good, and tells whoever sat there why. */
  private vacate(kind: 'host' | 'guest', s: Seat, why: number) {
    this.debts.note(kind, s)
    clearTimeout(s.timer)
    const { socket } = s
    s.socket = null
    s.under = null
    if (socket?.readyState === 1) this.counts.end(ENDING[why])
    socket?.close(why, this.day.word(why, s.address))
  }
  /** A guest is gone for good. The host hears of it last. */
  leave(w: World, id: number, why: number) {
    const g = w.guests.get(id)
    if (!g) return
    w.guests.delete(id)
    this.vacate('guest', g, why)
    this.lines.say(w.host, `-${id}`)
  }
  /** Closes a world. A party that it was for hears of it before any of its lines closes. */
  end(w: World, why: number = CLOSED.over) {
    if (!this.worlds.delete(w.code)) return
    this.parties.drop(w)
    const n = (this.worldsByAddress.get(w.address) ?? 1) - 1
    if (n) this.worldsByAddress.set(w.address, n)
    else this.worldsByAddress.delete(w.address)
    this.vacate('host', w.host, why)
    for (const id of [...w.guests.keys()]) this.leave(w, id, why)
  }
  /** Closes everything, because the day's traffic is used up. */
  halt() {
    this.parties.halt()
    for (const w of [...this.worlds.values()]) this.end(w, CLOSED.busy)
    this.lines.refuseSilent()
  }

  /** The listed worlds with room: see listing.ts. Made at most once a second. */
  listed(extended: boolean, zipped = false) {
    return this.lists.read(this.worlds.values(), this.o.guests, extended, zipped)
  }
  /** Once a minute: forgets what no longer matters of those who have gone. */
  forgive() {
    this.debts.forgive()
    this.comebacks.forgive(performance.now())
    this.day.forget()
  }
}
