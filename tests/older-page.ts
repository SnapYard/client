// A guest in a thread of its own, so that it has its own catalog, as a page from before a piece and a color were added has.
// tests/new-piece.test.ts starts it, and says each time how far to run.
import { parentPort, workerData } from 'node:worker_threads'
import { COLORS, PART_BY_ID, PARTS } from '../src/core/catalog.ts'
import { startLook } from '../src/core/look.ts'
import { stanceOf } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { Guest, knock } from '../src/net/guest.ts'
import type { Wire } from '../src/net/wire.ts'
import RAPIER from './physics.ts'

const { unknown } = workerData as { unknown: string },
  port = parentPort!
PARTS.splice(
  PARTS.findIndex(p => p.id === unknown),
  1,
)
PART_BY_ID.delete(unknown)
// The newest color is new to it as well.
COLORS.pop()

const said: string[] = [],
  out: string[] = []
console.warn = (...a: unknown[]) => said.push(`console: ${a.join(' ')}`)
let net: Guest | null = null,
  sim: Sim | null = null,
  entered = false,
  shut = false
const wire: Wire = {
  send: text => out.push(text),
  hear: () => {},
  closed: () => {},
  gap: () => {},
  close: () => {
    shut = true
  },
}
knock(wire, 'Bo', startLook()).then(
  from => {
    const s = (sim = new Sim(RAPIER, new Terrain(from.island.id)))
    net = new Guest(from, s, {
      me: () => ({ stance: stanceOf(s.character, {}, s.worms, s.eagles), seat: null }),
      joined: () => {},
      left: () => {},
      dressed: () => {},
      out: () => {},
      over: how => said.push(`over: ${how}`),
    })
    void net.enter().then(() => {
      entered = true
    })
  },
  (e: Error) => said.push(`refused: ${e.message}`),
)
/** A sixtieth of a second: what has arrived, then a step. */
port.on('message', async (heard: string[]) => {
  for (const text of heard) wire.hear(text)
  await null
  sim?.advance(1 / 60)
  net?.tick(1 / 60)
  port.postMessage({
    out: out.splice(0),
    said: [...said],
    entered,
    shut,
    parts: sim ? [...sim.build.parts.values()].map(p => p.def.id) : [],
  })
})
port.postMessage('ready')
