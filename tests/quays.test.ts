import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { act, type Act } from '../src/core/act.ts'
import { inBerth } from '../src/core/boatyard.ts'
import { Sim } from '../src/core/sim.ts'
import { slip } from '../src/core/terrain/offshore.ts'
import type { Machine } from '../src/core/vehicle.ts'
import { seatFor } from '../src/core/vehicle/boarding.ts'
import { only, run } from './help.ts'
import './page.ts'

// What F, H, G and U do at a pier and at whatever there is to find out at sea, and where the compass points on the way.
const kept = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  },
  visualViewport: null,
  __BUILD__: 'test',
  __RECORDED__: [],
})
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = []
  export const ISLAND = { heights: { coast: 1 } }, WORLD = 'island', here = {}, settings = {}, page = {}, visit = null
  export const sound = { tick: no, deny: () => said.push('(no)'), chord: no, snap: no }, tags = {}, keysWindow = {}
  export const map = { isOpen: false }, wardrobe = { look: {}, saved: [], earned: [], showOutfits: no }
  export const ui = { add: no, toasting: false, panelOpen: false, toast: t => said.push(t) }
`)}`
registerHooks({
  resolve: (s, c, next) =>
    s.endsWith('/page.ts')
      ? { url: stub, shortCircuit: true, format: 'module' }
      : s.endsWith('.css')
        ? { url: 'data:text/javascript,', shortCircuit: true, format: 'module' }
        : next(s, c),
})
await RAPIER.init()
only('volcano-island')
const { said, wardrobe } = await import(stub),
  { Voyage } = await import('../src/game/voyage.ts')

type Spot = { x: number; y?: number; z: number }
/** Somebody on foot at Green Isle, with a compass that remembers what it showed last. Nobody lives on the destination here. */
function abroad() {
  kept.clear()
  said.length = 0
  wardrobe.earned = []
  const sim = new Sim(RAPIER),
    { terrain, character: c } = sim,
    [land] = terrain.offshore,
    home = terrain.piers.find(p => !p.land)!,
    log: string[] = [],
    answers: (() => void)[] = [],
    game = {
      sim,
      fly: null,
      building: false,
      playing: true,
      clock: 9,
      yaw: 0,
      pitch: 0,
      toolbox: { held: null as unknown, kit: null, putAway: () => (game.toolbox.held = null) },
      builder: { aim: null },
      driver: {
        machine: null as Machine | null,
        nearSeat: () => seatFor(sim, c.pos),
        enter: (seat: Machine['seat']) => {
          c.sit(seat!)
          game.driver.machine = sim.vehicles.machineOf(seat!)!
        },
      },
      view: { looked: 0, wheel: () => ({ yaw: 1, pitch: -0.26 }) },
      board: { on: false },
      rigging: { guide: () => false },
      dressing: { mirror: null, dress: () => log.push('wardrobe') },
      kits: { stamped: '', gain: (id: string) => log.push(`saved ${id}`) },
      effects: { sparks() {} },
      world: { finds: { taken: null } },
      together: {
        guest: null,
        do: (a: Act, then?: (why: string) => void) => {
          log.push(a.do)
          const { why } = act(sim, { id: 0, pos: c.pos, seat: c.seat, team: 0 } as never, a)
          if (post.slow) answers.push(() => then?.(why))
          else then?.(why)
        },
      },
      setBuilding: (on: boolean) => (game.building = on),
      showMap() {},
      lock() {},
      pointOut: () => false,
    },
    voyage = new Voyage(game as never)
  land.spec.people = []
  voyage.setup(null as never)
  // A guest hears a little later what became of what they asked for.
  const post = { slow: false, bring: () => answers.splice(0).forEach(f => f()) }
  let shown = ''
  const { compass } = voyage as unknown as { compass: { set(name: string, meters: number, angle: number): void } }
  compass.set = (name, meters) => (shown = `${name} ${Math.round(meters)}`)
  return {
    sim,
    game,
    voyage,
    land,
    home,
    log,
    post,
    /** Somewhere, in the water when that is lower than the waves. */
    stand(p: Spot, up = 0) {
      const y = p.y ?? terrain.heightAt(p.x, p.z)
      c.pos.set(p.x, y + up, p.z)
      c.swimming = y < -0.2
    },
    /** What the compass shows, or nothing. */
    look() {
      shown = ''
      voyage.update(1 / 60)
      return shown
    },
    row: () => (voyage.prompts(game.driver.machine) as [string, string][] | null)?.map(([k, t]) => `${k}: ${t}`),
  }
}

test('F at a pier is a boat to sail at once, with whoever pressed it at its wheel, and out by the compass', () => {
  const { sim, game, voyage, home, land, log, post, stand, look, row } = abroad()
  assert.equal(voyage.use('F'), false, 'nothing to do inland')
  stand(home)
  assert.deepEqual(row(), ['F: Sail now', 'H: Build a boat', 'P: My builds'])
  assert.equal(voyage.use('U'), false, 'no plans were found')
  assert.ok(!voyage.calls, 'so U is free for Home')
  post.slow = true
  assert.equal(voyage.use('F'), true)
  assert.deepEqual(log, ['launch'])
  assert.equal(voyage.use('F'), true, 'and no second one while it comes')
  assert.deepEqual(log, ['launch'])
  post.bring()
  run(sim, 0.1)
  look()
  const m = game.driver.machine!
  assert.ok(m && m === inBerth(sim, home, false), 'at the wheel')
  assert.equal(game.pitch, -0.32)
  assert.deepEqual(row(), ['W S: Throttle, reverse', 'A D: Pivot', 'Space: Brake', 'F: Step ashore', 'R: Flip upright'])
  const pier = land.pier!
  // Out at sea it is the destination by name, and close to it its pier.
  stand({ x: (home.x + pier.x) / 2, y: 0.5, z: (home.z + pier.z) / 2 })
  assert.match(look(), /^Volcano Island \d+$/)
  stand({ x: pier.x + 40 * pier.out, y: 0.5, z: slip(pier).z })
  assert.equal(look(), `${pier.name} 40`)
  // Once there, the way is home again.
  stand(pier)
  look()
  stand({ x: home.x + 150, y: 0.5, z: home.z })
  assert.match(look(), /^(Volcano Island|Green Isle) \d+$/)
})

test('H is a raft on a jack, which F launches and boards, and a third boat has no berth', () => {
  const { sim, game, voyage, home, log, stand, look, row } = abroad()
  stand(home)
  assert.equal(voyage.use('H'), true)
  assert.ok(game.building)
  assert.equal(game.pitch, -0.435)
  assert.ok(voyage.berthed() === inBerth(sim, home, false), 'the one in the berth')
  run(sim, 0.1)
  assert.deepEqual(row(), ['F: Launch boat', 'P: Save boat', 'Tab: Find a piece'])
  assert.equal(voyage.use('H'), false, 'H is the builder’s own beside a boat on its jack')
  assert.equal(voyage.use('F'), true)
  assert.deepEqual(log, ['launch', 'release'])
  run(sim, 0.1)
  look()
  assert.ok(game.driver.machine, 'aboard')
  const ashore = () => {
    const landing = voyage.landing(game.driver.machine!)!
    sim.character.stand()
    game.driver.machine = null
    landing()
  }
  ashore()
  assert.ok(voyage.pier() === home, 'on the pier')
  assert.equal(voyage.use('H'), true)
  run(sim, 0.1)
  assert.deepEqual(log, ['launch', 'release', 'launch'])
  voyage.use('F')
  run(sim, 0.1)
  look()
  ashore()
  voyage.use('H')
  assert.deepEqual(said.slice(-1), ['Move a boat to free up a berth'])
})

test('U belongs to the second found boat where she can be launched, and nowhere else', () => {
  const { game, voyage, home, land, log, post, stand } = abroad(),
    finds = (voyage as unknown as { finds: { taken: Set<string>; fleet: { key: string }[] } }).finds
  for (const f of land.spec.finds ?? []) finds.taken.add(`${land.spec.id}/${f.id}`)
  assert.ok(finds.fleet.some(b => b.key === 'U'))
  assert.ok(!voyage.calls && !voyage.use('U'), 'nothing to do inland')
  stand(home)
  assert.ok(voyage.calls)
  game.toolbox.held = {} as never
  assert.ok(!voyage.calls && !voyage.use('U'), 'not with a piece in hand')
  game.toolbox.held = null as never
  post.slow = true
  assert.equal(voyage.use('U'), true)
  assert.deepEqual(log, ['launch'])
  assert.ok(voyage.calls && voyage.use('U'), 'nor is it Home’s while she comes')
})

test('a swimmer climbs onto the pier, and whoever walked off is not put in the boat that comes', () => {
  const { sim, game, voyage, home, post, stand, look, row } = abroad()
  stand({ x: home.x, y: -0.4, z: home.z + 3 })
  assert.deepEqual(row(), ['F: Climb onto pier', 'Space: Swim faster'])
  assert.equal(voyage.use('F'), true)
  assert.ok(voyage.pier() === home, 'on the pier')
  sim.character.swimming = false
  post.slow = true
  assert.equal(voyage.use('F'), true)
  stand({ x: 3, z: 3 })
  post.bring()
  run(sim, 0.1)
  look()
  assert.ok(!game.driver.machine, 'left on the pier')
  stand(home)
  run(sim, 0.1)
  look()
  assert.ok(!game.driver.machine, 'not when they come back either')
})

test('what is found is theirs from then on: an outfit to try on, and a boat with a key at every pier', () => {
  const { voyage, land, home, log, stand, look, row } = abroad(),
    at = (id: string) => land.spot(land.spec.finds!.find(f => f.id === id)!)
  // On the island the compass leads to what is left, in its order.
  stand(land.pier!)
  assert.match(look(), /^Crystal cave \d+$/)
  stand(at('crown'))
  assert.deepEqual(row(), ['F: Take Cinder Crown'])
  assert.equal(look(), '', 'nothing to point out beside it')
  assert.equal(voyage.use('F'), true)
  assert.equal(said.at(-1), 'Cinder Captain unlocked  ·  Wardrobe')
  assert.deepEqual(
    wardrobe.earned.map((e: { key: string }) => e.key),
    ['volcano-island/crown'],
  )
  assert.deepEqual(row(), ['F: Open wardrobe'])
  voyage.use('F')
  assert.deepEqual(log, ['wardrobe'])
  stand(at('plans'))
  look()
  assert.deepEqual(row(), ['F: Take Firecrest plans'])
  voyage.use('F')
  assert.equal(said.at(-1), 'Firecrest unlocked  ·  G at every pier')
  assert.deepEqual(log, ['wardrobe', 'saved found-volcano-island-plans'])
  assert.deepEqual([...voyage.taken].sort(), ['volcano-island/crown', 'volcano-island/plans'])
  assert.equal(kept.size, 2, 'and kept in the browser')
  // The crown is no longer to be tried on by somebody who went away and came back.
  stand(at('crown'))
  assert.equal(row(), undefined)
  stand(home)
  assert.deepEqual(row(), ['F: Sail now', 'H: Build a boat', 'G: Sail Firecrest', 'P: My builds'])
  assert.equal(voyage.use('G'), true)
  assert.equal(log.at(-1), 'launch')
})

test('a ship is shut in until its puzzle is solved, and then taken out with whoever took it at the wheel', () => {
  const { sim, game, voyage, land, log, stand, look, row } = abroad(),
    find = land.spec.finds!.find(f => f.berth)!,
    key = `${land.spec.id}/${find.id}`,
    berth = sim.berths.of(key)!
  stand(berth.gangway)
  look() // says that we have still to take it
  run(sim, 1)
  stand(berth.gangway)
  assert.ok(berth.ship, 'it lies there')
  assert.equal(row(), undefined, 'and is not offered')
  assert.equal(voyage.use('F'), true)
  assert.equal(said.at(-1), '(no)')
  ;(sim.terrain.solved as Set<string>).add(berth.after!)
  assert.deepEqual(row(), [`F: ${find.take}`])
  voyage.use('F')
  assert.deepEqual(log, ['take', `saved found-${land.spec.id}-${find.id}`])
  assert.ok(voyage.taken.has(key))
  run(sim, 0.1)
  look()
  assert.ok(game.driver.machine?.seat, 'at its wheel')
})
