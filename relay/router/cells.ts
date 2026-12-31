import { type StatsListener, unwatchFile, watchFile } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { Agent, request } from 'node:http'
import { performance } from 'node:perf_hooks'
import { ASKS, type Load } from '../cell.ts'

export interface Place {
  host: string
  port: number
}
/** One relay behind the router, and what it said of itself when it was last asked. */
export interface Cell extends Place {
  name: string
  /** Whether it answered the last time, and when it last did. */
  up: boolean
  heard: number
  /** The last call was refused: nothing runs there, so it has no world and no party either. */
  gone: boolean
  load: Load
  /** Connections sent to it since it last said how many it has. */
  sent: number
}
/** What a cell says: see cell.ts. */
interface Answer {
  load: Load
  has?: boolean
  status?: unknown
}
const NONE: Load = { draining: false, worlds: 0, parties: 0, connections: 0, free: { worlds: 0, parties: 0 } }
/** Milliseconds that a yes is remembered, and that a party which nobody has yet belongs to the cell that was chosen for it. */
const KNOWN = 10_000,
  CHOSEN = 5000

const nameOf = (p: Place) => `${p.host.includes(':') ? `[${p.host}]` : p.host}:${p.port}`
/** Reads a list of cells: one to a line or with commas between, each a port on this computer or an address with its port. */
export function readPlaces(text: string) {
  const places: Place[] = [],
    wrong: string[] = []
  for (const line of text.split(/[\n,]/)) {
    const said = line.split('#')[0].trim(),
      [, host, port] = said.match(/^(?:([\w.-]+|\[[0-9a-fA-F:]+\]):)?(\d{1,5})$/) ?? []
    if (!said) continue
    if (port && Number(port) > 0 && Number(port) < 65536)
      places.push({ host: (host ?? '127.0.0.1').replace(/^\[|\]$/g, ''), port: Number(port) })
    else wrong.push(said)
  }
  return { places, wrong }
}
/** Keeps to a file that lists the cells, as the dashboard keeps to its watchers: it is read again whenever it changes. Gives what stops that. */
export async function follow(file: string, every: number, took: (places: Place[], wrong: string[]) => void) {
  const load = async () => {
    const { places, wrong } = readPlaces(await readFile(file, 'utf8').catch(() => ''))
    took(places, wrong)
  }
  const changed: StatsListener = () => void load()
  watchFile(file, { interval: every, persistent: false }, changed)
  await load()
  return { load, stop: () => unwatchFile(file, changed) }
}

/** The cells that a router knows, how each of them is, and which of them has a world or a party. Nothing here outlasts asking them again. */
export class Cells {
  list: Cell[] = []
  private readonly secret: string
  private readonly patience: number
  private readonly lost: number
  private readonly agent = new Agent({ keepAlive: true, maxSockets: 16 })
  private readonly known = new Map<string, { cell: Cell; until: number }>()
  private readonly asking = new Map<string, Promise<Cell | null | undefined>>()
  private readonly states = new Map<string, string>()
  private readonly note: (text: string) => void
  /**
   * `patience` is the milliseconds a cell has to answer, and `lost` those after which one that stays silent is taken for gone. `note` hears
   * when a cell changes: where it is, never who is on it.
   */
  constructor(secret: string, patience: number, lost: number, note: (text: string) => void = () => {}) {
    this.secret = secret
    this.patience = patience
    this.lost = lost
    this.note = note
  }
  /** Makes this the list. A cell that stays is known as it was, and whoever is connected to one that goes stays connected. */
  set(places: Place[]) {
    const old = new Map(this.list.map(c => [c.name, c]))
    this.list = [...new Map(places.map(p => [nameOf(p), p]))].map(
      ([name, p]) => old.get(name) ?? { ...p, name, up: false, heard: -Infinity, gone: false, load: NONE, sent: 0 },
    )
  }
  /** Notes that a cell could not be reached. */
  failed(cell: Cell, e?: { code?: string }) {
    cell.up = false
    cell.gone = e?.code === 'ECONNREFUSED'
  }
  /** Asks a cell something. Gives what it said, or null, and notes how the cell is either way. */
  call(cell: Cell, path: string, method = 'GET') {
    return new Promise<Answer | null>(done => {
      const no = (e?: { code?: string }) => {
        this.failed(cell, e)
        done(null)
      }
      const q = request(
        {
          host: cell.host,
          port: cell.port,
          path,
          method,
          agent: this.agent,
          headers: { [ASKS]: this.secret },
          signal: AbortSignal.timeout(this.patience),
        },
        r => {
          const parts: Buffer[] = []
          r.on('data', (d: Buffer) => parts.push(d))
          r.on('error', no)
          r.on('end', () => {
            let said: Answer | null = null
            try {
              if (r.statusCode === 200) said = JSON.parse(Buffer.concat(parts).toString()) as Answer
            } catch {}
            // Something else answers there, or a relay that was not started as a cell, or one with another secret.
            if (!said?.load) return no()
            Object.assign(cell, { up: true, gone: false, heard: performance.now(), load: said.load, sent: 0 })
            done(said)
          })
        },
      )
      q.on('error', no)
      q.end()
    })
  }
  /** Asks every cell how it is. */
  async look() {
    await Promise.all(this.list.map(c => this.call(c, '/cell/load')))
    for (const c of this.list) {
      const state = !c.up ? 'does not answer' : c.load.draining ? 'is draining' : 'answers'
      if (this.states.get(c.name) !== state) this.note(`Cell ${c.name} ${state}`)
      this.states.set(c.name, state)
    }
  }
  /** The cell with the fewest connections that begins new worlds, or new parties: one that answers and is not draining. */
  least(kind: 'worlds' | 'parties' = 'worlds') {
    const open = this.list.filter(c => c.up && !c.load.draining),
      room = open.filter(c => c.load.free[kind] > 0)
    let best: Cell | null = null
    for (const c of room.length ? room : open)
      if (!best || c.load.connections + c.sent < best.load.connections + best.sent) best = c
    return best
  }
  /** The cell to try first, when it is not known yet what a caller wants: where a new world would go, or else any that answers. */
  first() {
    return this.least() ?? this.list.find(c => c.up) ?? null
  }
  /**
   * The cell that has a world or a party, asked for as `code=…` or `party=…`. Null when none has it, and undefined when that cannot be said
   * because a cell that may have it does not answer: sending the caller elsewhere would tell them that their world is gone. For a party
   * that nobody has yet, `fresh` chooses the cell where it begins, and everybody who asks in the same moment is given the same one.
   */
  where(key: string, fresh: boolean) {
    const k = this.known.get(key)
    if (k && performance.now() < k.until && k.cell.up && !k.cell.load.draining && this.list.includes(k.cell))
      return Promise.resolve(k.cell)
    const id = `${fresh ? '+' : ''}${key}`
    let asking = this.asking.get(id)
    if (!asking) {
      asking = this.find(key, fresh).finally(() => this.asking.delete(id))
      this.asking.set(id, asking)
    }
    return asking
  }
  private async find(key: string, fresh: boolean) {
    const from = performance.now(),
      some = this.list.filter(c => !c.gone && from - c.heard < this.lost),
      said = await Promise.all(some.map(c => this.call(c, `/cell/has?${key}`))),
      at = said.findIndex(s => s?.has)
    if (at >= 0) return this.keep(key, some[at], KNOWN)
    if (some.some((c, i) => !said[i] && !c.gone)) return undefined
    const cell = fresh ? this.least('parties') : null
    return cell && this.keep(key, cell, CHOSEN)
  }
  private keep(key: string, cell: Cell, ms: number) {
    const now = performance.now()
    if (this.known.size > 5000) for (const [k, v] of this.known) if (v.until < now) this.known.delete(k)
    this.known.set(key, { cell, until: now + ms })
    return cell
  }
  stop() {
    this.agent.destroy()
  }
}
