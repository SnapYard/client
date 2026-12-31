import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { colorIndex, def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { Orientation } from '../src/core/orientation.ts'
import { PLATE, STUD, STEP } from '../src/core/units.ts'
import { Engineering, rating } from '../src/core/engineering.ts'
import { kitJobs } from '../src/core/engineering/sites.ts'
import { cost, missing, valid } from '../src/core/engineering/contracts.ts'
import {
  capacity,
  checkLoad,
  placement,
  remaining,
  stock,
  stride,
  type Placement,
} from '../src/core/engineering/delivery.ts'
import { Jig } from '../src/core/engineering/jig.ts'
import { RoadTest } from '../src/core/engineering/road.ts'
import { fitPose, frame } from '../src/core/engineering/rig.ts'
import { world } from './worlds.ts'
await R.init()

const job = 'delivery'
const visit = { do: 'workshop', job, action: 'join' } as const
const who = { id: 0, pos: new Vector3(), seat: null, here: true }
const engine: Placement = [0, 0, 1, -6, 0]
const first: Placement = [1, 0, 1, 6, 0]
const second: Placement = [1, 0, 1, 10, 0]
const loaded = [...engine, ...first, ...second]
function place([slot, x, y, z, t]: Placement, version: number): Extract<Act, { do: 'place' }> {
  const item = stock[slot]
  return {
    do: 'place',
    def: item.id,
    color: colorIndex(item.paint),
    group: 0,
    clip: null,
    pos: [(x * STUD) / 2, y * PLATE, (z * STUD) / 2],
    quat: [0, Math.sin((Math.PI * t) / 4), 0, Math.cos((Math.PI * t) / 4)],
    benchVersion: version,
  }
}

test('the normal place and remove actions spend this tray alone. No garage, generic undo, borrowed kit or second motor', () => {
  const s = new Sim(R, new Terrain('rivet-works'))
  const ask = (a: Act) => act(s, who, a).why
  const p = s.engineering!.at(job)
  const put = place(engine, 0)
  assert.ok(ask(put))
  assert.equal(ask({ ...visit, job: 'jump' }), '')
  assert.ok(ask(put))
  assert.equal(ask(visit), '')
  for (const a of [
    { benchVersion: undefined },
    { benchVersion: -1 },
    { group: 1 },
    { clip: 'ground' },
    { color: colorIndex('Red') },
    { def: 'engine-v8' },
    { def: 'seat' },
    { def: 'balloon' },
    { def: 'jack' },
    { pos: [0, 2 * PLATE, -3 * STUD] },
    { pos: [2 * STUD, PLATE, 0] },
    { pos: [0, PLATE, 0] },
    { pos: [0, PLATE, -2.7 * STUD] },
    { pos: [0, PLATE, NaN] },
    { pos: Array(3) },
    { quat: [1, 0, 0, 0] },
    { quat: [0, 0, 0, 0] },
    { quat: [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)] },
  ])
    assert.ok(ask({ ...put, ...a } as Act))
  assert.equal(p.version, 0)
  assert.ok(ask({ ...visit, action: 'test', version: 0 }))
  assert.equal(ask(put), '')
  assert.ok(ask(place(first, 0)), 'conflicting placement')
  assert.ok(ask(place([0, 0, 1, 10, 0], 1)), 'second engine')
  assert.ok(ask({ ...visit, action: 'fit', choice: 1, socket: 0, version: 1 }))
  assert.ok(ask({ ...visit, action: 'place', version: 1, piece: [0, 0, 1, 10, 0] }))
  for (const op of [
    'stamp',
    'assemble',
    'launch',
    'undo',
    'redo',
    'move',
    'release',
    'jack',
    'service',
    'lift',
    'raze',
  ]) {
    assert.ok(ask({ do: op, benchVersion: p.version } as Act))
  }
  assert.equal(ask(place(first, 1)), '')
  assert.equal(ask(place(second, 2)), '')
  assert.deepEqual(p.design, loaded)
  assert.ok(ask(place([1, 0, 1, -10, 0], 3)), 'third parcel')
  assert.equal(ask(place([2, 0, 1, -10, 0], 3)), '')
  assert.equal(ask(place([4, 0, 2, -11, 0], 4)), '')
  assert.equal(cost(job, p.design), capacity)
  assert.ok(ask(place([3, 3, 1, -1, 0], 5)), 'an otherwise valid sixth piece')
  assert.ok(ask({ ...visit, action: 'place', version: 5, piece: [3, 3, 1, -1, 0] }))
  assert.ok(ask({ do: 'remove', id: 3, benchVersion: 5 }), 'cannot leave a piece in mid-air')
  for (const id of [-1, 0.1, 5]) assert.ok(ask({ do: 'remove', id, benchVersion: 5 }))
  assert.equal(ask({ do: 'remove', id: 4, benchVersion: 5 }), '')
  assert.equal(remaining(p.design, 4), 2)
  assert.equal(ask({ ...visit, action: 'undo', version: 6 }), '')
  assert.equal(remaining(p.design, 4), 1)
  assert.equal(ask({ ...visit, action: 'redo', version: 7 }), '')
  assert.equal(remaining(p.design, 4), 2)
  assert.equal(ask({ ...visit, action: 'test', version: 8 }), '')
  assert.ok(ask({ do: 'remove', id: 0, benchVersion: 9 }), 'live test locks the build')
  assert.equal(ask({ ...visit, action: 'abort', version: 9 }), '')
  assert.equal(ask({ ...visit, action: 'clear', version: 10 }), '')
  assert.deepEqual(p.design, [])
  assert.equal(s.build.parts.size, 0)
  assert.equal(s.vehicles.machines.length, 0)
  s.build.physics.free()
})

test('only supported tray layouts load. An invalid draft cannot revoke stars or contaminate a bench', () => {
  for (const bad of [
    null,
    [],
    [0, 0, 1, 0],
    Array(stride),
    [1, 0, 4, 6, 0],
    [0, 0, 1, 0, 0],
    [5, 0, 1, 0, 0],
    [3, 2, 1, -3, 0],
    [3, 1, 1, -13, 0],
    [4, 0, 1, -3, 4],
    [0, 0, 1, -6, 0.5],
    [...engine, 0, 0, 1, -10, 0],
    [...engine, 1, 0, 1, -6, 0],
    [...engine, 4, 0, 5, -5, 0],
    [...loaded, 1, 0, 1, -10, 0],
    [...loaded, 2, 0, 4, 10, 0, 2, 0, 5, 10, 0, 3, 1, 6, 9, 0],
  ]) {
    if (Array.isArray(bad) && !bad.length) assert.equal(valid(job, bad), true)
    else assert.ok(checkLoad(bad), String(bad))
  }
  const e = new Engineering(R)
  e.restore({ delivery: { design: [0, 0, 1, 0, 0], record: loaded, stars: 3, best: 0 } })
  assert.deepEqual(e.book().delivery, { design: [], record: loaded, stars: 3, best: 3 })
  assert.equal(e.receive([[job, { ...e.at(job), design: [...loaded, 1, 0, 1, -10, 0] }]]), false)
  assert.equal(e.ask(1, visit), '')
  assert.equal(e.ask(1, { ...visit, action: 'recall', version: 0 }), '')
  assert.deepEqual(e.at(job).design, loaded)
})

test('a Snapper placement carries unchanged into the running chassis, including turned bricks and fitted lights', () => {
  const d: number[] = []
  const top = new Vector3(0, -1, 0)
  for (const [slot, x, y, z, t] of [engine, [1, -2, 1, 8, 1], [1, 2, 1, 8, 1], [3, -3, 1, -11, 0], [3, 3, 1, -11, 0]]) {
    const bench = new Jig(R, d.slice())
    const origin = new Vector3((x * STUD) / 2, 5, (z * STUD) / 2)
    const look = new Orientation()
    look.heading = t * 2
    const hit = bench.snapper.aim(origin, top, 10)!
    const part = def(stock[slot].id)
    const s = bench.snapper.solve(part, look, hit, origin, top, 10)!
    assert.equal(s.valid, true, s.reason)
    assert.equal(bench.proposal(part.id, s.world), '')
    const piece = placement(part.id, s.world.pos, s.world.quat)!
    assert.deepEqual(piece, [slot, x, y, z, t])
    d.push(...piece)
    bench.dispose()
  }
  const rig = new RoadTest(R, job, d)
  try {
    assert.equal(rig.machine.wheels.length, 4)
    const build = rig.vehicles.build
    const fittings = frame(job, d).slice(-capacity)
    const placed = [...build.parts.values()].slice(-capacity)
    for (const [i, part] of placed.entries()) {
      const [id, paint] = fittings[i]
      assert.equal(part.def.id, id)
      assert.equal(part.color, colorIndex(paint))
      const desired = fitPose(fittings[i])
      const pose = build.worldPose(part.links[0])
      const base = build.worldPose([...build.parts.values()][0].links[0]).pos
      assert.ok(pose.pos.sub(base).distanceTo(new Vector3(desired.x, desired.y, desired.z)) < 1e-5)
      assert.ok(Math.abs(Math.abs(pose.quat.y) - Math.abs(Math.sin(desired.yaw / 2))) < 1e-5)
    }
    for (let i = 0; i < 10 / STEP && !rig.run.done; i++) rig.step()
    assert.ok(rig.run.pass)
  } finally {
    rig.dispose()
  }
})

test('sharing the cart preserves versions, test authority, private worlds and earned stars', async () => {
  const w = await world(2, 'rivet-works', 4)
  const [a, b] = w.players
  for (const player of w.players) assert.equal(await w.ask(player, visit), '')
  assert.equal(await w.ask(a, place(engine, 0)), '')
  assert.ok(await w.ask(b, place(first, 0)))
  assert.equal(await w.ask(b, place(first, 1)), '')
  assert.equal(await w.ask(a, place(second, 2)), '')
  assert.ok(await w.ask(b, { do: 'stamp' } as Act))
  assert.equal(await w.ask(b, { ...visit, action: 'test', version: 3 }), '')
  assert.ok(await w.ask(a, { ...visit, action: 'abort', version: 4 }))
  w.run(7)
  const host = w.h.sim.engineering!
  for (const side of [w.h, a, b]) {
    const lab = side.sim.engineering!
    assert.deepEqual(lab.book(), host.book())
    assert.deepEqual(lab.at(job).design, loaded)
    assert.equal(lab.at(job).stars, 2)
    assert.equal(lab.prizes, 0)
    assert.equal(lab.score, 2)
    assert.equal(lab.completed, 1)
    assert.equal(lab.film(job).ready, true)
    assert.equal(side.sim.build.parts.size, 0)
  }
})

test('First Delivery can finish the island, then a better cart can earn the last star', () => {
  const host = new Engineering(R)
  for (const j of kitJobs) host.at(j).stars = 3
  host.restore({ delivery: { design: loaded, stars: 0, best: 0 } })
  const guest = new Engineering(R)
  assert.ok(guest.receive(host.snapshot(), true))
  const earned: number[] = []
  guest.onPrize = () => earned.push(guest.prizes)
  assert.equal(host.next, job)
  assert.deepEqual([host.completed, host.score, host.prizes], [8, 24, 0])
  assert.equal(host.ask(0, visit), '')
  const run = (score: number, prizes: number) => {
    assert.equal(host.ask(0, { ...visit, action: 'test', version: host.at(job).version }), '')
    for (let i = 0; i < 12 / STEP && !host.at(job).run!.done; i++) host.step()
    assert.ok(guest.receive(host.snapshot()))
    const restored = new Engineering(R)
    restored.restore(host.book())
    for (const lab of [host, guest, restored]) {
      assert.equal(lab.next, undefined)
      assert.deepEqual([lab.completed, lab.score, lab.prizes], [9, score, prizes])
    }
  }
  run(26, 1)
  assert.equal(host.ask(0, { ...visit, action: 'place', piece: [2, 0, 4, 10, 0], version: host.at(job).version }), '')
  run(27, 2)
  assert.deepEqual(earned, [1, 2])
})

test('the host and crew start on different pieces or studs without reserving any stock', () => {
  const hints = []
  for (let i = 0; i < 5; i++) {
    const jig = new Jig(R, [], i)
    try {
      const slot = jig.start()
      hints.push([slot, jig.hint(slot, 0)?.z])
      assert.equal(jig.next(0), 0)
    } finally {
      jig.dispose()
    }
  }
  assert.deepEqual(
    hints.map(h => h[0]),
    [0, 1, 1, 2, 3],
  )
  assert.notEqual(hints[1][1], hints[2][1])
})

function drive(d: number[]) {
  assert.equal(missing(job, d), '')
  const test = new RoadTest(R, job, d)
  try {
    const r = test.run
    for (let n = 0; n < 11 / STEP && !r.done; n++) test.step()
    assert.ok(r.done)
    return { stars: rating(job, d, r), time: r.time, at: -r.z, note: r.note }
  } finally {
    test.dispose()
  }
}

test('same cargo, different hill outcomes. A spare of every kind can earn the third star', () => {
  const nose = drive([0, 0, 1, -10, 0, 1, 0, 1, -6, 0, 1, 0, 1, -2, 0])
  assert.equal(nose.stars, 0)
  assert.match(nose.note, /grip/)
  assert.ok(nose.at < 10.5)
  assert.equal(drive(loaded).stars, 2)
  for (const spare of [
    [2, 0, 4, 10, 0],
    [3, 1, 4, 9, 0],
    [4, 0, 4, 11, 0],
    [3, 1, 4, 9, 0, 3, -1, 4, 9, 0],
    [2, 0, 4, 10, 0, 4, 0, 5, 11, 0],
  ]) {
    const winner = drive([...loaded, ...spare])
    assert.equal(winner.stars, 3, 'spare ' + spare)
  }
  assert.equal(drive([...loaded, 2, 0, 1, -10, 0]).stars, 2, 'the same plate on the nose slows the cart')
})

test('First Delivery balance across all fully centered flat layouts. Weight distribution changes the real finish time', t => {
  let pass = 0,
    quick = 0,
    layouts = 0,
    fast = Infinity,
    slow = 0
  for (let m = -5; m <= 5; m++)
    for (let a = -5; a <= 5; a++)
      for (let b = a + 2; b <= 5; b++) {
        const d = [0, 0, 1, m * 2, 0, 1, 0, 1, a * 2, 0, 1, 0, 1, b * 2, 0]
        if (missing(job, d)) continue
        const run = drive(d)
        layouts++
        assert.ok(run.stars < 3)
        if (!run.stars) continue
        pass++
        if (run.stars === 2) quick++
        fast = Math.min(fast, run.time)
        slow = Math.max(slow, run.time)
      }
  t.diagnostic(
    layouts +
      ' layouts, ' +
      pass +
      ' pass, ' +
      quick +
      ' time bonuses, ' +
      fast.toFixed(2) +
      '–' +
      slow.toFixed(2) +
      ' s',
  )
  assert.equal(layouts, 72)
  assert.ok(pass >= 45 && pass <= 65)
  assert.ok(quick > 5 && quick < pass - 5)
  assert.ok(slow - fast > 0.2)
})
