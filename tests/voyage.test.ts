import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { BOAT_PIECES, boatKit, foundBoat, freeBerth, inBerth, launch, mooring, restAt } from '../src/core/boatyard.ts'
import { def } from '../src/core/catalog.ts'
import { facing } from '../src/core/facing.ts'
import { isKit, suggest } from '../src/core/kit.ts'
import { stock } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { placer } from '../src/core/starter.ts'
import { HALF, Terrain } from '../src/core/terrain.ts'
import { slip, type Pier } from '../src/core/terrain/offshore.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { waterHeight } from '../src/core/water.ts'
import { PIECES, tooMany } from '../src/net/budget.ts'
import { drive, only, run, upright } from './help.ts'

await RAPIER.init()
// This file is about Volcano Island and the sea around it.
only('volcano-island')
const deck = (p: Pier) => new Vector3(p.x, p.y, p.z)
/** Volcano Island as its file makes it: the land, both piers, and what is there to find. */
const voyage = (s: Sim) => {
  const v = s.terrain.offshore[0],
    finds = v.spec.finds!,
    level = (form: string) => {
      const f = v.spec.land.forms.find(f => f.name === form)!
      return ('plates' in f ? f.plates : 0) * PLATE
    }
  return {
    v,
    home: s.terrain.piers[0],
    dock: v.pier!,
    level,
    crown: v.spot(finds.find(f => f.id === 'crown')!),
    plans: v.spot(finds.find(f => f.id === 'plans')!),
  }
}
const FIRECREST = foundBoat('volcano-island', 'plans')

test('the offshore runway has a walkable collision mesh, working studs and a workshop in the same simulation', () => {
  const s = new Sim(RAPIER),
    t = s.terrain,
    { v, home, dock, level, crown: c, plans: w } = voyage(s)
  const x = v.x - 62.3,
    z = v.z + 8.4,
    apron = level('strip')
  assert(x > HALF)
  assert.equal(t.heightAt(x, z), apron)
  assert(t.hasStud(x + STUD / 2, apron, z + STUD / 2))
  assert(!t.hasStud(x, apron, z))
  assert(t.heightAt((home.x + dock.x) * 0.5, (home.z + dock.z) * 0.5) < -4)
  assert(v.color.includes(v.surfaces.indexOf('fire')) && v.color.includes(v.surfaces.indexOf('lava')))
  assert.equal(t.heightAt(c.x, c.z), level('cave'))
  assert.equal(t.heightAt(w.x, w.z), level('reef'))
  const up = ['volcano-island', 'volcano-island/casting-floor']
  assert.deepEqual(stock(s), up)
  const stocked = s.build.parts.size
  // A save that names only the island has its floor standing, and now names that too.
  assert.deepEqual(stock(s, ['volcano-island']), up)
  assert.equal(s.build.parts.size, stocked, 'put up once')
  const parts = [...s.build.parts.values()]
  assert(parts.some(p => p.def.workshop))
  assert(parts.some(p => p.def.id === 'engine-v8' && p.links[0].pos.z > w.z))
  s.character.teleport(new Vector3(x, 9, z))
  run(s, 1.7)
  assert(Math.abs(s.character.pos.y - apron) < 0.15)
  const brick = s.build.place(
    'brick-2x4',
    0,
    { pos: new Vector3(x + STUD * 6, apron, z), quat: new Quaternion() },
    null,
    'ground',
  )!
  assert(brick.links[0].group.fixed && brick.ground > 0)
  const dry = new Terrain('desert', [])
  assert.deepEqual([dry.offshore.length, dry.piers.length, dry.crossing], [0, 0, null])
})

test('both discoveries are reachable from Cinder Pier without flying or jumping', () => {
  const s = new Sim(RAPIER),
    { v, dock, crown: cave, plans: wreck } = voyage(s),
    c = s.character
  stock(s)
  c.teleport(deck(dock).add(new Vector3(1.2, 0.2, 0)))
  run(s, 0.42)
  const walk = (x: number, z: number) => {
    const { input } = s
    input.run = true
    for (let i = 0; i < 120 * 18; i++) {
      const d = Math.hypot(x - c.pos.x, z - c.pos.z)
      if (d < 0.47) return
      input.x = (x - c.pos.x) / d
      input.z = (z - c.pos.z) / d
      s.step()
    }
    assert.fail('Blocked before ' + [x, z] + ' at ' + c.pos.toArray())
  }
  const runway = v.x - 62.3
  walk(runway, dock.z)
  walk(runway, cave.z)
  walk(cave.x, cave.z)
  assert(Math.abs(c.pos.y - cave.y) < 1)
  walk(runway, cave.z)
  walk(runway, v.z + 45)
  walk(runway, wreck.z + 3.15)
  walk(wreck.x, wreck.z + 3.15)
  walk(wreck.x, wreck.z)
  assert(Math.abs(c.pos.y - wreck.y) < 1)
})

test('only a visitor at the pier can launch, and two players can use separate berths in one tick', () => {
  const s = new Sim(RAPIER),
    p = voyage(s).home
  const visitor = { id: 7, pos: new Vector3(), seat: null }
  const request = { do: 'launch', boat: 'launch' } as const
  assert(act(s, visitor, request).why)
  visitor.pos.copy(deck(p))
  assert(act(s, visitor, { ...request, boat: 'bad' }).why)
  assert(act(s, visitor, { ...request, boat: 'volcano-island/crown' }).why, 'an outfit is no boat')
  assert(act(s, visitor, { ...request, port: 2 as unknown as boolean }).why)
  assert.equal(s.build.parts.size, 0)
  assert.equal(act(s, visitor, request).why, '')
  const n = s.build.parts.size
  assert(n > 6)
  assert(act(s, visitor, request).why)
  assert.equal(s.build.parts.size, n)
  assert.equal(freeBerth(s, p), true)
  assert.equal(act(s, { ...visitor, id: 8 }, { ...request, port: true }).why, '')
  assert.equal(freeBerth(s, p), undefined)
  assert.notEqual(inBerth(s, p), inBerth(s, p, true))
  run(s, 2)
  assert.equal(s.build.parts.size, n * 2)
})

test('a customized boat can be packed, turned to face out of the other pier, placed and relaunched after loading', () => {
  const s = new Sim(RAPIER),
    v = voyage(s)
  const made = launch(s, deck(v.home), 'raft')
  assert.equal(made.why, '')
  const seat = made.parts!.find(p => p.def.seat)!,
    l = seat.links[0]
  assert(s.build.jacksOf(l).length)
  const plate = made.parts!.find(p => p.def.id === 'boat-deck')!
  const extra = s.build.place(
    'brick-2x4',
    0,
    { pos: plate.links[0].pos.clone().add(new Vector3(-STUD * 4, 0.14, 0)), quat: new Quaternion() },
    null,
    plate.links[0],
  )
  assert(extra)
  const kit = s.build.pack(l)!
  assert.equal(kit.parts.length, made.parts!.length + 1)
  assert.equal(suggest(kit, []), 'Boat')
  assert(isKit({ ...kit, id: 'test', name: 'Boat', at: 0 }))
  const { plan, base } = mooring(v.dock, kit)
  assert.equal(base.y, restAt(s, plan, base.x, base.z).y)
  assert.equal(s.build.blocked(plan, base), false)
  const copy = s.build.stamp(plan, base).find(p => p.def.seat)!
  const dir = new Vector3(0, 0, -1).applyQuaternion(s.build.worldPose(copy.links[0]).quat)
  assert(dir.x < -0.998, 'bow points out to sea')
  assert(s.build.release(copy.links[0]))
  run(s, 1)
  const restored = new Sim(RAPIER)
  restored.build.load(JSON.parse(JSON.stringify(s.build.save())))
  const saved = restored.build.parts.get(copy.id)!
  assert(saved)
  assert(restored.build.jacksOf(restored.build.parts.get(seat.id)!.links[0]).length)
  assert(!restored.build.jacksOf(saved.links[0]).length)
  drive(restored, saved).throttle = 1
  run(restored, 3)
  assert(restored.build.worldPose(saved.links[0]).pos.x < v.dock.x - 11)
})

test('deck fittings follow the helm at both piers until the builder turns one', () => {
  const s = new Sim(RAPIER)
  for (const p of s.terrain.piers) {
    const made = launch(s, deck(p), 'raft').parts!
    const base = made.find(q => q.def.id === 'boat-deck')!.links[0]
    for (const d of [
      'boat-bow',
      'boat-screen',
      'boat-rail',
      'boat-arch',
      'outboard',
      'rudder',
      'pontoon-2x8',
      'seat',
    ]) {
      const q = facing(def(d), base, s.build)!
      const dir = new Vector3(0, 0, -1).applyQuaternion(q)
      assert(dir.x * p.out > 0.99, d + ' points out to sea')
    }
  }
})

test('engines need water, floats provide lift and removing the outboard takes the power away', () => {
  const s = new Sim(RAPIER),
    p = voyage(s).home
  const kit = boatKit(s, 'raft')!,
    { plan, base } = mooring(p, kit)
  base.y += 31
  const made = s.build.stamp(plan, base),
    seat = made.find(p => p.def.seat)!
  s.build.release(seat.links[0])
  drive(s, seat).throttle = 1
  run(s, 0.41)
  assert(Math.abs(s.build.worldPose(seat.links[0]).pos.x - base.x) < 0.04)
  const t = new Sim(RAPIER),
    a = launch(t, deck(p), 'raft').parts!,
    seat2 = a.find(p => p.def.seat)!
  assert(t.build.release(seat2.links[0]))
  t.build.remove(a.find(p => p.def.marine === 'motor')!)
  drive(t, seat2).throttle = 1
  run(t, 3)
  const { pos } = t.build.worldPose(seat2.links[0])
  assert(pos.y > waterHeight(pos.x, pos.z, t.time, t.terrain.roofs))
  assert(Math.abs(pos.x - p.x) < 1)
  assert(upright(seat2) > 0.92)
})

test('what stands on a jack in a berth is launched only if its floats hold it up, whoever asks', () => {
  const s = new Sim(RAPIER),
    p = voyage(s).home,
    here = { id: 0, pos: deck(p), seat: null, here: true },
    friend = { id: 7, pos: deck(p), seat: null }
  const made = launch(s, deck(p), 'raft').parts!,
    seat = made.find(q => q.def.seat)!,
    base = made.find(q => q.def.id === 'boat-deck')!.links[0],
    floats = made.filter(q => q.def.marine === 'float'),
    go: Act = { do: 'release', at: [seat.id, 0] }
  /** A piece on the deck, so many studs from its middle. */
  const add = (id: string, x: number, z: number) =>
    s.build.place(
      id,
      0,
      { pos: new Vector3(x * STUD, PLATE, z * STUD).applyQuaternion(base.quat).add(base.pos), quat: base.quat },
      null,
    )!
  const weighs = () => {
    const parts = new Set([...s.build.mechanism(base)].map(l => l.part))
    return Math.ceil([...parts].reduce((kg, q) => kg + (q.def.jack ? 0 : q.def.mass), 0))
  }
  // A deck, a seat, a motor and rudders, and nothing under them: the deck would lie awash, and the motor throw it over.
  const under = { pos: floats[0].links[0].pos.clone(), quat: floats[0].links[0].quat.clone() }
  for (const q of floats) s.build.remove(q)
  const bare = `Not enough floats: they carry 0 of ${weighs()} kg`
  assert.equal(bare, 'Not enough floats: they carry 0 of 261 kg')
  for (const who of [here, friend]) assert.equal(act(s, who, go).why, bare)
  assert.ok(s.build.jacksOf(base).length, 'it stays on its jack')
  // One small float under a load of ballast holds up less than all of it.
  assert.ok(s.build.place('pontoon-2x8', 0, under, null))
  const ballast = [add('weight', -2, 4), add('weight', 2, 4)]
  assert.equal(act(s, friend, go).why, `Not enough floats: they carry 900 of ${weighs()} kg`)
  assert.ok(weighs() > 900 && weighs() - ballast[0].def.mass < 900)
  // Without one of the ballast bricks it holds, however it will lie: that is the builder's to find out.
  s.build.remove(ballast[0])
  assert.equal(act(s, friend, go).why, '')
  assert.ok(!s.build.jacksOf(base).length && !base.group.fixed)
  run(s, 3)
  const { pos } = s.build.worldPose(base)
  assert.ok(pos.y > -0.5 && pos.y < 1, `afloat at ${pos.y}`)
  // What lifts itself is no boat, and what stands on a jack ashore is dropped as ever.
  const t = new Sim(RAPIER),
    raft = launch(t, deck(p), 'raft').parts!
  for (const q of raft.filter(q => q.def.marine === 'float')) t.build.remove(q)
  const helm = raft.find(q => q.def.seat)!
  assert.match(act(t, friend, { do: 'release', at: [helm.id, 0] }).why, /^Not enough floats/)
  const top = raft.find(q => q.def.id === 'boat-deck')!.links[0]
  assert.ok(
    t.build.place(
      'balloon',
      0,
      { pos: new Vector3(0, PLATE, 4 * STUD).applyQuaternion(top.quat).add(top.pos), quat: top.quat },
      null,
    ),
  )
  assert.equal(act(t, friend, { do: 'release', at: [helm.id, 0] }).why, '')
  const ashore = new Sim(RAPIER),
    put = placer(ashore, 6, 6)
  put('jack', 'Yellow', 0, 0, 0)
  const plate = put('boat-deck', 'White', 0, def('jack').h, 0)
  assert.equal(act(ashore, { ...friend, pos: new Vector3(6, 0, 6) }, { do: 'release', at: [plate.id, 0] }).why, '')
})

// A helmsman who reacts ten times a second with ordinary digital keys. All motion is from the parts.
for (const boat of ['launch', 'raft', FIRECREST])
  test(boat + ' crosses the strait under its own power and stops at the other pier', () => {
    const s = new Sim(RAPIER),
      v = voyage(s)
    const homeward = boat === FIRECREST
    const start = homeward ? v.dock : v.home,
      end = homeward ? v.home : v.dock,
      goal = slip(end)
    const made = launch(s, deck(start), boat)
    assert.equal(made.why, '')
    const seat = made.parts!.find(p => p.def.seat)!,
      link = seat.links[0]
    if (boat === 'raft') s.build.release(link)
    s.character.sit(seat)
    const c = drive(s, seat),
      m = s.vehicles.machineOf(seat)!
    let low = 1,
      peak = 0,
      tick = 0
    run(s, 23, t => {
      low = Math.min(low, upright(seat))
      peak = Math.max(peak, m.speed)
      if (t < 1 || tick++ % 12) return
      const { pos, quat } = s.build.worldPose(link),
        f = new Vector3(0, 0, -1).applyQuaternion(quat)
      const dx = goal.x - pos.x,
        dz = goal.z - pos.z,
        dist = Math.hypot(dx, dz)
      const angle = Math.atan2(dz, dx) - Math.atan2(f.z, f.x)
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle)) + 0.345 * link.group.body.angvel().y
      c.steer = dist > 3 && Math.abs(turn) > 0.025 ? Math.sign(turn) : 0
      c.brake = dist < (m.speed * m.speed) / (homeward ? 29 : 18) + 1.6
      c.throttle = dist > 2.8 && !c.brake ? 1 : 0
    })
    assert(low > 0.88 && Math.abs(m.speed) < 1, 'stable under power and braking')
    assert(peak > (homeward ? 21 : 15) && peak < 29)
    assert.equal(inBerth(s, end)?.seat?.id, seat.id)
    assert.equal(s.character.seat?.id, seat.id)
  })

test('a boat a friend launches counts toward the most pieces an island takes', () => {
  const s = new Sim(RAPIER)
  for (const boat of ['launch', 'raft', FIRECREST]) {
    assert(boatKit(s, boat)!.parts.length <= BOAT_PIECES, boat)
    assert.match(tooMany({ do: 'launch', boat }, PIECES - BOAT_PIECES + 1), /pieces is the most/)
    assert.equal(tooMany({ do: 'launch', boat }, PIECES - BOAT_PIECES), '')
  }
})
