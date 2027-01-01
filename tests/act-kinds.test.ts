// What becomes of each kind of `Act`: one that is done, one that is refused and with which words, and one from too far away.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act, type Actor } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import { Other } from '../src/core/other.ts'
import { buildPit } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { placer, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { kits } from './asking.ts'
import { docked, gangway, KEY } from './dock.ts'
import { drive, run } from './help.ts'
import { alone, hoist, SHUTTER } from './rigs.ts'

await RAPIER.init()
const NO = 'That can’t be done from here',
  GONE = 'Somebody else has changed that',
  BLOCKED = 'Something is in the way'

/** Somebody on another computer, in the middle of Green Isle or wherever they are put. */
function visit(sim = new Sim(RAPIER, new Terrain('island')), pos?: Vector3) {
  const who: Actor = { id: 2, pos: pos ?? new Vector3(0, sim.terrain.heightAt(0, 0), 0), seat: null },
    ask = (a: unknown) => act(sim, who, a as Act).why,
    /** The same from too far away. */
    afar = (a: unknown) => act(sim, { ...who, pos: who.pos.clone().add(new Vector3(300, 0, 0)) }, a as Act).why
  return { sim, who, ask, afar, b: sim.build, put: placer(sim, 0, 0) }
}
const brick = (y: number, more = {}) => ({
  do: 'place',
  def: 'brick-2x4',
  color: 1,
  pos: [0, y, 0],
  quat: [0, 0, 0, 1],
  group: 0,
  clip: 'ground',
  ...more,
})
const at = (p: Part) => [p.id, 0]
const bench = (sim: Sim) => [...sim.build.parts.values()].filter(p => p.def.workshop).at(-1)!
/** In the driving seat of a build on a jack, with a motor turntable on it. */
function driving() {
  const v = visit(),
    jack = v.put('jack', 'Yellow', 0, 0, 0),
    deck = v.put('plate-4x12', 'Red', 0, 9, 0, 2),
    seat = v.put('seat', 'Black', 0, 10, 0),
    motor = v.put('turntable-motor', 'Black', 0, 10, 4),
    balloon = v.put('balloon', 'Red', 0, 10, -4)
  v.who.seat = seat
  drive(v.sim, seat)
  /** The same from the ground beside it, which is as good as far away. */
  const onFoot = (a: Act) => act(v.sim, { ...v.who, seat: null }, a).why
  return { ...v, jack, deck, seat, motor, balloon, onFoot }
}

/** One for each kind. What is missing here is a type error. */
const KINDS: Record<Act['do'], () => void> = {
  den() {
    const { sim, who, ask, afar, b } = visit()
    const home = { do: 'den', style: 'keep', x: 0, z: -19, turns: 0 } as const
    assert.equal(ask(home), NO)
    assert.equal(afar(home), NO)
    who.id = 0
    who.here = true
    assert.ok(ask(home), 'the Heart has not returned yet')
    sim.companion = () => {}
    assert.ok(afar(home))
    assert.ok(ask({ ...home, style: 'constructor' }))
    assert.ok(ask({ ...home, turns: 4 }))
    assert.equal(b.parts.size, 0)
    assert.equal(ask(home), '')
    assert.equal(b.parts.size, 138)
    assert.ok(ask(home), 'another stamp in the same step')
    sim.step()
    assert.ok(ask(home))
    assert.equal(ask({ do: 'undo' }), '')
    assert.equal(b.parts.size, 0)
  },
  place() {
    const { sim, b, ask, afar } = visit(),
      y = sim.terrain.heightAt(0, 0)
    assert.equal(afar(brick(y)), NO)
    assert.equal(ask(brick(y, { color: -1 })), NO)
    assert.equal(ask(brick(y, { def: 'golden-frog' })), NO, 'a piece that belongs to a match')
    assert.equal(ask(brick(y, { group: 1e6 })), GONE)
    assert.equal(b.parts.size, 0)
    const done = act(sim, { id: 2, pos: new Vector3(0, y, 0), seat: null }, brick(y) as unknown as Act)
    assert.equal(done.why, '')
    assert.deepEqual(done.parts, [...b.parts.values()])
    assert.deepEqual([done.parts![0].def.id, done.parts![0].color, done.parts![0].by], ['brick-2x4', 1, 2])
    sim.step()
    assert.equal(ask(brick(y)), BLOCKED)
    assert.equal(b.parts.size, 1)
  },
  remove() {
    const { b, put, ask, afar } = visit(),
      p = put('brick-2x4', 'Red', 0, 0, 0),
      a = { do: 'remove', id: p.id }
    assert.equal(afar(a), NO)
    assert.equal(b.parts.size, 1)
    assert.equal(ask(a), '')
    assert.equal(b.parts.size, 0)
    assert.equal(ask(a), GONE)
  },
  move() {
    const { sim, b, put, ask, afar } = visit(),
      p = put('brick-2x4', 'Red', 0, 0, 0),
      { x } = p.links[0].pos,
      a = { do: 'move', id: p.id, by: [0.35, 0, 0] }
    sim.step()
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, by: [3, 0, 0] }), NO)
    assert.equal(ask({ ...a, id: 1e6 }), GONE)
    assert.equal(ask({ ...a, by: [0, 1.4, 0] }), 'Nothing to hold on to there')
    assert.equal(p.links[0].pos.x, x)
    assert.equal(ask(a), '')
    assert.ok(Math.abs(b.parts.get(p.id)!.links[0].pos.x - x - 0.35) < 1e-6)
  },
  chip() {
    const { sim, b, who, ask, afar } = visit(),
      building = sim.terrain.buildings.findIndex((_, n) => sim.terrain.plan(n)),
      plan = sim.terrain.plan(building)!
    who.pos.copy(plan.pos)
    const a = { do: 'chip', building, piece: 0 }
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, piece: 1e6 }), NO)
    assert.equal(b.parts.size, 0)
    assert.equal(ask(a), '')
    assert.equal(b.parts.size, plan.pieces.length - 1)
    assert.equal(ask({ ...a, piece: 1 }), GONE, 'it stands whole no longer')
  },
  raze() {
    const { sim, b, who, ask, afar } = visit(),
      building = sim.terrain.buildings.findIndex((_, n) => sim.terrain.plan(n)),
      a = { do: 'raze', building }
    who.pos.copy(sim.terrain.plan(building)!.pos)
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, building: 1e6 }), NO)
    assert.equal(ask(a), '')
    assert.equal(b.undoStack.length, 0, 'it is theirs to undo, and not the owner’s')
    assert.equal(b.histories.get(2)!.undo.length, 1)
    assert.equal(ask(a), GONE)
  },
  stamp() {
    const { sim, b, who, ask, afar } = visit(),
      kit = kits[2],
      a = { do: 'stamp', kit, turns: 1, at: who.pos.toArray() }
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, turns: 0.5 }), NO)
    assert.equal(ask({ ...a, kit: { ...(kit as object), edges: [] } }), 'That build’s pieces are loose or run through each other') // prettier-ignore
    assert.equal(b.parts.size, 0)
    assert.equal(ask(a), '')
    assert.equal(b.parts.size, (kit as { parts: unknown[] }).parts.length)
    sim.step()
    assert.equal(ask(a), BLOCKED)
  },
  release() {
    const { jack, deck, b, ask, afar } = driving(),
      a = { do: 'release', at: at(deck) }
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, at: [deck.id, 7] }), GONE)
    assert.ok(deck.links[0].group.fixed)
    assert.equal(ask(a), '')
    assert.ok(!b.parts.has(jack.id) && !deck.links[0].group.fixed)
    assert.equal(ask(a), GONE, 'it is on no jack')
  },
  unground() {
    const { put, ask, afar } = visit(),
      p = put('brick-2x4', 'Red', 0, 0, 0),
      a = { do: 'unground', at: at(p) }
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, at: null }), GONE)
    assert.ok(p.ground)
    assert.equal(ask(a), '')
    assert.equal(p.ground, 0)
    assert.equal(ask(a), 'It isn’t fixed to the ground')
  },
  lift() {
    const { sim, seat, b, ask, afar } = driving(),
      a = { do: 'lift', at: at(seat), color: 2 }
    assert.equal(ask(a), 'It can’t go on a jack here', 'it stands on one')
    b.release(seat.links[0])
    sim.step()
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, color: 1e6 }), NO)
    assert.equal(ask({ ...a, at: [1e6, 0] }), GONE)
    assert.equal(ask(a), '')
    assert.deepEqual(b.jacksOf(b.parts.get(seat.id)!.links[0]).map(j => j.color), [2]) // prettier-ignore
  },
  // Undoing is for one's own work, from anywhere.
  undo() {
    const { sim, b, ask, afar } = visit(),
      a = { do: 'undo' }
    assert.equal(ask(a), 'Nothing to undo')
    ask(brick(sim.terrain.heightAt(0, 0)))
    assert.equal(act(sim, { id: 3, pos: new Vector3(), seat: null }, { do: 'undo' }).why, 'Nothing to undo')
    assert.equal(afar(a), '')
    assert.equal(b.parts.size, 0)
  },
  redo() {
    const { sim, b, ask, afar } = visit(),
      a = { do: 'redo' }
    ask(brick(sim.terrain.heightAt(0, 0)))
    assert.equal(ask(a), 'Nothing to redo')
    ask({ do: 'undo' })
    assert.equal(afar(a), '')
    assert.equal(b.parts.size, 1)
  },
  channel() {
    const { motor, deck, ask, afar } = driving(),
      a = { do: 'channel', id: motor.id, n: 6 }
    assert.equal(afar(a), NO)
    for (const bad of [{ n: 0 }, { n: 10 }, { n: 1.5 }, { id: deck.id }, { id: 1e6 }])
      assert.equal(ask({ ...a, ...bad }), GONE)
    assert.equal(motor.channel, undefined)
    assert.equal(ask(a), '')
    assert.equal(motor.channel, 6)
  },
  key() {
    const { seat, ask, onFoot } = driving(),
      a = { do: 'key', id: seat.id, key: 'w', channels: [5, 1] } as const
    assert.equal(onFoot({ ...a, channels: [5, 1] }), NO)
    for (const bad of [{ key: 'q' }, { channels: [0] }, { channels: Array(10).fill(1) }, { channels: 5 }, { id: 1e6 }])
      assert.equal(ask({ ...a, ...bad }), NO)
    assert.equal(seat.keys, undefined)
    assert.equal(ask(a), '')
    assert.deepEqual(seat.keys, { w: [1, 5] })
    assert.equal(ask({ ...a, channels: [] }), '')
    assert.deepEqual(seat.keys, { w: undefined })
  },
  press() {
    const { seat, balloon, ask, onFoot } = driving(),
      a = { do: 'press', seat: seat.id, n: null } as const
    assert.equal(onFoot(a), NO)
    assert.equal(ask({ ...a, n: 0 }), NO)
    assert.equal(ask({ ...a, seat: balloon.id }), NO)
    assert.ok(!balloon.up)
    assert.equal(ask(a), '')
    assert.equal(balloon.up, true)
    assert.equal(ask({ ...a, n: 9 }), '', 'a key that works nothing is no mistake')
    assert.equal(balloon.up, true)
  },
  reverse() {
    const { sim, seat, motor, ask, onFoot } = driving(),
      a = { do: 'reverse', seat: seat.id, n: 3 } as const
    assert.equal(onFoot(a), NO)
    for (const bad of [{ n: 0 }, { n: null }, { seat: 1e6 }]) assert.equal(ask({ ...a, ...bad }), NO)
    assert.equal(ask({ ...a, n: 4 }), '', 'no motor is on that channel')
    assert.deepEqual([...sim.vehicles.reversed], [])
    assert.equal(ask(a), '')
    assert.deepEqual([...sim.vehicles.reversed], [motor.id])
    assert.equal(ask(a), '')
    assert.deepEqual([...sim.vehicles.reversed], [])
  },
  flip() {
    const { sim, b, seat, ask, onFoot } = driving(),
      a = { do: 'flip', seat: seat.id } as const
    assert.equal(onFoot(a), NO)
    assert.equal(ask(a), 'It’s fixed in place')
    b.release(seat.links[0])
    const { body } = seat.links[0].group
    body.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true)
    assert.equal(ask(a), '')
    assert.ok(Math.abs(body.rotation().w) > 0.99 || Math.abs(body.rotation().y) > 0.99, 'the right way up')
    sim.vehicles.machineOf(seat)!.speed = 9
    assert.equal(ask(a), 'Slow down to flip it')
  },
  service() {
    const v = visit(),
      { sim, b, who, ask, afar } = v,
      { seat } = startersOf(sim.terrain.island).car(sim, 20, 20)
    buildPit(sim)
    const a = { do: 'service', seat: seat.id, bench: bench(sim).id, action: 'repair' } as const
    who.seat = seat
    who.pos.copy(b.worldPose(bench(sim).links[0]).pos)
    assert.equal(afar(a), NO)
    assert.equal(act(sim, { ...who, seat: null }, a).why, NO)
    assert.equal(ask({ ...a, bench: seat.id }), NO, 'a seat is no bench')
    assert.equal(ask(a), 'Pull up to a repair bench')
    b.release(seat.links[0])
    // The door stays up for whoever is in the car.
    sim.character.sit(seat)
    run(sim, 0.5)
    const bay = sim.garage.spot(bench(sim))!.pos,
      { body } = seat.links[0].group,
      from = b.worldPose(seat.links[0]).pos,
      { x, y, z } = body.translation()
    body.setTranslation({ x: x + bay.x - from.x, y, z: z + bay.z - from.z }, true)
    run(sim, 0.7)
    assert.equal(ask({ ...a, action: 'lower' }), 'Raise the car first')
    assert.equal(ask(a), '')
    // Put on its jack it is made of new pieces with the numbers of the old.
    who.seat = b.parts.get(seat.id)!
    assert.equal(b.jacksOf(who.seat.links[0]).length, 1)
    assert.equal(ask(a), 'The car is already raised')
    assert.equal(ask({ ...a, action: 'polish' }), 'Choose a garage tool')
    const paint = () => [...b.parts.values()].filter(p => p.def.bodywork).map(p => p.color),
      was = paint()
    assert.equal(ask({ ...a, action: 'paint' }), '')
    assert.notDeepEqual(paint(), was)
    assert.equal(ask({ ...a, action: 'lower' }), '')
    assert.equal(b.jacksOf(who.seat.links[0]).length, 0)
  },
  assemble() {
    const v = visit(),
      { sim, b, who, ask, afar } = v
    buildPit(sim)
    const a = { do: 'assemble', bench: bench(sim).id, car: 'roadster' }
    who.pos.copy(sim.garage.spot(bench(sim))!.pos).add(new Vector3(0, 0.1, -3.8))
    sim.character.teleport(who.pos)
    run(sim, 1)
    const n = b.parts.size
    assert.equal(afar(a), 'Stand in the garage entrance')
    assert.equal(ask({ ...a, bench: 1e6 }), NO)
    assert.equal(b.parts.size, n)
    assert.equal(ask(a), '')
    assert.ok(b.parts.size > n + 10)
    assert.equal(ask(a), 'There’s a vehicle in that bay')
    who.seat = [...b.parts.values()].find(p => p.def.seat)!
    assert.equal(ask(a), NO, 'not from a seat')
  },
  launch() {
    const v = visit(),
      { sim, b, who, ask, afar } = v,
      pier = sim.terrain.piers[0],
      a = { do: 'launch', boat: 'launch' }
    sim.terrain.ensure(pier.x, pier.z, 40)
    who.pos.set(pier.x, 1, pier.z)
    assert.equal(afar(a), 'Stand on the pier')
    assert.equal(ask({ ...a, boat: 'constructor' }), 'Choose a boat')
    assert.equal(b.parts.size, 0)
    assert.equal(ask(a), '')
    assert.ok(b.parts.size > 10)
    assert.equal(ask(a), 'That berth is in use')
    assert.equal(ask({ ...a, port: true }), '', 'the other side is free')
    who.seat = [...b.parts.values()].find(p => p.def.seat)!
    assert.equal(ask(a), NO, 'not from a seat')
  },
  take() {
    const sim = docked(),
      { b, who, ask, afar } = visit(sim, gangway(sim)),
      a = { do: 'take', find: KEY }
    assert.equal(ask({ ...a, find: 'volcano-island/plans' }), NO)
    assert.equal(afar(a), 'Stand at the gangway')
    assert.equal(b.parts.size, 0)
    // It moves over for whoever takes her, as somebody who is here.
    who.id = 0
    assert.equal(ask(a), '')
    assert.ok(b.parts.size > 10)
    assert.equal(ask(a), 'Somebody else is just taking it out')
  },
  want() {
    const { sim, ask, afar } = visit(),
      a = { do: 'want', find: KEY, on: true },
      wants = () => [...((sim.berths as unknown as { wants: Map<number, Set<string>> }).wants.get(2) ?? [])]
    assert.equal(ask({ ...a, find: 'nothing' }), NO)
    assert.deepEqual(wants(), [])
    assert.equal(afar(a), '', 'from anywhere')
    assert.deepEqual(wants(), [KEY])
    assert.equal(ask({ ...a, on: 1 }), '')
    assert.deepEqual(wants(), [])
  },
  hero() {
    const sim = new Sim(RAPIER, new Terrain('beacon-keep')),
      { ask, afar } = visit(sim),
      b = sim.battle!
    b.join(2, 'Bo')
    const mine = b.of(2)!.hero!.id,
      free = b.heroes.find(h => h.player === null)!.hero!.id
    assert.equal(ask({ do: 'hero', id: b.of(0)!.hero!.id }), 'Somebody else has that hero')
    assert.equal(b.of(2)!.hero!.id, mine)
    assert.equal(afar({ do: 'hero', id: free }), '', 'from anywhere')
    assert.equal(b.of(2)!.hero!.id, free)
    assert.equal(visit().ask({ do: 'hero', id: free }), NO, 'there is no battle')
  },
  buy() {
    const sim = new Sim(RAPIER, new Terrain('beacon-keep')),
      { ask, afar } = visit(sim),
      b = sim.battle!,
      site = b.sites.findIndex(s => s.kind !== 'gate' && s.kind !== 'beacon' && !s.level),
      a = { do: 'buy', site }
    assert.equal(ask(a), NO, 'they are only watching')
    b.join(2, 'Bo')
    assert.equal(ask(a), 'Defenses go up between waves')
    b.start()
    for (const bad of [-1, 0.5, 1e6, 'length']) assert.equal(ask({ do: 'buy', site: bad }), NO)
    const f = b.of(2)!
    f.coins = 0
    assert.match(ask(a), /^That takes \d+ coins$/)
    f.coins = 5000
    assert.equal(afar(a), '', 'from anywhere')
    assert.equal(b.sites[site].level, 1)
    assert.ok(f.coins < 5000)
    assert.equal(visit().ask(a), NO, 'there is no battle')
  },
  ready() {
    const { m, ask, afar } = playing()
    m.phase = 'lobby'
    m.of(2)!.ready = false
    assert.equal(afar({ do: 'ready' }), '', 'from anywhere')
    assert.equal(m.of(2)!.ready, true)
    m.leave(2)
    assert.equal(ask({ do: 'ready' }), 'You are only watching')
    assert.equal(visit().ask({ do: 'ready' }), '', 'where there is no match it is nothing')
  },
  scrap() {
    const { sim, m, ask, afar } = playing(),
      { at } = m.of(2)!,
      mine = () => [...sim.build.parts.values()].filter(p => p.by === 2 && !p.def.game).length
    assert.equal(ask(brick(at.y, { pos: [at.x + 1.4, at.y, at.z + 1.4], clip: null })), '')
    assert.equal(mine(), 1)
    assert.equal(afar({ do: 'scrap' }), '', 'from anywhere')
    assert.equal(mine(), 0)
    m.leave(2)
    assert.equal(ask({ do: 'scrap' }), 'You are only watching')
    assert.equal(visit().ask({ do: 'scrap' }), '', 'where there is no match it is nothing')
  },
  fire() {
    const { m, ask, afar } = playing(),
      shots: unknown[] = [],
      a = { do: 'fire', yaw: 1, pitch: 0.5, power: 0.7 }
    m.fire = (...s) => shots.push(s) > 0
    assert.equal(ask({ ...a, power: 'much' }), '')
    assert.equal(ask({ ...a, yaw: NaN }), '')
    assert.deepEqual(shots, [], 'nonsense is let pass, and nothing flies')
    assert.equal(afar(a), '', 'from anywhere')
    assert.deepEqual(shots, [[2, 1, 0.5, 0.7]])
    m.leave(2)
    assert.equal(ask(a), 'You are only watching')
    assert.equal(visit().ask(a), '', 'where there is no match it is nothing')
  },
  pull() {
    const sim = alone(),
      { rig } = hoist(sim, SHUTTER),
      { ask, afar } = visit(sim, rig.lever.clone()),
      a = { do: 'pull', rig: SHUTTER }
    assert.equal(afar(a), NO)
    assert.equal(ask({ ...a, rig: 'constructor' }), NO)
    // With nothing on its rail the lever still moves.
    assert.equal(ask(a), '')
    assert.equal(ask(a), 'Wait until it has settled')
    assert.equal(visit(new Sim(RAPIER, new Terrain('desert'))).ask(a), NO, 'there is no hoist')
  },
  drum() {
    const sim = new Sim(RAPIER, new Terrain('desert')),
      { ask, afar } = visit(sim, sim.worms.lookout!.drum.clone().add(new Vector3(2, 0, 0))),
      a = { do: 'drum' }
    assert.equal(afar(a), NO)
    assert.equal(ask(a), '')
    assert.equal(ask(a), 'A hoopworm has already answered')
    assert.equal(visit().ask(a), NO)
  },
  home() {
    const { sim, who, ask, afar } = visit(),
      a = { do: 'home' }
    assert.equal(ask(a), NO, 'nobody of that number is here')
    const o = new Other(sim.build, who.id)
    o.pos.copy(who.pos)
    sim.others.set(who.id, o)
    assert.equal(afar(a), '', 'from anywhere')
    assert.equal(ask(a), 'You are on your way')
    assert.equal(visit(new Sim(RAPIER, new Terrain('rivet-works'))).ask(a), 'Use the parts at this workbench')
  },
  emote() {
    const { sim, who, put, ask, afar } = visit(),
      a = { do: 'emote', move: 'wave', yaw: 1 }
    assert.equal(ask({ ...a, yaw: 9 }), NO)
    assert.equal(ask({ ...a, move: 'constructor' }), NO)
    assert.equal(afar({ ...a, move: null }), '', 'from anywhere')
    who.seat = put('seat', 'Black', 0, 0, 0)
    const { revision } = sim.emotes
    assert.equal(ask(a), 'Finish your move first')
    assert.equal(sim.emotes.revision, revision)
  },
  // The two games that other files are about: here it matters only that they are asked, and nobody else.
  football() {
    const a = { do: 'football', request: { do: 'kickoff' } },
      sim = new Sim(RAPIER, new Terrain('blitz-bay')),
      asked: unknown[] = []
    sim.football!.ask = (...s) => {
      asked.push(s)
      return 'Not now'
    }
    const { ask } = visit(sim, new Vector3())
    assert.equal(ask(a), 'Not now')
    assert.deepEqual(asked, [[2, { do: 'kickoff' }]])
    for (const other of ['undo', 'ready', 'emote', 'constructor']) assert.equal(ask({ do: other }), NO)
    assert.equal(visit().ask(a), NO, 'there is no football')
  },
  workshop() {
    const a = { do: 'workshop', job: 'jump', action: 'join' },
      { ask } = visit(new Sim(RAPIER, new Terrain('rivet-works')))
    assert.equal(ask(a), '')
    assert.equal(ask({ do: 'undo' }), 'Use the parts at this workbench')
    assert.equal(ask(brick(0)), 'Use the parts at this workbench')
    assert.equal(visit().ask(a), NO, 'there is no workshop')
    assert.equal(visit().ask({ do: 'undo', benchVersion: 1 }), NO)
  },
  dispatch() {
    const { ask } = visit(new Sim(RAPIER, new Terrain('rivet-works')))
    assert.equal(ask({ do: 'dispatch', crane: 0, stop: 1, bay: 1, version: 0 }), NO, 'too far from the console')
    assert.equal(visit().ask({ do: 'dispatch', crane: 0, stop: 1, bay: 1, version: 0 }), NO)
  },
}
/** A match in which somebody from another computer builds. */
function playing() {
  const sim = new Sim(RAPIER, new Terrain('siege-isles')),
    m = sim.match!
  m.join(2, 'Bo')
  m.ready(0)
  m.ready(2)
  assert.equal(m.phase, 'build')
  return { m, ...visit(sim, m.of(2)!.at.clone()) }
}
for (const [kind, check] of Object.entries(KINDS))
  test(`${kind}: done, refused in the right words, and from too far away`, check)

test('a kind that is none is refused, whatever it is called', () => {
  const { sim, b, ask } = visit(),
    y = sim.terrain.heightAt(0, 0)
  for (const kind of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'Place', undefined, null, 0, {}])
    assert.equal(ask(brick(y, { do: kind })), NO, String(kind))
  // A list of one word is that word to whatever looks it up in a table.
  assert.equal(ask(brick(y, { do: ['place'] })), NO)
  assert.equal(ask({ do: ['undo'] }), NO)
  assert.equal(b.parts.size, 0)
})

test('a match or a battle has its say before anything is looked at', () => {
  const { m, ask } = playing(),
    castle = visit(new Sim(RAPIER, new Terrain('beacon-keep')))
  assert.equal(ask({ do: 'constructor' }), 'You can’t do that during a match')
  assert.equal(ask({ do: 'raze', building: 1e6 }), 'You can’t do that during a match')
  m.phase = 'lobby'
  assert.equal(ask({ do: 'constructor' }), 'Building starts when everyone is ready')
  assert.equal(castle.ask({ do: 'constructor' }), 'There is no building here yet')
  assert.equal(castle.ask({ do: 'remove', id: 1e6 }), 'There is no building here yet')
})

test('what is done is done in the name of whoever asks, and the world is given back even when it goes wrong', () => {
  const { sim, b, who, ask } = visit(),
    seen: number[] = []
  b.actor = 7
  b.undo = () => {
    seen.push(b.actor)
    throw new Error('it broke')
  }
  assert.throws(() => ask({ do: 'undo' }), /it broke/)
  assert.deepEqual([seen, b.actor], [[who.id], 7])
  const { m, ask: other, sim: s } = playing()
  m.refuses = () => {
    seen.push(s.build.actor)
    throw new Error('the match broke')
  }
  assert.throws(() => other({ do: 'undo' }), /the match broke/)
  assert.deepEqual([seen, s.build.actor], [[2, 2], 0])
  // Refused or done, it is the same.
  b.actor = 5
  assert.equal(ask({ do: 'remove', id: 1e6 }), GONE)
  assert.equal(ask(brick(sim.terrain.heightAt(0, 0))), '')
  assert.equal([...b.parts.values()][0].by, 2)
  assert.equal(b.actor, 5)
})
