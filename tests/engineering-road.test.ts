import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Engineering, rating } from '../src/core/engineering.ts'
import { tilt } from '../src/core/engineering/test-rig.ts'
import { RoadTest } from '../src/core/engineering/road.ts'
import { TestFilm } from '../src/core/engineering/replay.ts'
import { bodywork } from '../src/core/engineering/rig.ts'
import { cost, valid } from '../src/core/engineering/contracts.ts'
import { targets } from '../src/core/engineering/sites.ts'
import { GRAVITY, STEP } from '../src/core/units.ts'
await R.init()

const digits = (s: string) => Array.from(s, Number)

test('Jump measures the contact load produced by the chassis. Two cars with the same axles have different readings', () => {
  const loads: number[] = []
  for (const [index, choices] of ['11111000', '11111200', '11134212', '22222000'].entries()) {
    const d = digits(choices)
    const road = new RoadTest(R, 'jump', d)
    const { run: r, body } = road
    const vertical: number[] = []
    let peak = 0
    try {
      for (let i = 0; i < 20 / STEP && !r.done; i++) {
        road.step()
        vertical.push(body.linvel().y)
        if (-r.z > 60 && !r.time && r.stage)
          peak = Math.max(peak, 1 + (vertical[i] - vertical[i - 4]) / (4 * STEP * GRAVITY))
      }
      assert.ok(peak > 10)
      assert.ok(Math.abs(peak - r.detail) < 0.00001, choices + ' expected ' + peak + ' got ' + r.detail)
      assert.equal(r.pass, index !== 2)
      if (index === 2) {
        assert.match(r.note, /Hard landing/)
        assert.ok(r.detail > 34 && r.peak < 17)
      }
      if (index === 3) assert.equal(rating('jump', d, r), 3)
      loads.push(r.detail)
    } finally {
      road.dispose()
    }
  }
  assert.ok(Math.abs(loads[0] - loads[1]) > 3)
})

test('road trim adds the actual catalog assemblies and the wing loads the rear at speed', () => {
  for (const code of ['11111100', '11111211', '11111321', '11111102', '11111010']) {
    const d = digits(code)
    assert.ok(valid('jump', d))
    const road = new RoadTest(R, 'jump', d)
    const pieces = [...road.vehicles.build.parts.values()]
    const trim = bodywork(d)
    assert.equal(trim.length, cost('jump', d) - 7)
    assert.deepEqual(
      pieces.slice(-trim.length).map(p => p.def.id),
      trim.map(([id]) => id),
    )
    assert.ok(pieces.slice(-trim.length).every(p => p.links.every(l => l.group.body === road.body)))
    if (code === '11111010') {
      road.run.speed = 20
      road.move(0)
      assert.ok(road.body.userForce().y < -300)
      assert.ok(road.body.userTorque().x > 350)
    }
    road.dispose()
  }
  for (const [job, fast, trimmed] of [
    ['jump', '22222000', '23411100'],
    ['climb', '2131300', '2122430'],
  ] as const) {
    const simple = job === 'jump' ? '11111000' : '1111100'
    assert.ok(cost(job, digits(simple)) < cost(job, digits(fast)))
    for (const s of [fast, trimmed]) {
      const d = digits(s)
      const test = new RoadTest(R, job, d)
      try {
        for (let i = 0; i < 20 / STEP && !test.run.done; i++) test.step()
        assert.equal(rating(job, d, test.run), 3)
      } finally {
        test.dispose()
      }
    }
  }
})

test('Derby starts with three solid, yielding walls. Fragments move in the physics world and in the replay', () => {
  const road = new RoadTest(R, 'derby', digits('1111110'))
  const dynamic = () => {
    let n = 0
    road.world.forEachRigidBody(b => {
      if (b.isDynamic() && b !== road.body) n++
    })
    return n
  }
  const film = new TestFilm('derby')
  let first = 0,
    deflected = false
  try {
    const { run: r } = road
    assert.equal(dynamic(), 3)
    for (let i = 0; i < 20 / STEP && !r.done; i++) {
      road.step()
      film.record(r)
      const row = r.walls![0]
      if (!r.stage && row[0] > 0.01) deflected = true
      if (r.stage === 1 && !first) {
        assert.ok(-r.z > targets[0] - 4 && -r.z < targets[0])
        assert.equal(row.length, 29)
        assert.equal(dynamic(), 6)
        first = r.t
      }
    }
    assert.ok(deflected)
    assert.ok(first > 0)
    const a = film.read(first).walls![0],
      b = film.read(first + 0.18).walls![0]
    assert.ok(Math.abs(a[1] - b[1]) > 0.4)
    assert.ok(Math.abs(Math.hypot(...b.slice(4, 8)) - 1) < 0.002)
    assert.equal(r.stage, 2)
    assert.equal(r.pass, false)
    assert.match(r.note, /Wall 3 held/)
    assert.equal(r.walls![2].length, 1)
    assert.equal(dynamic(), 1)
  } finally {
    road.dispose()
  }
})

test('invalid debris cannot advance a guest clock or replace a good replay', () => {
  const lab = new Engineering(R)
  const d = digits('2211412')
  const rig = new RoadTest(R, 'derby', d)
  try {
    for (let n = 0; n < 10 / STEP && !rig.run.stage; n++) rig.step()
    const dashboard = { ...lab.at('derby'), design: d, run: rig.run }
    assert.equal(lab.receive([['derby', dashboard]]), true)
    const before = lab.snapshot()
    for (const walls of [[], [[NaN], [], []], [[1, 2], [], []], [Array.from({ length: 29 }, () => 0), [], []]]) {
      assert.equal(lab.receive([['derby', { ...dashboard, version: 1, run: { ...rig.run, walls } }]]), false)
      assert.deepEqual(lab.snapshot(), before)
    }
  } finally {
    rig.dispose()
  }
})

test('road runs brake after the timed gate, keep the parcel on the road and settle even after a rollover', () => {
  for (const [job, key, goal] of [
    ['jump', '11123122', true],
    ['jump', '31334310', true],
    ['jump', '21423020', false],
    ['climb', '1322302', false],
    ['climb', '3333411', false],
    ['derby', '2211412', true],
  ] as const) {
    const rig = new RoadTest(R, job, digits(key))
    try {
      const r = rig.run
      let gate = 0
      while (!r.done && r.t < 30) {
        rig.step()
        if (!gate && r.time) gate = r.t
        assert.ok(r.y > -0.45, job + ' ' + key + ' fell through the ground')
        if (goal) assert.ok(Math.abs(r.x) < 3.2)
        for (const w of rig.machine.wheels) {
          const k = (w.center.z < 0 ? 0 : 8) + (w.center.x < 0 ? 0 : 4)
          assert.equal(r.tires![k], w.lift)
          assert.equal(r.tires![k + 2], w.angle)
        }
      }
      assert.ok(r.done && r.pass === goal, key)
      assert.equal(gate, r.time)
      assert.ok(r.t >= gate + 0.44 && Math.abs(r.speed) < 0.1)
      if (goal) assert.ok(tilt(r) < 15)
      if (key === '21423020') assert.ok(r.peak > 150 && r.detail > 34 && tilt(r) < 10)
    } finally {
      rig.dispose()
    }
  }
})

test('a collapsing span and struck masonry lose tire loads on release, including on replay', () => {
  for (const [job, key] of [
    ['bridge', '131311'],
    ['derby', '3233102'],
    ['derby', '1232200'],
  ] as const) {
    const rig = new RoadTest(R, job, digits(key))
    const film = new TestFilm(job)
    const r = rig.run
    let fastest = 0
    try {
      while (!r.done && r.t < 24) {
        rig.step()
        film.record(r)
        rig.world.forEachRigidBody(body => {
          const v = body.linvel()
          fastest = Math.max(fastest, Math.hypot(v.x, v.y, v.z))
        })
      }
      assert.ok(r.done && fastest < 32, key + ' reached ' + fastest + ' m/s')
      if (job !== 'bridge') continue
      assert.ok(!r.pass && r.y < -10 && r.panels?.length === 21)
      assert.equal(film.read(r.time - 0.01).panels, undefined)
      const drop = film.read(r.time + 0.714)
      assert.ok(drop.y < -0.5 && drop.panels![1] < -0.5)
      assert.ok(Math.abs(Math.hypot(...drop.panels!.slice(3, 7)) - 1) < 0.001)
      assert.deepEqual(film.read(film.end).panels, r.panels)
      assert.deepEqual(film.read(film.end).tires, r.tires)
    } finally {
      rig.dispose()
    }
  }
})
