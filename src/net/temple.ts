import { shallow } from './checked.ts'
import type { Guest } from './guest.ts'
import type { Host } from './host.ts'
import type { Visitor } from './host/visitor.ts'
import { allows } from './host/visitor.ts'

/** A single party crosses the gate together. Odd turns are inside, even turns are at sea.
 * The turn survives a wire gap and changes before old controls could reach another crossing. */
export const TEMPLE_RULES = 2
export interface TempleWire {
  k: 'temple'
  turn: number
  data: unknown
}
type Message = Record<string, unknown>
type Receive = (data: Message) => void
type Party = { guest: Guest | null; host: Host | null }
const record = (value: unknown): value is Message => !!value && typeof value === 'object' && !Array.isArray(value)
const edits = new Set(['point', 'draft', 'undoDraft', 'returnTools'])
/** What a word costs, of the thirty a second that a guest has. The fastest honest helper makes ten edits a second, as the page
 * waits for the answer to each, and sends 24 inputs: 25 in all. At fifteen edits a second somebody is on the way out. */
function costOf({ kind, action }: Message) {
  if (kind === 'input') return 0.2
  if (kind === 'hello') return 12
  return kind === 'act' && record(action) && action.type !== 'point' ? 2 : 1
}

/** The wire supplies the seat. Nothing in a visitor's message can register another walker or act as the owner. */
function request(data: unknown, id: number): Message | undefined {
  if (!record(data)) return
  switch (data.kind) {
    case 'hello':
      return { kind: 'hello', id }
    case 'ping':
      return Number.isFinite(data.t) ? { kind: 'ping', id, t: data.t } : undefined
    case 'input':
      if (Number.isSafeInteger(data.epoch) && record(data.controls))
        return { kind: 'input', id, epoch: data.epoch, controls: data.controls }
      break
    case 'act': {
      const op = data.action
      if (!Number.isSafeInteger(data.epoch) || !record(op) || typeof op.type !== 'string' || !edits.has(op.type)) return
      return { kind: 'act', id, epoch: data.epoch, action: op }
    }
  }
  return undefined
}

/** The scene on the other side of the gate loads independently on each page.
 * Only ready visitors enter the physics world. A late scene gets a fresh description,
 * never a queue of stale controls or frames. */
export class Temple {
  private readonly party: Party
  private readonly here = new Set<number>()
  private hear?: Receive
  private idle?: (dt: number) => void
  private count = 0
  constructor(party: Party) {
    this.party = party
  }
  get turn() {
    return this.count
  }
  get inside() {
    return this.count % 2 === 1
  }
  /** The owner opens or closes the gate. Only the host can send this word. */
  cross(inside: boolean) {
    if (this.party.guest || inside === this.inside) return
    this.clear()
    this.party.host?.line.all({ k: 'gate', turn: this.count })
  }
  private clear() {
    this.count++
    this.here.clear()
    this.hear = undefined
    this.idle = undefined
  }
  /** A local clock, never a wire message. Run the owner's simulation while
   * Chrome suspends drawing and somebody is still playing in the temple. */
  unseen(dt: number) {
    if (this.inside && this.party.host && this.here.size) this.idle?.(dt)
  }
  /** Comes with every start, so missing either an entrance or an exit repairs itself. */
  follow(turn: number | undefined, again = false) {
    if (!this.party.guest || turn === undefined || !Number.isSafeInteger(turn) || turn < this.count) return
    if (turn !== this.count) {
      this.clear()
      this.count = turn
    } else if (again && this.inside && this.hear) {
      this.hear({ kind: 'rejoining' })
      this.send({ kind: 'hello' })
    }
  }
  left(id: number) {
    if (this.here.delete(id)) this.hear?.({ kind: 'left', id })
  }
  /** Bound to the lifetime of a single iframe. Even its unload handler cannot send into a later visit. */
  port() {
    const turn = this.count
    let current: Receive | undefined
    return {
      id: this.party.guest?.id ?? 0,
      attach: (receive: Receive, idle?: (dt: number) => void) => {
        if (!this.inside || turn !== this.count) return
        current = this.hear = receive
        this.idle = idle
        if (this.party.guest) this.send({ kind: 'hello' })
        else for (const id of this.here) receive({ kind: 'hello', id })
      },
      detach: () => {
        if (current === this.hear) {
          this.hear = undefined
          this.idle = undefined
        }
      },
      send: (data: Message) => {
        if (turn === this.count && current && current === this.hear) this.send(data)
      },
    }
  }
  /** From a guest, at the owner. Repairs a dropped acknowledgement by resending the current draft on hello. */
  fromGuest(g: Visitor, m: TempleWire) {
    const { host } = this.party
    if (!host || !host.has(g) || !this.inside || m.turn !== this.count || !g.ready) return
    const id = g.who.id
    const msg = request(m.data, id)
    if (!msg || !allows(host, g, costOf(msg))) return
    if (msg.kind === 'hello') this.here.add(id)
    if (this.here.has(id)) this.hear?.(msg)
  }
  /** From the host. The guest never interprets a scene update as a room change. */
  fromOwner(m: TempleWire) {
    if (this.party.guest && this.inside && m.turn === this.count && record(m.data) && shallow(m.data, 24))
      this.hear?.(m.data)
  }
  private send(data: Message) {
    const { guest, host } = this.party
    const msg: TempleWire = { k: 'temple', turn: this.count, data }
    if (guest) guest.say(msg, data.kind === 'input')
    else if (host && this.here.size) {
      if (typeof data.to === 'number') {
        const g = host.guests.get(data.to)
        if (g?.ready && this.here.has(data.to)) host.line.tell(g, msg)
      } else {
        const drop = data.kind === 'frame'
        if (!drop || !host.line.busy) host.line.all(msg, drop)
      }
    }
  }
}
