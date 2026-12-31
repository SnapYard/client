// A build that stands on a floor until somebody takes it: an aircraft in its hangar, as a ship lies in her berth.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { boundsOf } from '../src/core/catalog.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import { apart, me, poses } from './dock.ts'
import { run } from './help.ts'

const read = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')),
  KEY = 'gull-rock/windhover',
  /** The apron's height: a flat of 12 plates. */
  FLOOR = 12 * PLATE,
  /** The middle of the apron, in the rock's own meters. */
  X = 0,
  Z = -24
/** Gull Rock with a level apron on its north side, and the Windhover standing on it with her nose to the south. */
function rock(change?: (d: Destination) => void) {
  const d = read('gull-rock.json') as Destination
  d.land.forms!.push({ shape: 'flat', name: 'apron', x: X, z: Z, rx: 13, rz: 11, blend: 3, plates: 12 })
  d.scatter!.clear!.push([X, Z, 15, 13])
  d.finds!.push({
    id: 'windhover',
    at: [X, FLOOR + 0.4, Z + 9],
    glow: '#ffd98a',
    take: 'Take the Windhover',
    guide: 'Apron',
    berth: { at: [X, Z], bow: 'south', floor: FLOOR },
    build: read('windhover.json'),
  })
  change?.(d)
  return d
}
function standing(d = rock()) {
  const sim = new Sim(RAPIER, new Terrain('island', [d])),
    o = sim.terrain.offshore.find(o => o.spec === d)!,
    at = (x: number, y: number, z: number) => new Vector3(o.x + x, y, o.z + z),
    spot = at(X, FLOOR, Z + 9)
  sim.berths.want(0, KEY, true)
  sim.terrain.ensure(spot.x, spot.z, 40)
  sim.character.teleport(spot)
  run(sim, 3)
  return { sim, at }
}
/** The lowest point of some pieces, by the boxes around them. */
const lowest = (sim: Sim, parts: readonly { def: Parameters<typeof boundsOf>[0]; links: unknown[] }[]) =>
  Math.min(...poses(sim, parts as never).map(({ pos, quat }, n) => pos.y + boundsOf(parts[n].def, quat).min.y))

test('the checker takes a berth with a floor, and says what is wrong with one', () => {
  const says = (change?: (d: Destination) => void) => {
    const d = rock(change),
      first = checkDestination(d)
    return (first.length ? first : surveyDestination(d)).join('; ')
  }
  const her = (d: Destination) => d.finds!.find(f => f.id === 'windhover')!
  assert.equal(says(), '')
  assert.match(
    says(d => (her(d).berth!.floor = FLOOR + 1)),
    /the floor under windhover is 1\.68 m high, and its berth says 2\.68 m: give it floor 1\.68 m/,
  )
  assert.match(
    says(d => (her(d).berth!.at = [X - 22, Z])),
    /the floor under windhover is .* m high|runs into the ground/,
  )
  assert.match(
    says(d => (her(d).build!.pieces = her(d).build!.pieces.filter(p => p[0] !== 'windhover-seat'))),
    /stands on a floor to be taken, so its build needs a seat/,
  )
  assert.match(
    says(d => (her(d).at = [X, FLOOR + 0.4, Z + 2])),
    /the find windhover is 0 m from Windhover: put it just clear of it, up to 8 m away/,
  )
  // Without a floor she would be a ship, and she is none.
  assert.match(
    says(d => delete her(d).berth!.floor),
    /needs a seat, a motor and floats or a hull/,
  )
})

test('she stands on the floor with her nose where the file says, and nothing moves her', () => {
  const { sim, at } = standing(),
    ship = sim.berths.of(KEY)!.ship!
  assert.equal(ship.length, 33, 'all of her but the jack')
  assert.equal(sim.build.parts.size, 0, 'she is not among the builds of the world')
  assert.equal(sim.vehicles.machines.length, 0, 'and nobody can fly her yet')
  const start = poses(sim, ship),
    seat = ship.find(p => p.def.seat)!,
    fore = new Vector3(0, 0, -1).applyQuaternion(sim.build.worldPose(seat.links[0]).quat),
    gap = lowest(sim, ship) - FLOOR
  assert.ok(fore.z > 0.999, 'nose to the south')
  assert.ok(gap > 0 && gap < 0.03, `she stands ${gap.toFixed(3)} m over the floor`)
  const mid = start.reduce((m, p) => m.add(p.pos), new Vector3()).divideScalar(start.length),
    middle = at(X, 0, Z)
  assert.ok(Math.hypot(mid.x - middle.x, mid.z - middle.z) < 2.5, 'in the middle of her stand')
  // Somebody runs at her nose for a while.
  sim.input.z = -1
  sim.input.run = true
  run(sim, 4)
  sim.input.z = 0
  const [m, d] = apart(start, poses(sim, ship))
  assert.ok(m < 1e-4 && d < 1e-3, `she moved ${m} m and ${d} degrees`)
  assert.ok(sim.character.pos.z > middle.z + 4, 'and nobody runs through her')
})

test('taken, she is a build like any other in the very same place, and settles on her skids', () => {
  const { sim, at } = standing(),
    before = poses(sim, sim.berths.of(KEY)!.ship!)
  // From afar she cannot be had.
  sim.character.teleport(at(X + 12, FLOOR + 0.2, Z + 9))
  assert.equal(act(sim, me(sim), { do: 'take', find: KEY }).why, 'Stand at the gangway')
  sim.character.teleport(at(X, FLOOR + 0.2, Z + 9))
  const done = act(sim, me(sim), { do: 'take', find: KEY })
  assert.equal(done.why, '')
  const parts = done.parts!
  assert.equal(parts.length, 33)
  assert.equal(sim.berths.of(KEY)!.ship, null, 'the stand is empty')
  assert.ok(!sim.terrain.berthed.has(KEY))
  assert.deepEqual(
    apart(before, poses(sim, parts)).map(n => +n.toFixed(4)),
    [0, 0],
    'she is where she stood',
  )
  sim.character.sit(parts.find(p => p.def.seat)!)
  run(sim, 4)
  const [m, d] = apart(before, poses(sim, parts)),
    gap = lowest(sim, parts) - FLOOR
  console.log(
    `  taken, she settles by ${m.toFixed(3)} m and ${d.toFixed(2)} degrees, ${gap.toFixed(3)} m over the floor`,
  )
  assert.ok(m < 0.08 && d < 1.5, 'she only settles')
  assert.ok(gap > -0.02 && gap < 0.03, 'on the floor, and not in it')
  const [machine] = sim.vehicles.machines
  assert.equal(machine.parts.size, 33, 'whole, and hers to fly')
  // Nobody else finds another before she has left, and then one stands there again for whoever has still to take one.
  assert.equal(act(sim, me(sim), { do: 'take', find: KEY }).why, 'That can’t be done from here')
})

test('she is offered to whoever stands at her, by her wing or her tail as well as at her mark', () => {
  const { sim, at } = standing(),
    { berths } = sim,
    b = berths.of(KEY)!,
    offered = (x: number, z: number, y = FLOOR + 0.2) => {
      const p = at(X + x, y, Z + z)
      return [berths.offered(KEY, p, false), berths.offered(KEY, p, true), berths.reached(b, p, true)]
    }
  assert.equal(berths.offered('gull-rock/feather', at(X, FLOOR, Z), true), undefined, 'a find without a berth has none')
  assert.deepEqual(offered(0, 9), [true, true, true], 'at her mark, before her nose')
  // Off her wing tip, behind her tail and against her side by the cockpit: nowhere near the mark.
  for (const [x, z] of [
    [9, 0],
    [-9, 1],
    [0, -8],
    [2.5, 3],
  ])
    assert.deepEqual(offered(x, z), [false, true, true], `at ${[x, z]}`)
  assert.deepEqual(offered(12.5, 0), [false, false, true], 'a stride further, only with room for lag')
  assert.deepEqual(offered(14, 9), [false, false, false], 'from afar')
  assert.deepEqual(offered(9, 0, FLOOR + 9), [false, false, false], 'from high above her')
  // What the host allows is what was offered: she is taken from beside her wing, and whoever took her is seated.
  sim.character.teleport(at(X + 9, FLOOR + 0.2, Z))
  const done = act(sim, me(sim), { do: 'take', find: KEY })
  assert.equal(done.why, '')
  assert.equal(done.parts!.length, 33)
  assert.equal(berths.offered(KEY, at(X + 9, FLOOR + 0.2, Z), true), false, 'and her stand is empty')
})

test('once she has gone another stands there for whoever has still to take one, built up before their eyes', () => {
  const { sim, at } = standing()
  sim.character.teleport(at(X, FLOOR + 0.2, Z + 9))
  assert.equal(act(sim, me(sim), { do: 'take', find: KEY }).why, '')
  // While she stands there herself nothing is put on top of her.
  sim.berths.want(0, KEY, true)
  run(sim, 16)
  assert.equal(sim.berths.of(KEY)!.ship, null, 'the stand is taken up by the one that was taken')
  assert.equal(sim.build.parts.size, 33)
  // She is flown away, and somebody who has none waits where she stood.
  sim.build.clear()
  let seen = 0
  sim.berths.arrived = ship => (seen = ship.length)
  run(sim, 10)
  assert.equal(sim.berths.of(KEY)!.ship, null, 'not at once, before the eyes of whoever is there')
  run(sim, 5)
  assert.equal(sim.berths.of(KEY)!.ship?.length, 33, 'another stands there')
  assert.equal(seen, 33, 'and is seen to arrive')
  assert.equal(sim.build.parts.size, 0)
  // A reload keeps it so: what the island remembers says that she is there.
  assert.ok(sim.terrain.berthed.has(KEY))
})
