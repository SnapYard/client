// What a builder on foot is told: the row of keys along the bottom, on land, on a pier, in the water and in the air, and the
// messages that point something out, which wait until the building is done. And the row of a flying seat.
import { registerHooks } from 'node:module'
import { Vector3 } from 'three'
import { launch } from '../src/core/boatyard.ts'
import type { Link, Part } from '../src/core/build.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, startersOf, VEHICLES } from '../src/core/starter.ts'
import type { Machine } from '../src/core/vehicle.ts'
import { seatFor } from '../src/core/vehicle/boarding.ts'
import { drive, only, run } from './help.ts'
import RAPIER from './physics.ts'
import './page.ts'

Object.assign(globalThis, {
  localStorage: { getItem: () => null, setItem() {} },
  visualViewport: null,
  __BUILD__: 'test',
  __RECORDED__: [],
})
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export const ISLAND = { heights: { coast: 1 } }, WORLD = 'island', here = {}, settings = {}, page = {}, visit = null
  export const sound = { tick: no, deny: no, harpoons: no }, tags = {}, map = {}, keysWindow = {}
  export const wardrobe = { look: {}, saved: [] }, friends = {}, games = {}, together = {}, ACCOUNTS = '', RELAY = '', CODE = '', hud = null, fray = null, lap = null, music = null
  export const ui = { kits: [], add: no, point: no, building: no, hotbar: no, setColor: no, toasting: false, toast: t => said.push(t) }
`)}`
const STUBS: [end: string, url: string][] = [
  ['/page.ts', stub],
  ['.css', 'data:text/javascript,'],
  // Only Vite can gather its pictures.
  ['/menu.ts', 'data:text/javascript,export class Menu {}'],
]
registerHooks({
  resolve(s, c, next) {
    const url = STUBS.find(([end]) => s.endsWith(end))?.[1]
    return url ? { url, shortCircuit: true, format: 'module' } : next(s, c)
  },
})

only('volcano-island')
export const { said, ui } = await import(stub),
  { Game } = await import('../src/game/game.ts'),
  { Driver } = await import('../src/game/driver.ts'),
  { Hints } = await import('../src/game/hints.ts'),
  { Touch } = await import('../src/game/touch.ts'),
  { device } = await import('../src/ui/device.ts'),
  { Rigging } = await import('../src/game/rigging.ts'),
  { Show } = await import('../src/game/show.ts'),
  { Voyage } = await import('../src/game/voyage.ts')

export const ALT = /Mac/.test(navigator.platform) ? 'Option' : 'Alt',
  NUDGE = `Arrows, ${ALT} ↑ ↓: Nudge`,
  BRICK = { id: 'brick-2x4', color: 0 }
/** Green Isle with the raft that H puts on a jack beside its pier, and a car on a jack ashore. */
export function yard() {
  const sim = new Sim(RAPIER),
    pier = sim.terrain.piers.find(p => !p.land)!,
    c = sim.character,
    raft = launch(sim, new Vector3(pier.x, pier.y, pier.z), 'raft').parts!
  startersOf(ISLANDS.find(i => i.id === 'island')!).car(sim, ...CAR_SPOT)
  run(sim, 0.05)
  const game = {
      sim,
      fly: null,
      building: true,
      toolbox: { held: null as typeof BRICK | null, kit: null },
      builder: {
        aim: null as { link: Link } | null,
        snap: null,
        sweeps: false,
        chip: null,
        orientation: { flat: true },
        stance: 0,
        square: false,
      },
      driver: { machine: null as Machine | null, nearSeat: () => seatFor(sim, c.pos, game.builder.aim?.link) },
      plan: { open: false },
      voyage: null as unknown,
      rigging: null as unknown,
      clock: 9,
      pointOut: Game.prototype.pointOut,
    },
    hints = new Hints(game as never)
  game.voyage = new Voyage(game as never)
  game.rigging = new Rigging(game as never)
  const piece = (id: string, of = raft) => of.find(p => p.def.id === id)!,
    car = [...sim.build.parts.values()].filter(p => !raft.includes(p))
  return {
    sim,
    game,
    raft,
    piece,
    car: (id: string) => piece(id, car),
    hints,
    /** The row, as it reads: on foot, or in the seat of a machine. */
    row: (m: Machine | null = null) => hints.prompts(m, null).map(([k, t]) => `${k}: ${t}`),
    aim: (p: Part | null) => (game.builder.aim = p && { link: p.links[0] }),
    hold: (on: boolean) => (game.toolbox.held = on ? BRICK : null),
    /**
     * On the pier beside the berth, in the water beside it or right alongside the pier, or in the air over the berth; beside the
     * car ashore, or in the air over that.
     */
    stand(where: 'pier' | 'water' | 'alongside' | 'over' | 'ashore' | 'aloft') {
      const [x, z] = CAR_SPOT,
        high = where === 'over' || where === 'aloft' ? 6 : 0,
        wet = where === 'water' || where === 'alongside'
      c.swimming = wet
      c.flying = high > 0
      if (where === 'ashore' || where === 'aloft') c.pos.set(x, sim.terrain.heightAt(x, z + 3) + high, z + 3)
      else
        c.pos.set(pier.x, wet ? -0.4 : pier.y + high, pier.z + (where === 'pier' ? 0 : where === 'alongside' ? 2.2 : 3))
    },
  }
}

/** One of the ready-made flyers in that yard, let down off its jack and sat in, at rest. */
export function pilot(kind: 'plane' | 'skiff') {
  const y = yard(),
    { seat } = VEHICLES[kind].put(y.sim, ...FLYER_SPOT)
  y.sim.build.release(seat.links[0])
  run(y.sim, 1)
  drive(y.sim, seat)
  run(y.sim, 6)
  const m = () => y.sim.vehicles.machineOf(seat)!
  return { ...y, seat, m, body: seat.links[0].group.body, keys: () => y.row(m()).map(k => k.split(':')[0]) }
}
