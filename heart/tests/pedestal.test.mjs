import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import RAPIER from '@dimforge/rapier3d-compat'
import { Expedition } from '../sim/expedition.mjs'
import { walkerSample } from '../sim/walker.mjs'
import { Island } from '../sim/island.mjs'
import { masonry, shutters } from '../sim/grounds.mjs'
import { measure, showing, silhouette } from '../sim/pedestal.mjs'
import { anatomy, point, UNIT } from '../sim/parts.mjs'
import { limits, starter, trays } from '../sim/trials.mjs'
import { creature } from './builders.mjs'
await RAPIER.init()

const begin = design => {
  const w = new Expedition(RAPIER, () => {}, {})
  w.register(0, { name: 'Pip', seed: 713, design })
  return w
}
const run = (w, seconds) => {
  for (let i = 0; i < seconds * 120; i++) w.step()
}
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) < by, `${what}: ${a}, not ${b}`)

test('The measures of the pedestal are those of its model', () => {
  const bytes = gunzipSync(readFileSync(new URL('../art/dais.binz', import.meta.url))),
    start = 4 + bytes.readUInt32LE(0),
    { vertices: n, chunks } = JSON.parse(bytes.subarray(4, start))
  let foot = 0,
    rim = 0
  for (const { pos, length, origin, grid } of chunks)
    for (let i = start + pos; i < start + pos + length; i++) {
      const [x, y, z] = [0, 1, 2].map(
        k => Buffer.from([bytes[i + 2 * k * n], bytes[i + (2 * k + 1) * n]]).readInt16LE() / grid + origin[k],
      )
      foot = Math.min(foot, y)
      rim = Math.max(rim, Math.hypot(x, z))
    }
  const a = anatomy(starter()),
    { base, radius, scale } = measure(a, starter())
  near(base / scale / a.u, -foot, 0.003, 'its foot')
  near(radius / scale / a.u, rim, 0.02, 'its rim')
})
test('The bare Heart stays on its pedestal, and a builder who walks at it is stopped by it', () => {
  const w = begin(starter())
  try {
    const m = w.members.get(0),
      { rise, radius: own } = measure(m.pet.a, m.pet.design),
      radius = own * showing(m.pet.a, m.pet.design),
      at = () => m.pet.rb.translation()
    run(w, 1)
    near(at().y, rise, 1e-3, 'up there')
    const { x, z } = at()
    let nearest = Infinity
    for (let i = 0; i < 360; i++) {
      const p = m.walker.body.translation(),
        d = Math.hypot(x - p.x, z - p.z)
      m.input = { x: (x - p.x) / d, z: (z - p.z) / d, yaw: 0 }
      w.step()
      nearest = Math.min(nearest, Math.hypot(x - p.x, z - p.z))
      for (const boot of walkerSample(m.walker).feet)
        if (boot) assert.ok(Math.hypot(x - boot.x, z - boot.z) > radius + 0.15, 'no boot goes through it')
    }
    assert.ok(nearest > radius + 0.3 && nearest < radius + 0.6, `they come as near as ${nearest} m`)
    near(at().x, x, 1e-3, 'nor is it pushed')
    near(at().y, rise, 1e-3, 'still up there')
  } finally {
    w.close()
  }
})
test('A body is on it while it is on the workbench, and on the floor as soon as it wakes', () => {
  const scout = creature({ legs: 4 }),
    w = begin(starter())
  try {
    const pet = () => w.members.get(0).pet,
      y = () => pet().rb.translation().y
    assert.equal(w.action(0, { type: 'jack' }), '')
    assert.equal(w.action(0, { type: 'fit', design: scout, name: 'Pip' }), '')
    assert.equal(pet().plate, undefined)
    run(w, 1.5)
    const stands = y()
    near(stands, pet().a.stance, 0.06, 'on its feet')
    assert.equal(w.action(0, { type: 'jack' }), '')
    near(y(), measure(pet().a, scout).rise, 1e-3, 'on the workbench')
    assert.ok(pet().plate)
    assert.equal(w.action(0, { type: 'cancel' }), '')
    assert.ok(!pet().plate, 'nothing of it is left in the way')
    run(w, 1.5)
    near(y(), stands, 0.04, 'on its feet again')
  } finally {
    w.close()
  }
})

/** The widest, longest, highest and broadest bodies that a tray has the pieces for, in the largest frame. */
function giants(stage) {
  const { scales, budget, limits: most } = trays[stage],
    leg = stage ? 2.65 : 1.25,
    each = Math.min(12, most.brick >> 1),
    body = (...cells) => ({ unit: UNIT[scales - 1], cells: [...starter().cells, ...cells.map(c => point(...c))] }),
    arms = n => Array.from({ length: n }, (_, i) => i + 1),
    under = (x, z) => [x, -1, z, 'leg', leg],
    far = stage ? each : each - 1,
    half = Math.floor((Math.sqrt(Math.min(most.brick, budget - 5) + 1) - 1) / 2),
    row = []
  for (let x = -half; x <= half; x++) for (let z = -half; z <= half; z++) if (x || z) row.push([x, 0, z])
  const all = {
    wide: body(
      ...arms(each).flatMap(i => [
        [i, 0, 0],
        [-i, 0, 0],
      ]),
      under(0, 0),
    ),
    long: body(
      ...arms(each).flatMap(i => [
        [0, 0, i],
        [0, 0, -i],
      ]),
      under(0, 0),
    ),
    'feet far apart': body(
      ...arms(far).flatMap(i => [
        [i, 0, 0],
        [-i, 0, 0],
      ]),
      under(far, 0),
      under(-far, 0),
    ),
    high: body(...arms(Math.min(12, most.brick)).map(i => [0, i, 0]), under(0, 0)),
  }
  if (half > 0) all.broad = body(...row, ...[-half, half].flatMap(x => [under(x, -half), under(x, half)]))
  if (most.wing)
    all.winged = body(
      ...arms(6).flatMap(i => [
        [i, 0, 0],
        [-i, 0, 0],
      ]),
      [7, 0, 0, 'wing', 5.8],
      [-7, 0, 0, 'wing', 5.8],
      under(1, 0),
      under(-1, 0),
    )
  return all
}
test('The largest body of each gate has room on it: its feet on the plate, no wall in it, and nobody inside', () => {
  const walls = [...masonry(), ...shutters()].filter(b => b.type !== 'ground')
  for (let stage = 0; stage < trays.length; stage++)
    for (const [name, design] of Object.entries({ bare: starter(), 'on two legs': creature(), ...giants(stage) })) {
      const what = `gate ${trays[stage].gate}, ${name}`
      assert.ok(!limits(design, stage), `${what}: ${limits(design, stage)}`)
      const w = begin(starter())
      try {
        w.begin(stage)
        // Each gate has its own pieces, so it is built there.
        assert.equal(w.action(0, { type: 'jack' }), '')
        assert.equal(w.action(0, { type: 'fit', design, name: 'Pip' }), '', what)
        assert.equal(w.members.get(0).pet.a.u, design.unit)
        const m = w.members.get(0),
          { a, rb } = m.pet,
          size = measure(a, design),
          times = showing(a, design),
          { low, high } = silhouette(design, a.u)
        // Right where it comes up, the moment before.
        const home = w.home(0)
        m.walker.body.setTranslation({ x: home.body.x + 0.1, y: home.player.y + 0.89, z: home.body.z + 0.1 }, true)
        assert.equal(w.action(0, { type: 'jack' }), '')
        for (const l of a.legs)
          assert.ok(Math.hypot(l.x, l.z) * a.u + 0.5 * a.u < size.radius, `${what}: a foot is over the edge`)
        const c = rb.translation(),
          floor = c.y - size.rise,
          rim = size.radius * times,
          top = floor + times * size.rise,
          from = [Math.min(low[0] * times, -rim) + c.x, floor + 0.03, Math.min(low[2] * times, -rim) + c.z],
          to = [Math.max(high[0] * times, rim) + c.x, top + high[1] * times, Math.max(high[2] * times, rim) + c.z]
        for (const b of walls) {
          if (b.y + b.h / 2 < floor + 0.03) continue
          const apart = [b.x, b.y, b.z].some((v, i) => {
            const half = [b.w, b.h, b.d][i] / 2
            return from[i] > v + half || to[i] < v - half
          })
          assert.ok(apart, `${what}: in ${JSON.stringify(b)}`)
        }
        run(w, 1)
        const p = m.walker.body.translation(),
          gap = Math.hypot(p.x - c.x, p.z - c.z)
        assert.ok(gap > rim + 0.3 && gap < rim + 0.6, `${what}: the player is ${gap} m from the middle, the rim ${rim}`)
        assert.ok(Math.abs(p.y - 0.87 - floor) < 0.08, `${what}: on the floor`)
        near(rb.translation().x, c.x, 1e-3, 'and the body is where it was')
      } finally {
        w.close()
      }
    }
})
test('The small ones are shown large, each about as wide, and a large one as it is', () => {
  const of = d => showing(anatomy(d), d)
  assert.equal(of(starter()), 3)
  const two = creature(),
    { radius } = measure(anatomy(two), two)
  assert.ok(of(two) > 1.4 && radius * of(two) < 0.48, `${of(two)} times`)
  assert.equal(of(giants(4).broad), 1)
})
test('Friends stop in front of it too, and Pip and they walk over the place once it is gone', () => {
  const w = new Island(RAPIER, () => {}, {})
  try {
    w.register(0, { name: 'Pip', seed: 713, design: starter() })
    w.register(1)
    const { pet } = w.members.get(0),
      { x, z } = pet.rb.translation(),
      friend = w.visitors.get(1),
      rim = measure(pet.a, pet.design).radius * showing(pet.a, pet.design),
      walk = () => {
        friend.walker.body.setTranslation({ x: x - 1.6, y: 0.87, z }, true)
        let nearest = Infinity
        for (let i = 0; i < 240; i++) {
          const p = friend.walker.body.translation()
          nearest = Math.min(nearest, Math.hypot(p.x - x, p.z - z))
          friend.input = { x: 1, z: 0, yaw: 0 }
          w.step()
        }
        return nearest
      }
    const stopped = walk()
    assert.ok(stopped > rim + 0.3 && stopped < rim + 0.6, `${stopped} m`)
    friend.input = { x: 0, z: 0, yaw: 0 }
    assert.equal(w.action(0, { type: 'jack', design: creature() }), '')
    assert.equal(w.action(0, { type: 'fit', ticket: w.bench.ticket, name: 'Pip' }), '')
    assert.ok(!w.members.get(0).pet.plate)
    assert.ok(walk() < 0.2, 'nothing of it is left')
  } finally {
    w.close()
  }
})
