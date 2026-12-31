// What is taken away between two frames while somebody still stands on it, sits in it, points at it or watches it. The physics engine
// does not forgive a question to a body that has gone: it throws, and from then on every step of that world throws too.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { BOULDER, type Siege } from '../src/core/siege.ts'
import { startLook } from '../src/core/look.ts'
import type { Stance } from '../src/core/other.ts'
import type { Wire } from '../src/net/wire.ts'
import './page.ts'
import { Seat, seatOf, start, world } from './worlds.ts'

const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const keysWindow = { toggle: no }, sound = { tick: no, deny: no, snap: no }, ui = { toast: no }, map = {}, ISLAND = {}
`)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { Builder } = await import('../src/game/builder.ts'),
  { Driver } = await import('../src/game/driver.ts')

const still = new Vector3()
/** One loose brick, a build of its own, with the figure of this computer standing on it. */
function onBrick(s: Seat) {
  const { sim } = s,
    y = sim.terrain.heightAt(6, 12),
    brick = sim.build.toss('brick-2x4', 1, new Vector3(6, y + 0.4, 12), still)
  for (let i = 0; i < 120; i++) sim.step()
  const { x, y: up, z } = sim.build.worldPose(brick.links[0]).pos
  sim.character.teleport(new Vector3(x, up + 0.5, z))
  for (let i = 0; i < 120 && !sim.character.on; i++) sim.step()
  assert.equal(sim.character.on, brick.links[0].group, 'they stand on it')
  return brick
}

test('a figure whose brick has just been taken away stands on nothing, and the world goes on', () => {
  const s = new Seat('island'),
    brick = onBrick(s)
  assert.equal(s.stance.on, brick.links[0].group.id)
  s.sim.build.remove(brick)
  assert.equal(s.stance.on, undefined)
  const { x, y, z } = s.sim.character.pos
  assert.ok(new Vector3(...s.stance.p).distanceTo(new Vector3(x, y, z)) < 0.01, 'told by where it is in the world')
  s.sim.step()
})

test('a visitor takes the brick from under the owner and changes clothes in the same breath', async () => {
  const w = await world(1),
    [bo] = w.players,
    brick = onBrick(w.h),
    wire = (bo.net as unknown as { wire: Wire }).wire
  bo.sim.character.teleport(w.h.sim.character.pos.clone().add(new Vector3(2, 0.5, 0)))
  w.run(0.5)
  assert.equal(w.h.sim.character.on, brick.links[0].group)
  wire.send(JSON.stringify({ k: 'act', n: 900, a: { do: 'remove', id: brick.id } }))
  wire.send(JSON.stringify({ k: 'look', look: startLook() }))
  w.run(1)
  assert.ok(!w.h.sim.build.parts.has(brick.id), 'the brick is gone')
  assert.ok(w.host.guests.has(bo.net.id))
})

test('in a siege, a visitor says they stand on a boulder until it is cleared away', async () => {
  const w = await world(1, 'siege-isles', 1),
    [bo] = w.players,
    { sim } = w.h,
    m = sim.match!,
    siege = m.rules as Siege
  m.ready(0)
  m.ready(1)
  m.left = 0
  for (let i = 0; i < 120 && m.phase === 'build'; i++) w.run(1 / 60)
  assert.ok(['play', 'over'].includes(m.phase), m.phase)
  let on = 0
  Object.defineProperty(bo, 'stance', { get: (): Stance => ({ p: [0, 5, 0], v: [0, 0, 0], yaw: 0, on }) })
  // The owner tells everybody where they are in every other frame, and a frame has two steps: each of the four comes last in turn.
  for (let turn = 0; turn < 8; turn++) {
    const part = sim.build.toss(BOULDER, 0, new Vector3(0, 60, 0), still)
    on = part.links[0].group.id
    siege.shots.push({ part, by: m.places[0], age: 6.5 + (turn % 4) / 120, hit: false })
    let stood = false
    for (let i = 0; i < 60 && sim.build.parts.has(part.id); i++) {
      w.run(1 / 60)
      stood ||= w.host.guests.get(bo.net.id)!.other.on?.id === on
    }
    assert.ok(stood, 'the owner believes it')
    assert.ok(!sim.build.parts.has(part.id), 'and the boulder is cleared away')
    w.run(0.1)
  }
})

test('somebody gets out of a flyer that was taken apart since the last frame', () => {
  const s = new Seat('island')
  start(s)
  const { sim } = s,
    seat = seatOf(sim, true)
  sim.build.release(seat.links[0])
  for (let i = 0; i < 60; i++) sim.step()
  const d = new Driver({ sim, zoom: 1, voyage: { landing: () => undefined } } as never)
  d.machine = sim.vehicles.machineOf(seat)
  assert.ok(d.machine!.balloons.length && [...d.machine!.groups].some(g => !g.fixed))
  sim.character.sit(seat)
  sim.build.clear()
  d.leave()
  assert.equal(d.machine, null)
  sim.step()
})

test('an arrow key or a right click with the crosshair on a brick that has just gone does nothing', () => {
  const s = new Seat('island'),
    { sim } = s,
    brick = onBrick(s),
    link = brick.links[0],
    asked: unknown[] = [],
    aim = { point: sim.build.worldPose(link).pos, normal: new Vector3(0, 1, 0), distance: 1, link, ground: false },
    builder = (held: { id: string; color: number } | null) =>
      Object.assign(Object.create(Builder.prototype), {
        game: {
          building: true,
          driver: {},
          toolbox: { held },
          together: { do: (a: unknown) => asked.push(a) },
          sim,
          yaw: 0,
          pitch: 0,
        },
        orientation: { quaternion: () => new Quaternion(), flat: true, stand() {} },
        aim,
        pin: null,
        stance: 0,
        snap: {
          pose: { pos: new Vector3(0, 0.42, 0), quat: new Quaternion() },
          world: { pos: aim.point, quat: new Quaternion() },
          group: link.group,
          clip: null,
          valid: true,
          reason: '',
          studs: 8,
          action: 'place',
        },
      }) as InstanceType<typeof Builder>
  // While it is there, both work.
  builder({ id: 'brick-2x4', color: 1 }).arrow(1, 0)
  builder({ id: 'brick-2x4', color: 1 }).lineUp()
  builder(null).arrow(1, 0)
  assert.equal(asked.length, 1)
  sim.build.remove(brick)
  for (const what of ['arrow', 'arrow with a piece in hand', 'right click'] as const) {
    const b = builder(what === 'arrow' ? null : { id: 'brick-2x4', color: 1 })
    if (what === 'right click') b.lineUp()
    else b.arrow(1, 0)
    assert.equal(b.pin, null, what)
  }
  assert.equal(asked.length, 1)
  sim.step()
})

test('a visitor watches a car on its wheels being cleared away', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players
  w.h.sim.build.release(seatOf(w.h.sim).links[0])
  w.run(2)
  assert.ok([...bo.sim.vehicles.wheels.values()].some(s => s.contact))
  w.h.sim.build.clear()
  w.run(1)
  assert.equal(bo.sim.build.parts.size, 0)
})

test('a piece that the owner says was put up and taken away at once is not looked for', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    id = seatOf(bo.sim).id,
    gone = [...bo.sim.build.parts.keys()],
    stamps: number[] = []
  assert.ok(bo.sim.berths.list.length, 'an island with a ship in a dock')
  bo.sim.build.listeners.push(e => {
    if (e.type !== 'stamp') return
    bo.sim.berths.handedOver(e.parts)
    stamps.push(e.parts.length)
  })
  const [{ line }] = [...w.host.guests.values()].map(g => ({ line: (g as unknown as { wire: Wire }).wire }))
  line.send(
    JSON.stringify({
      k: 'world',
      t: 0,
      patch: { gone, groups: [], parts: [], edges: [] },
      seen: [
        { type: 'stamp', by: 0, ids: [id] },
        { type: 'remove', id, pos: [0, 0, 0] },
      ],
    }),
  )
  w.run(1)
  assert.deepEqual(stamps, [0])
})
