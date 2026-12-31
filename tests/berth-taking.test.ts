// Taking the Emberkeel out of the forge’s dock, and where the next one comes.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { BOAT_PIECES, foundBoat, freeBerth, inBerth, launch } from '../src/core/boatyard.ts'
import type { Part } from '../src/core/build.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { stock } from '../src/core/pit.ts'
import { wallOf } from '../src/core/puzzles.ts'
import { boardTop, middleOf } from '../src/core/puzzles/board.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { PIECES, tooMany } from '../src/net/budget.ts'
import {
  apart,
  at,
  deg,
  docked,
  floor,
  gangway,
  go,
  KEY,
  me,
  PIECES_OF_HER,
  poses,
  ship,
  SOLVED,
  TAKE,
  take,
  touching,
  UP,
  volcano,
} from './dock.ts'
import { drive, run } from './help.ts'

test('she cannot be taken before the floor is solved, from afar, from a seat, or twice', () => {
  const sim = docked(false),
    // In the water off her stern, away from the gangway.
    astern = at(sim, 38, 1.6, -4),
    offered = () => [sim.berths.offered(KEY, gangway(sim), true), sim.berths.offered(KEY, astern, true)]
  assert.match(act(sim, me(sim), TAKE).why, /locked in/)
  assert.equal(sim.build.parts.size, 0)
  // Shut in, only her mark knows of her. Free to go, she is there for whoever is beside her too.
  assert.deepEqual(offered(), [true, false])
  sim.terrain.solve([SOLVED], true)
  assert.deepEqual(offered(), [true, true])
  const far = { ...me(sim), pos: at(sim, 66, 1.6, -6) }
  assert.equal(act(sim, far, TAKE).why, 'Stand at the gangway')
  assert.notEqual(act(sim, me(sim), { do: 'take', find: 'volcano-island/plans' }).why, '')
  for (const find of [undefined, null, 7, {}, '__proto__'])
    assert.notEqual(act(sim, me(sim), { do: 'take', find } as unknown as Act).why, '')
  const { seat } = take(sim)
  assert.notEqual(act(sim, me(sim), TAKE).why, '', 'from a seat')
  sim.character.stand()
  sim.character.teleport(gangway(sim))
  assert.match(act(sim, me(sim), TAKE).why, /taking it out/)
  assert.ok(sim.build.parts.has(seat.id))
})

test('taken, the real ship floats in the very place and pose of the one that lay there', () => {
  const sim = docked(),
    lying = ship(sim)!,
    // A moment later than she is taken, she would have been here.
    before = poses(sim, lying)
  sim.step()
  const next = poses(sim, lying),
    [stepM] = apart(before, next),
    { seat, parts } = take(sim),
    now = poses(sim, parts)
  const [m, d] = apart(next, now)
  console.log(
    `  the jump: ${(m * 1000).toFixed(4)} mm and ${d.toFixed(4)} degrees; a step of the waves is ${(stepM * 1000).toFixed(2)} mm`,
  )
  assert.ok(m < 1e-4 && d < 0.05, 'not a hair out of place')
  assert.ok(!ship(sim))
  assert.equal(sim.berths.build.groups.size, 0, 'nothing is left of the other')
  assert.equal(sim.berths.build.byCollider.size, 0)
  assert.equal(sim.terrain.sealed.size, 0)
  assert.equal(sim.build.parts.size, PIECES_OF_HER, 'and no jack')
  // From there on she floats as the other would have: the twin of this world, where nobody took her, says how.
  const twin = docked()
  twin.step()
  let differs = 0,
    lean = 0
  run(sim, 6, t => {
    twin.step()
    if (t < 1) differs = Math.max(differs, apart(poses(sim, parts), poses(twin, ship(twin)!))[0])
    const { quat } = sim.build.worldPose(parts[0].links[0])
    lean = Math.max(lean, UP.clone().applyQuaternion(quat).angleTo(UP) * deg)
  })
  console.log(
    `  a second later she is ${(differs * 100).toFixed(1)} cm from where the other lies, and leans ${lean.toFixed(2)} degrees at most in six`,
  )
  assert.ok(differs < 0.08 && lean < 2.5)
  assert.equal(sim.character.seat, seat)
  const machine = sim.vehicles.machineOf(seat)!
  assert.equal(machine.parts.size, PIECES_OF_HER)
  assert.ok(machine.marine.some(p => p.def.marine === 'motor'))
})

/** Pours the whole floor with a player's own clicks. */
function pour(sim: Sim) {
  const o = sim.terrain.offshore.find(o => o.spec === volcano)!,
    wall = wallOf(floor, o.x, o.z),
    path = floor.solution.join('')
  ;[...floor.stones.join('')].forEach((c, n) => {
    if (c !== '.') return
    const [i, j] = middleOf(floor, n)
    assert.ok(
      sim.build.place(
        'tile-4x4',
        colorIndex(floor.key[path[n]]),
        { pos: wall.spot(i, j, boardTop(floor) * PLATE), quat: wall.quat.clone() },
        null,
      ),
    )
  })
}

test('the floor is poured, the gate sinks, she is taken and sails out through the hall and the arch without touching anything', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  stock(sim)
  sim.berths.want(0, KEY, true)
  go(sim, 66, 1.7, -8)
  run(sim, 1)
  const gate = sim.terrain.doors.find(d => d.key === 'volcano-island/sluice')!
  assert.ok(gate.open < 0.01)
  assert.equal(ship(sim)?.length, PIECES_OF_HER, 'she lies there behind the gate already')
  pour(sim)
  run(sim, BURST + gate.seconds + 1)
  assert.ok(sim.terrain.solved.has(SOLVED) && gate.open === 1)
  // Straight along the quay, through the opening and onto the stage, which is open toward the hall: as somebody goes who has never been here.
  const c = sim.character,
    goal = gangway(sim)
  go(sim, 63.5, 1.7, -6.2)
  let walked = 0
  run(sim, 10, t => {
    const dx = goal.x - c.pos.x,
      dz = goal.z - c.pos.z,
      far = Math.hypot(dx, dz)
    sim.input.x = far > 0.4 ? dx / far : 0
    sim.input.z = far > 0.4 ? dz / far : 0
    if (far > 0.4) walked = t
  })
  sim.input.x = sim.input.z = 0
  console.log(`  from the casting floor to the gangway on foot: ${walked.toFixed(1)} s`)
  assert.ok(Math.hypot(goal.x - c.pos.x, goal.z - c.pos.z) < 0.6, 'the ledge leads to the gangway')
  const others = new Set(sim.build.parts.keys()),
    { seat, parts } = take(sim),
    helm = drive(sim, seat)
  const lost: string[] = []
  sim.build.listeners.push(e => e.type === 'break' && lost.push(e.part.def.id))
  let touched = 0,
    aside = 0,
    out = 0
  const link = seat.links[0]
  run(sim, 40, t => {
    const { pos, quat } = sim.build.worldPose(link),
      x = pos.x - at(sim, 0, 0, 0).x,
      z = pos.z - at(sim, 0, 0, 3.5).z,
      f = new Vector3(0, 0, -1).applyQuaternion(quat),
      yaw = Math.atan2(f.z, f.x)
    if (x < 125) {
      touched += touching(sim, parts).length
      aside = Math.max(aside, Math.abs(z))
    } else out ||= t
    const want = Math.max(-0.2, Math.min(0.2, -z * 0.08)),
      e = want - yaw - link.group.body.angvel().y * -1.1
    helm.throttle = sim.vehicles.machineOf(seat)!.speed < 5 ? 1 : 0
    helm.steer = Math.abs(e) > 0.03 ? Math.sign(e) : 0
  })
  console.log(
    `  out past the arch after ${out.toFixed(1)} s, ${aside.toFixed(2)} m off the axis at most, ${touched} touches`,
  )
  assert.ok(out > 0 && touched === 0 && aside < 1)
  assert.deepEqual(lost, [])
  for (const id of others) assert.ok(sim.build.parts.has(id), 'and the floor is as it was left')
})

test('the next one is built up before a friend who waits for it, and never on a swimmer', () => {
  const sim = docked()
  let built: readonly Part[] = [],
    kept = 0
  sim.berths.arrived = s => (built = s)
  sim.build.listeners.push(e => {
    if (e.type === 'stamp') kept += +sim.berths.handedOver(e.parts)
  })
  const { seat } = take(sim)
  assert.equal(kept, 1, 'what is taken lay there already, so it is not put down again for the eye')
  assert.equal(built.length, 0, 'she lay there when they came')
  drive(sim, seat).throttle = 1
  run(sim, 9)
  sim.build.clear()
  // Our own figure stands for the friend, who has still to take one, and swims just where she would lie.
  sim.berths.want(0, KEY, true)
  go(sim, 50, 0, 3.5)
  run(sim, 16)
  assert.equal(ship(sim), null, 'not on top of somebody in the water')
  go(sim, 49.9, 1.6, -6.2)
  run(sim, 14)
  assert.equal(built.length, PIECES_OF_HER, 'then she comes, and whoever draws her is told')
  assert.equal(built, ship(sim))
})

test('afterwards every pier launches her, afloat over deep enough water, and she sails off', () => {
  const HER = foundBoat('volcano-island', 'emberkeel')
  for (const which of [0, 1])
    for (const port of [false, true]) {
      const sim = new Sim(RAPIER, new Terrain('island')),
        pier = sim.terrain.piers[which]
      sim.terrain.ensure(pier.x, pier.z, 50)
      sim.character.teleport(new Vector3(pier.x - pier.out, pier.y + 0.1, pier.z))
      run(sim, 0.5)
      const done = launch(sim, sim.character.pos, HER, port)
      assert.equal(done.why, '', `${pier.name}, ${port}`)
      const parts = done.parts!,
        seat = parts.find(p => p.def.seat)!
      assert.equal(inBerth(sim, pier, port)?.seat, seat)
      assert.equal(freeBerth(sim, pier), !port, 'the other side is free')
      sim.character.sit(seat)
      let touched = 0
      run(sim, 4, () => (touched += touching(sim, parts).length))
      const x = sim.build.worldPose(seat.links[0]).pos.x
      drive(sim, seat).throttle = 1
      run(sim, 8, () => (touched += touching(sim, parts).length))
      const went = (sim.build.worldPose(seat.links[0]).pos.x - x) * pier.out
      console.log(`  ${pier.name}, ${port ? 'port' : 'starboard'}: ${touched} touches, ${went.toFixed(0)} m out in 8 s`)
      assert.ok(touched === 0 && went > 30)
      assert.equal(sim.vehicles.machineOf(seat)!.parts.size, PIECES_OF_HER)
    }
})

test('with a boat out already she can be taken all the same, and one in the basin keeps a second from coming back', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    pier = sim.terrain.piers[1]
  sim.terrain.solve([SOLVED], true)
  sim.terrain.ensure(pier.x, pier.z, 40)
  const first = launch(sim, new Vector3(pier.x, pier.y + 0.1, pier.z), foundBoat('volcano-island', 'plans'))
  assert.equal(first.why, '')
  sim.berths.want(0, KEY, true)
  go(sim, 49.9, 1.6, -6.2)
  run(sim, 1)
  const { seat } = take(sim)
  assert.ok(
    first.parts!.every(p => sim.build.parts.has(p.id)),
    'the first boat stays where it was',
  )
  // A friend who has still to take one comes: she has to be out of the way first.
  sim.berths.want(0, KEY, true)
  run(sim, 16)
  assert.equal(sim.terrain.berthed.size, 0, 'the basin is taken')
  drive(sim, seat).throttle = 1
  run(sim, 14)
  Object.assign(sim.vehicles.machineOf(seat)!.controls, IDLE)
  sim.character.stand()
  go(sim, 49.9, 1.6, -6.2)
  run(sim, 1)
  assert.equal(ship(sim)?.length, PIECES_OF_HER, 'then another lies there')
  assert.equal(act(sim, me(sim), TAKE).why, '')
})

test('she counts toward the most pieces an island takes when a friend asks', () => {
  assert.match(tooMany(TAKE, PIECES - 10), /pieces is the most/)
  assert.equal(tooMany(TAKE, PIECES - BOAT_PIECES), '')
})
