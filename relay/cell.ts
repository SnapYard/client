import type { IncomingMessage, ServerResponse } from 'node:http'
import { performance } from 'node:perf_hooks'
import type { Rooms } from './rooms.ts'
import { same } from './seats.ts'
import type { Status } from './status.ts'
import { isHere } from './watchers.ts'

/** The header in which a router says the secret to a cell. A web server in front says it in another one, and for every caller. */
export const ASKS = 'x-snapyard-cell'

/** How full a cell is. It comes with every answer. */
export interface Load {
  draining: boolean
  worlds: number
  parties: number
  connections: number
  /** Worlds and parties that it could still take. */
  free: { worlds: number; parties: number }
}

/**
 * A cell is one relay of several behind a router (see router.ts). Every world and every party lives on one of them, and the router asks them
 * which. This is what a relay started with `cell` answers, to callers on this computer who say the secret in X-Snapyard-Cell. Anybody else
 * gets what an unknown address gets.
 *   GET /cell/load                    how full it is, and whether it is draining
 *   GET /cell/has?code= or ?party=    whether that world, or a party of that link, is here
 *   GET /cell/status?since=           its numbers, as status.ts gives them
 *   POST /cell/drain                  begins to drain
 *
 * A relay that drains takes no new world and no party under a link that it does not have. Those who are in its worlds and parties play on,
 * others can still join them, and a party can still go to its next island. When the last world and the last party have gone it stops by
 * itself, and after `drain` minutes it stops whatever is left, as a stop always does.
 */
export class Cell {
  /** Why it stopped after draining, once it has: nobody was left, or the time was up. */
  readonly done: Promise<'empty' | 'limit'>
  private end: (why: 'empty' | 'limit') => void = () => {}
  private until = 0
  private ending = false
  private readonly rooms: Rooms
  private readonly status: Status
  private readonly stop: () => Promise<void>
  constructor(rooms: Rooms, status: Status, stop: () => Promise<void>) {
    this.rooms = rooms
    this.status = status
    this.stop = stop
    this.done = new Promise(done => (this.end = done))
  }
  get draining() {
    return this.until > 0
  }
  /** Asking again changes nothing: the time runs from the first. */
  drain(minutes = this.rooms.o.drain) {
    if (!this.until) {
      this.until = performance.now() + minutes * 60_000
      this.rooms.draining = this.rooms.parties.draining = true
    }
    return this.done
  }
  /** Once a second. */
  tick(now: number) {
    const { rooms } = this
    if (!this.until || this.ending) return
    const empty = !rooms.worlds.size && !rooms.parties.size
    if (!empty && now < this.until) return
    this.ending = true
    void this.stop().then(() => this.end(empty ? 'empty' : 'limit'))
  }
  load(): Load {
    const { rooms } = this,
      { o } = rooms
    return {
      draining: this.draining,
      worlds: rooms.worlds.size,
      parties: rooms.parties.size,
      connections: rooms.lines.all.size,
      free: { worlds: Math.max(0, o.worlds - rooms.worlds.size), parties: Math.max(0, o.parties - rooms.parties.size) },
    }
  }
  /** Answers if it is one of ours and from a router. Otherwise it does nothing, and says so. */
  answer(q: IncomingMessage, r: ServerResponse) {
    const { rooms } = this,
      { o } = rooms
    if (!o.cell || !o.secret || !q.url?.startsWith('/cell/')) return false
    if (!same(o.secret, q.headers[ASKS]) || !isHere(q.socket.remoteAddress ?? '')) return false
    const at = new URL(q.url, 'http://cell'),
      asked = `${q.method} ${at.pathname}`,
      word = (name: string) => at.searchParams.get(name) ?? ''
    let said: object = {}
    if (asked === 'GET /cell/has') said = { has: rooms.worlds.has(word('code')) || rooms.parties.has(word('party')) }
    else if (asked === 'GET /cell/status') said = { status: this.status.read(Number(word('since') || -1)) }
    else if (asked === 'POST /cell/drain') void this.drain()
    else if (asked !== 'GET /cell/load') return false
    const body = Buffer.from(JSON.stringify({ ...said, load: this.load() }))
    r.writeHead(200, {
      'content-type': 'application/json',
      'content-length': body.length,
      'cache-control': 'no-store',
    }).end(body)
    return true
  }
}
