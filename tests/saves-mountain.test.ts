// Worlds from before the mountain stood in the sea off Green Isle: whoever or whatever was left where it is now starts beside its pier.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import type { Part, SaveData } from '../src/core/build.ts'
import { ashoreFrom } from '../src/core/from-the-rock.ts'
import { boatKit } from '../src/core/boatyard.ts'
import { HOME } from '../src/core/island.ts'
import { Plan } from '../src/core/kit.ts'
import { dock, quay, rocks } from '../src/core/sanctuary.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Place } from '../src/game/store.ts'
import { STEP } from '../src/core/units.ts'
import { nothingLost, stands } from './nothing-lost.ts'
import RAPIER from './physics.ts'
import { game, kept, page } from './saves-page.ts'

const { store, visit } = await game(),
  site = HOME.sanctuary!,
  [X, Z] = site.at,
  pier = quay(site),
  /** Green Isle as it was: the same land and sea, and no mountain. */
  before = () => new Sim(RAPIER, new Terrain({ ...HOME, sanctuary: undefined }))
type Spot = [x: number, y: number, z: number]
/** Puts a boat down, on its jack or off it. */
function boat(sim: Sim, [x, y, z]: Spot, jacked = false): Part {
  sim.terrain.ensure(x, z, 20)
  const parts = sim.build.stamp(new Plan(boatKit(sim, 'launch')!, 0), new Vector3(x, y, z)),
    seat = parts.find(p => p.def.seat)!
  if (!jacked) sim.build.release(seat.links[0])
  return seat
}
const run = (sim: Sim, seconds: number) => {
    for (let i = 0; i < seconds / STEP; i++) sim.step()
  },
  at = (sim: Sim, id: number) => sim.build.worldPose(sim.build.parts.get(id)!.links[0]).pos,
  copy = <T>(o: T): T => JSON.parse(JSON.stringify(o)),
  place = (sim: Sim, more: Partial<Place> = {}): Place =>
    copy({
      build: sim.build.save(),
      at: sim.character.pos.toArray(),
      yaw: 1,
      stocked: sim.terrain.offshore.map(o => o.spec.id),
      ...more,
    }),
  apart = (a: Vector3, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
/** Nothing is missing or altered but where it is: each piece went as far as the first of its build. */
function samePieces(was: SaveData, now: SaveData, ids: Iterable<number>, by: Vector3) {
  const back = copy(now),
    mine = new Set(ids),
    from = stands(was),
    to = stands(now)
  for (const id of mine)
    assert.ok(to.get(id)!.at.distanceTo(from.get(id)!.at.clone().add(by)) < 1e-3, `${id} went with the others`)
  // Taken back by as much, it is the old save again.
  const groups = new Set(back.parts.filter(p => mine.has(p.id)).flatMap(p => p.groups))
  for (const g of groups) back.groups[g].t = new Vector3(...back.groups[g].t).sub(by).toArray()
  nothingLost(was, back)
}
/** How many builds of the player's it has come to. Broken ones are more. */
const pieces = (sim: Sim) => {
  const seen = new Set<object>()
  let n = 0
  for (const p of sim.build.parts.values()) {
    // Those of a destination's puzzles are the game's own.
    if (p.kept || seen.has(p)) continue
    n++
    for (const l of sim.build.mechanism(p.links[0])) seen.add(l.part)
  }
  return n
}

const PLACES: [string, Spot][] = [
  ['in the middle, on the water', [X, 0, Z]],
  ['at its foot', [470, 0, 0]],
  ['where the pier is', [466, 0, pier.z]],
  ['in the air, inside the rock', [X, 15, Z]],
]
for (const [name, spot] of PLACES)
  test(`a boat that was left ${name} lies whole on the water beside the pier, with all else where it was`, () => {
    const old = before(),
      far = boat(old, [400, 0, -100]),
      seat = boat(old, spot)
    if (spot[1] < 1) run(old, 2)
    old.character.teleport(new Vector3(0, 4, 9))
    const was = place(old),
      kept = copy(was),
      { sim } = visit('island', was)
    assert.deepEqual(was, kept, 'the save itself is not touched by loading it')
    const now = sim.build.save(),
      by = at(sim, seat.id).clone().sub(at(old, seat.id))
    assert.ok(by.length() > 5)
    assert.ok(Math.abs(by.y) < 1e-6)
    const mine = new Set([...old.build.mechanism(seat.links[0])].map(l => l.part.id))
    samePieces(was.build!, now, mine, by)
    assert.ok(at(sim, far.id).distanceTo(at(old, far.id)) < 1e-3, 'the other one stays')
    run(sim, 8)
    assert.equal(pieces(sim), 2, 'nothing broke')
    assert.ok(apart(at(sim, seat.id), pier) < 25 && at(sim, seat.id).x < pier.x, 'within sight of the pier')
    assert.ok(Math.abs(at(sim, seat.id).y) < 1.5, 'and afloat')
  })

test('what is saved then loads in the build from before just the same', () => {
  const old = before(),
    seat = boat(old, [X, 0, Z])
  run(old, 2)
  const { sim, game: g } = visit('island', place(old, { seat: seat.id }))
  assert.ok(g.save())
  const saved = store.read().places!.island
  assert.deepEqual(Object.keys(saved.build!).sort(), Object.keys(old.build.save()).sort())
  const back = before()
  back.build.load(copy(saved.build!))
  nothingLost(copy(sim.build.save()), copy(back.build.save()))
  run(back, 2)
  assert.equal(pieces(back), 1)
})

test('who sat in the boat still sits in it, and who stood on its deck still does', () => {
  const old = before(),
    seat = boat(old, [X, 0, Z])
  run(old, 2)
  const pos = at(old, seat.id),
    sat = visit('island', place(old, { at: pos.toArray(), seat: seat.id }))
  assert.equal((sat.driver.machine?.seat as Part | undefined)?.id, seat.id)
  // Saves from the first days say only where somebody was.
  const early = visit('island', place(old, { at: pos.toArray() }))
  assert.equal((early.driver.machine?.seat as Part | undefined)?.id, seat.id)
  const stood = visit('island', place(old, { at: [pos.x, pos.y + 0.6, pos.z + 1.2] })),
    by = at(stood.sim, seat.id).clone().sub(pos)
  assert.ok(stood.sim.character.pos.distanceTo(new Vector3(pos.x, pos.y + 0.6, pos.z + 1.2).add(by)) < 1e-3)
})

test('a player who was anywhere in the rock starts on the pier, and can walk', () => {
  const old = before()
  boat(old, [300, 0, 0])
  const was = place(old)
  for (const p of [
    [X, -1, Z],
    [X, 15, Z],
    [480, -1, 0],
    [540, 26, 0],
    [pier.x + 4, pier.y - 0.4, pier.z],
  ] as Spot[]) {
    const { sim } = visit('island', { ...was, at: p })
    assert.ok(dock(site, sim.character.pos).onDeck, `${p}: at ${sim.character.pos.toArray()}`)
    const from = sim.character.pos.clone()
    run(sim, 0.5)
    sim.input.x = -1
    run(sim, 1)
    assert.ok(apart(sim.character.pos, from) > 2, `${p}: not held fast`)
  }
})

test('no place in the whole of the mountain holds a player fast', () => {
  const old = before()
  boat(old, [300, 0, 0])
  const { sim } = visit('island', place(old))
  {
    const body = new RAPIER.Capsule(0.5, 0.2)
    for (const y of [-5, -1, 3, 12, 24, 27, 40])
      for (let x = 456; x < 596; x += 3.1)
        for (let z = -50; z < 80; z += 3.1) {
          const p = ashoreFrom(sim, new Vector3(x, y, z))
          for (const r of rocks(site))
            if (
              Math.abs(p.x - r.x) < r.w / 2 + 1 &&
              Math.abs(p.z - r.z) < r.d / 2 + 1 &&
              Math.abs(p.y + 0.9 - r.y) < r.h / 2 + 1
            )
              assert.ok(
                !new RAPIER.Cuboid(r.w / 2, r.h / 2, r.d / 2).intersectsShape(r, { x: 0, y: 0, z: 0, w: 1 }, body, { x: p.x, y: p.y + 0.9, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }), // prettier-ignore
                `${[x, y, z]}`,
              )
        }
  }
})

test('a boat left up on its jack out there moves as it is, in whole studs, and still comes off the jack', () => {
  const old = before(),
    seat = boat(old, [X, 0, Z], true),
    was = place(old, { at: [0, 4, 9] })
  assert.ok(seat.links[0].group.fixed)
  const { sim } = visit('island', was),
    by = at(sim, seat.id).clone().sub(at(old, seat.id)),
    here = stands(copy(sim.build.save()))
  assert.ok(by.length() > 5)
  for (const [id, p] of stands(was.build!)) assert.ok(here.get(id)!.at.distanceTo(p.at.clone().add(by)) < 1e-3)
  const now = sim.build.parts.get(seat.id)!
  assert.ok(now.links[0].group.fixed && sim.build.onGrid(now.links[0].group), 'on the grid as before')
  assert.ok(sim.build.release(now.links[0]))
  run(sim, 5)
  assert.ok(Math.abs(at(sim, seat.id).y) < 1.5, 'it floats')
})

test('several left there get a place each, and what lay on a deck lies there still', () => {
  const old = before(),
    seats = [-24, 0, 24].map(dz => boat(old, [X, 0, Z + dz]))
  run(old, 2)
  const on = at(old, seats[1].id),
    brick = old.build.toss('brick-2x4', 1, new Vector3(on.x, on.y + 2.6, on.z + 1), new Vector3())!
  assert.ok(brick)
  const { sim } = visit('island', place(old, { at: [0, 4, 9] })),
    ways = seats.map(s => at(sim, s.id).clone().sub(at(old, s.id)))
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < i; j++) assert.ok(at(sim, seats[i].id).distanceTo(at(sim, seats[j].id)) > 5)
  const loose = [...old.build.parts.values()].find(p => p.def.id === 'brick-2x4' && p.links[0].group.links.size === 1)!
  assert.ok(at(sim, loose.id).clone().sub(at(old, loose.id)).distanceTo(ways[1]) < 1e-3)
  run(sim, 6)
  assert.equal(pieces(sim), 4)
})

test('what a player of today leaves at the mountain stays there: at the pier, against the rock and on top', () => {
  const now = new Sim(RAPIER, new Terrain('island')),
    berth = boat(now, [pier.x + 4.48, 0, pier.z + pier.width / 2 + 3.73]),
    top = boat(now, [X, 29, Z])
  run(now, 6)
  for (const p of [now.character]) p.teleport(new Vector3(pier.x + 6, pier.y + 0.06, pier.z))
  const was = place(now)
  page.said.length = 0
  const { sim } = visit('island', was)
  for (const s of [berth, top]) assert.ok(at(sim, s.id).distanceTo(at(now, s.id)) < 1e-3)
  assert.ok(sim.character.pos.distanceTo(now.character.pos) < 1e-3)
  assert.deepEqual(page.said, [])
  kept.clear()
})

test('a friend who arrives while the owner is at the gate stands on the pier, not in the rock or on the bottom of the sea', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  for (const along of [1, 6, pier.length - 2.85])
    for (const side of [-3, 0, 3]) {
      const p = sim.clearing(new Vector3(pier.x + along, pier.y, pier.z + side))
      assert.ok(dock(site, p).onDeck, `${along}, ${side}: ${p.toArray()}`)
      assert.equal(dock(site, p).threshold, false)
    }
})
