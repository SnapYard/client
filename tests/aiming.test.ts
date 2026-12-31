import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { tightBounds } from '../src/core/build/shapes.ts'
import { def } from '../src/core/catalog.ts'
import { facing } from '../src/core/facing.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { WATER_LEVEL } from '../src/core/water.ts'

await RAPIER.init()

/** A jack, and ways to point at things from beside it as somebody standing there would. `turned` is a piece that the builder has turned by hand. */
function yard() {
  const sim = new Sim(RAPIER),
    o = new Orientation(),
    y = sim.terrain.heightAt(3, 3)
  const solve = (id: string, from: Vector3, to: Vector3, turned?: Orientation) => {
    const dir = to.clone().sub(from).normalize(),
      d = def(id),
      hit = sim.snapper.aim(from, dir, 12),
      aim = sim.snapper.meant(d, from, dir, 12, hit, undefined, turned?.flat ?? true),
      way = !turned && aim?.link && facing(d, aim.link, sim.build, aim.point)
    o.reset()
    if (way) o.copy(way)
    return sim.snapper.solve(def(id), turned ?? o, aim, from, dir, 12)!
  }
  const put = (id: string, from: Vector3, to: Vector3) => {
    const s = solve(id, from, to)
    assert.ok(s.valid, `${id}: ${s.reason}`)
    sim.build.place(id, 0, s.pose, s.group, s.clip)
    sim.step()
    return s
  }
  return { sim, y, solve, put }
}

test('pointing at any part of a jack means its top', () => {
  const { y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE
  for (const h of [0.2, 0.6, 1]) {
    const s = solve('plate-4x12', new Vector3(x + 4, y + h + 0.3, z + 0.4), new Vector3(x, y + h, z))
    assert.ok(s.valid, s.reason)
    assert.equal(s.studs, 16)
    assert.ok(Math.abs(s.world.pos.y - top) < 1e-3)
  }
})

test('an axle pointed at the edge of the chassis goes under it', () => {
  const { y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE
  put('plate-4x12', new Vector3(x, y + 5, z), new Vector3(x, y, z))
  // From the long side near an end, and from the end itself.
  for (const [from, to] of [
    [new Vector3(x + 1.5, top + 0.4, z + 4), new Vector3(x + 1.5, top + PLATE / 2, z + 2 * STUD)],
    [new Vector3(x + 6, top + 0.4, z + 0.2), new Vector3(x + 6 * STUD, top + PLATE / 2, z)],
    // A little too low.
    [new Vector3(x + 1.6, top + 0.4, z + 4), new Vector3(x + 1.6, top - 0.15, z + 2 * STUD)],
  ]) {
    const s = solve('axle-sprung', from, to)
    assert.ok(s.valid, s.reason)
    assert.equal(s.studs, 8)
    assert.ok(Math.abs(s.world.pos.y - (top - PLATE)) < 1e-3)
    assert.ok(Math.abs(s.world.pos.z - z) < 1e-3, 'in the middle')
    const pins = new Vector3(1, 0, 0).applyQuaternion(s.world.quat)
    assert.ok(Math.abs(pins.z) > 0.99, 'wheels go to the long sides')
  }
})

test('an axle pointed at the top of the chassis goes under it at that spot, where there is room', () => {
  const { sim, y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE,
    above = (dx: number, dz = 0) =>
      [new Vector3(x + dx, top + 4, z + dz + 0.5), new Vector3(x + dx, top + PLATE, z + dz)] as const
  put('plate-4x12', new Vector3(x, y + 5, z), new Vector3(x, y, z))
  // The plate lies along x. Toward either end there is nothing beneath it.
  for (const dx of [-4 * STUD, 4.4 * STUD, 5.9 * STUD]) {
    const s = solve('axle-sprung', ...above(dx, 0.2))
    assert.ok(s.valid, s.reason)
    assert.equal(s.studs, 8)
    assert.ok(Math.abs(s.world.pos.y - (top - PLATE)) < 1e-3, 'under the plate')
    assert.ok(
      Math.abs(s.world.pos.x - x - Math.min(dx, 5 * STUD)) < STUD / 2 + 1e-3,
      'where it was pointed at, and all of it beneath',
    )
    assert.ok(Math.abs(s.world.pos.z - z) < 1e-3, 'in the middle')
    assert.ok(Math.abs(new Vector3(1, 0, 0).applyQuaternion(s.world.quat).z) > 0.99, 'wheels go to the long sides')
  }
  // Over the jack there is no room, so it stays on top.
  const over = solve('axle-sprung', ...above(0))
  assert.ok(over.valid, over.reason)
  assert.ok(Math.abs(over.world.pos.y - (top + PLATE)) < 1e-3)
  // Turned by hand it goes under all the same, as it was turned.
  for (const turns of [0, 1, 2]) {
    const mine = new Orientation()
    mine.turn(turns)
    const s = solve('axle', ...above(4 * STUD), mine)
    assert.ok(s.world.quat.angleTo(mine.quaternion()) < 1e-6, `turned ${turns} eighths, it lies as it was turned`)
    if (turns !== 1)
      assert.ok(s.valid && Math.abs(s.world.pos.y - (top - PLATE)) < 1e-3, `turned ${turns} eighths: ${s.reason}`)
  }
  // Upside down or on end its studs meet nothing beneath, so it is not sent there.
  const tipped = new Orientation()
  tipped.tip(new Vector3(1, 0, 0))
  tipped.tip(new Vector3(1, 0, 0))
  assert.ok(solve('axle', ...above(4 * STUD), tipped).world.pos.y > top, 'upside down it stays above')
  // What stands on the ground and not on a jack is built on as ever.
  const b = sim.build,
    foot = new Vector3(x + 12 * STUD, y, z)
  b.place('brick-2x4', 0, { pos: foot, quat: new Quaternion() }, null)
  b.place('plate-4x12', 0, { pos: foot.clone().setY(y + 3 * PLATE), quat: new Quaternion() }, null)
  sim.step()
  const shelf = solve(
    'axle',
    new Vector3(foot.x + 4 * STUD, y + 4, foot.z + 0.5),
    new Vector3(foot.x + 4 * STUD, y + 4 * PLATE, foot.z),
  )
  assert.ok(shelf.valid, shelf.reason)
  assert.ok(Math.abs(shelf.world.pos.y - (y + 4 * PLATE)) < 1e-3, 'on top of a plate that no jack holds up')
})

test('the first piece on a bare jack lies in the middle of it, wherever its top is pointed at', () => {
  const { sim, y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE,
    point = (dx: number, dz: number) =>
      [new Vector3(x + dx, top + 3, z + dz + 3), new Vector3(x + dx, top, z + dz)] as const
  for (const id of ['plate-4x12', 'brick-2x4', 'plate-6x6', 'seat'])
    for (const turns of [0, 2]) {
      const mine = new Orientation()
      mine.turn(turns)
      for (const [dx, dz] of [
        [0.02, -0.03],
        [0.3, 0.2],
        [-0.33, 0.61],
        [0.66, -0.66],
        [-0.6, 0],
      ]) {
        const s = solve(id, ...point(dx, dz), mine)
        assert.ok(s.valid, `${id}: ${s.reason}`)
        assert.ok(Math.hypot(s.world.pos.x - x, s.world.pos.z - z) < 1e-3, `${id} pointed ${dx}, ${dz} from the middle`)
      }
    }
  // A piece an odd number of studs wide cannot lie in the middle and on the studs: it goes half a stud toward where you point.
  for (const side of [-1, 1]) {
    const s = solve('brick-1x4', ...point(side * 0.1, side * 0.5))
    assert.ok(s.valid, s.reason)
    assert.ok(Math.abs(s.world.pos.x - x) < 1e-3 && Math.abs(s.world.pos.z - z - (side * STUD) / 2) < 1e-3)
  }
  // Once something is on it, the studs that are left are pointed at one by one.
  put('brick-2x2', ...point(0, 0))
  sim.step()
  const corner = solve('brick-1x1', ...point(1.5 * STUD, 1.5 * STUD))
  assert.ok(corner.valid, corner.reason)
  assert.ok(Math.hypot(corner.world.pos.x - x - 1.5 * STUD, corner.world.pos.z - z - 1.5 * STUD) < 1e-3)
})

test('a float pointed at the top or the side edge of a deck on a jack goes beneath it, however the deck is turned', () => {
  const float = def('pontoon-2x14')
  for (const turns of [0, 1, 2, 3]) {
    const { sim, y, solve, put } = yard(),
      jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
      at = jack.world.pos.clone().setY(y + def('jack').h * PLATE),
      quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (turns * Math.PI) / 4)
    // An eighth of a turn around, the deck meets no studs of the jack and is held as a right click would center it.
    const deck = sim.build.place('boat-deck', 0, { pos: at, quat }, null, sim.build.parts.get(1)?.links[0] ?? null)
    assert.ok(deck, `a deck turned ${turns} eighths`)
    sim.step()
    const across = new Vector3(1, 0, 0).applyQuaternion(quat),
      along = new Vector3(0, 0, 1).applyQuaternion(quat),
      spot = (off: number, up = PLATE) =>
        at
          .clone()
          .addScaledVector(across, off * STUD)
          .addScaledVector(along, 0.1)
          .setY(at.y + up),
      // In studs of the deck from its middle, and in plates from its underside.
      where = (s: { world: { pos: Vector3 } }) => {
        const from = s.world.pos.clone().sub(at).applyQuaternion(quat.clone().invert())
        return [from.x / STUD, from.y / PLATE, from.z / STUD]
      }
    // Under a square deck there is room for all of a float beside the jack. The corners of the jack leave less under a
    // deck that is turned an eighth: there a float holds on by its inner row of studs.
    const out = turns % 2 ? 4 : 3,
      studs = turns % 2 ? 14 : 28
    const under = (s: ReturnType<typeof solve>, side: number, what: string) => {
      const [x, h, z] = where(s)
      assert.ok(s.valid, `turned ${turns}, ${what}: ${s.reason}`)
      assert.ok(Math.abs(new Vector3(0, 0, 1).applyQuaternion(s.world.quat).dot(along)) > 0.99, 'along the deck')
      assert.ok(Math.abs(h + float.h) < 1e-3, `turned ${turns}, ${what}: ${h} plates from its underside`)
      assert.ok(Math.abs(x - side * out) < 1e-3 && Math.abs(z) < 1e-3, `turned ${turns}, ${what}: at ${x}, ${z} studs`)
      assert.equal(s.studs, studs, `turned ${turns}, ${what}`)
    }
    for (const side of [-1, 1]) {
      // The top, from a little way in from each long edge to the edge itself, a tenth of a meter at a time.
      for (let off = 2.5; off < 4; off += 0.29) {
        const to = spot(side * off)
        under(solve('pontoon-2x14', to.clone().add(new Vector3(0.3, 5, 0.4)), to), side, `the top ${off} studs out`)
      }
      // The side edge, from beside the deck and a little above it, as from a pier.
      const edge = spot(side * 4, PLATE / 2),
        beside = edge
          .clone()
          .addScaledVector(across, side * 3)
          .setY(at.y + 1.4),
        s = solve('pontoon-2x14', beside, edge)
      under(s, side, 'the side edge')
      // An arrow moves it one stud of the deck's, so it is still on them: here, one further in.
      const lie = sim.snapper.lie(float, s)
      assert.ok(lie && lie.angleTo(quat) < 1e-6, `turned ${turns}: its studs lie as the deck does`)
      const step = across.clone().multiplyScalar(-side * STUD),
        on = new Vector3(-side, 0, 0).applyQuaternion(lie).multiplyScalar(STUD)
      assert.ok(on.distanceTo(step) < 1e-6)
      assert.equal(sim.snapper.shifted(float, s, on).studs, 28, `turned ${turns}, side ${side}, one stud in`)
      // And one out from under a square deck, which nobody is sent to: there it hangs out, and holds.
      const out1 = sim.snapper.shifted(float, s, on.clone().negate())
      if (turns % 2 === 0) assert.ok(out1.valid && out1.studs === 14, `turned ${turns}, side ${side}, one stud out`)
    }
    // Over the jack there is no room, and it says so there: it is not put on top instead.
    const over = solve('pontoon-2x14', spot(0.3).add(new Vector3(0.3, 5, 0.4)), spot(0.3))
    assert.ok(!over.valid && Math.abs(where(over)[1] + float.h) < 1e-3)
    assert.equal(over.reason, 'Something is in the way')
    // From below it is as it was: the underside itself is pointed at, and the float goes where it points, not tucked in.
    for (const side of [-1, 1]) {
      const to = spot(side * 3.8, 0),
        eye = to
          .clone()
          .addScaledVector(across, side * 2)
          .setY(y + 0.3),
        dir = to.clone().sub(eye).normalize(),
        hit = sim.snapper.aim(eye, dir, 12)
      assert.ok(hit && hit.normal.y < -0.9, 'the underside')
      assert.equal(sim.snapper.meant(float, eye, dir, 12, hit), hit, 'means what it points at')
      const s = solve('pontoon-2x14', eye, to),
        [x, h] = where(s)
      assert.ok(s.valid && Math.abs(h + float.h) < 1e-3, s.reason)
      assert.ok(Math.abs(x - side * 4) < 1e-3 && s.studs === 14, `turned ${turns}, from below: at ${x} with ${s.studs}`)
    }
  }
})

test('a float goes beneath as its builder turned it, and only under what a jack holds up', () => {
  const { sim, y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE,
    float = def('pontoon-2x8'),
    above = (dx: number, dz: number) =>
      [new Vector3(x + dx + 0.3, top + 5, z + dz + 0.4), new Vector3(x + dx, top + PLATE, z + dz)] as const
  // The deck lies along z. A seat and a brick stand on it.
  put('boat-deck', new Vector3(x, y + 5, z), new Vector3(x, y, z))
  const deck = [...sim.build.parts.values()].find(p => p.def.id === 'boat-deck')!.links[0]
  assert.ok(Math.abs(new Vector3(0, 0, 1).applyQuaternion(deck.quat).z) > 0.99)
  put('seat', ...above(3 * STUD, 0))
  put('brick-2x4', ...above(-2 * STUD, 4 * STUD))
  // Turned a quarter by hand it lies across the deck, under the place pointed at, and as it was turned.
  const mine = new Orientation()
  mine.turn(2)
  const across = solve('pontoon-2x8', ...above(1 * STUD, 5 * STUD), mine)
  assert.ok(across.valid, across.reason)
  assert.ok(across.world.quat.angleTo(mine.quaternion()) < 1e-6, 'it lies as it was turned')
  assert.ok(Math.abs(across.world.pos.y - (top - float.h * PLATE)) < 1e-3, 'under the deck')
  assert.ok(Math.abs(across.world.pos.x - x) < 1e-3 && Math.abs(across.world.pos.z - z - 5 * STUD) < STUD / 2 + 1e-3)
  assert.equal(across.studs, 16)
  // On end or upside down its studs meet nothing beneath, so it is not sent there.
  for (const tips of [1, 2]) {
    const tipped = new Orientation()
    for (let i = 0; i < tips; i++) tipped.tip(new Vector3(1, 0, 0))
    assert.ok(solve('pontoon-2x8', ...above(3 * STUD, 5 * STUD), tipped).world.pos.y > top, `tipped ${tips} times`)
  }
  // What stands on the deck is pointed at for the deck under it: the top of the seat, the side of the brick.
  const seat = solve(
    'pontoon-2x14',
    new Vector3(x + 3 * STUD + 0.3, top + 5, z + 0.4),
    new Vector3(x + 3 * STUD, top, z),
  )
  assert.ok(seat.valid, seat.reason)
  assert.ok(Math.abs(seat.world.pos.y - (top - 5 * PLATE)) < 1e-3 && Math.abs(seat.world.pos.x - x - 3 * STUD) < 1e-3)
  const brick = solve(
    'pontoon-2x14',
    new Vector3(x - 8 * STUD, top + 1.2, z + 4 * STUD),
    new Vector3(x - 4 * STUD, top + 2 * PLATE, z + 4 * STUD),
  )
  assert.ok(brick.valid, brick.reason)
  assert.ok(Math.abs(brick.world.pos.y - (top - 5 * PLATE)) < 1e-3 && Math.abs(brick.world.pos.x - x + 3 * STUD) < 1e-3)
  // A float that hangs there already is in the way, and the next one goes beside it only where that is a stud away.
  sim.build.place('pontoon-2x14', 0, seat.pose, seat.group, seat.clip)
  sim.step()
  const taken = solve('pontoon-2x14', ...above(3.4 * STUD, 0))
  assert.ok(!taken.valid && taken.world.pos.y < top)
  assert.equal(taken.reason, 'Something is in the way')
  // Anything else goes on top as ever, and so does a float on what no jack holds up.
  const plate = solve('plate-2x4', ...above(1 * STUD, -5 * STUD))
  assert.ok(plate.valid && Math.abs(plate.world.pos.y - (top + PLATE)) < 1e-3, plate.reason)
  const b = sim.build,
    foot = new Vector3(x + 16 * STUD, y, z)
  b.place('brick-2x4', 0, { pos: foot, quat: new Quaternion() }, null)
  b.place('plate-8x16', 0, { pos: foot.clone().setY(y + 3 * PLATE), quat: new Quaternion() }, null)
  sim.step()
  const shelf = solve(
    'pontoon-2x8',
    new Vector3(foot.x + 2 * STUD + 0.3, y + 4, foot.z + 0.5),
    new Vector3(foot.x + 2 * STUD, y + 4 * PLATE, foot.z),
  )
  assert.ok(shelf.valid, shelf.reason)
  assert.ok(Math.abs(shelf.world.pos.y - (y + 4 * PLATE)) < 1e-3, 'on top of a plate that no jack holds up')
})

test('a piece pointed at the sea or at a pier is shown there and says why it cannot go', () => {
  const sim = new Sim(RAPIER),
    o = new Orientation(),
    pier = sim.terrain.piers[0],
    eye = new Vector3(pier.x - 5, pier.y + 3, pier.z)
  sim.terrain.ensure(pier.x, pier.z, 30)
  sim.step()
  const solve = (id: string, to: Vector3, reach = 8.5) => {
    const dir = to.clone().sub(eye).normalize(),
      d = def(id)
    return sim.snapper.solve(
      d,
      o,
      sim.snapper.meant(d, eye, dir, reach, sim.snapper.aim(eye, dir, reach)),
      eye,
      dir,
      reach,
    )
  }
  const sea = new Vector3(pier.x - 3, WATER_LEVEL, pier.z + 5.5),
    deck = new Vector3(pier.x - 7, pier.y, pier.z)
  assert.ok(sim.terrain.heightAt(sea.x, sea.z) < -4, 'deep water beside the pier')
  for (const [id, why] of [
    ['jack', 'A jack stands on the ground'],
    ['brick-2x4', ''],
    ['wheel-road', 'Wheels go on an axle'],
  ])
    for (const [to, height] of [
      [sea, WATER_LEVEL],
      [deck, pier.y],
    ] as const) {
      const s = solve(id, to)
      assert.ok(s, `${id} is shown`)
      assert.ok(!s.valid)
      assert.equal(s.reason, why || (to === sea ? 'Nothing to hold on to here' : 'You can’t build on this'))
      assert.equal(s.action, 'none', 'and the arrows cannot move it on to where it would stay')
      assert.ok(Math.abs(s.world.pos.y + tightBounds(def(id), s.world.quat).min.y - height) < 1e-3, `${id} lies on it`)
      assert.ok(Math.hypot(s.world.pos.x - to.x, s.world.pos.z - to.z) < 1.5 * STUD, `${id} is where it was pointed`)
    }
  // Nothing is said of what is out of reach, or of the sky.
  assert.equal(solve('jack', new Vector3(pier.x + 12, WATER_LEVEL, pier.z + 9)), null)
  assert.equal(solve('jack', new Vector3(pier.x, pier.y + 30, pier.z + 9)), null)
  // Where the bottom is within reach the piece still goes on it, as before.
  const far = solve('jack', sea, 22)
  assert.ok(far?.valid && far.world.pos.y < -4, far?.reason)
})

test('a mount for a single wheel goes to the side you point at, wheel outwards', () => {
  const { y, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE
  put('plate-4x12', new Vector3(x, y + 5, z), new Vector3(x, y, z))
  for (const id of ['axle-single', 'axle-single-steer'])
    for (const side of [-1, 1]) {
      const at = new Vector3(x + (id === 'axle-single' ? 1.6 : -1.6), top + PLATE / 2, z + side * 2 * STUD),
        s = put(id, at.clone().add(new Vector3(0, 0.3, side * 3)), at),
        pin = new Vector3(1, 0, 0).applyQuaternion(s.world.quat)
      assert.equal(s.studs, 4)
      assert.ok(pin.z * side > 0.99, 'its wheel goes outside')
      assert.ok(Math.abs(s.world.pos.z - z - side * STUD) < 1e-3, 'flush with the edge')
      const hub = s.world.pos.clone().setZ(z + side * 3)
      put('wheel-offroad', hub.clone().add(new Vector3(0, 0, side * 2)), hub.setZ(z))
    }
})

test('a seat faces the wheels that steer, whichever end they are at', () => {
  for (const end of [-1, 1]) {
    const { sim, y, solve, put } = yard(),
      jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
      { x, z } = jack.world.pos,
      top = y + def('jack').h * PLATE,
      edge = (e: number) => new Vector3(x + e * 6 * STUD, top + PLATE / 2, z)
    put('plate-4x12', new Vector3(x, y + 5, z), new Vector3(x, y, z))
    put('axle-steer', edge(end).add(new Vector3(end * 3, 0.3, 0)), edge(end))
    put('axle', edge(-end).add(new Vector3(-end * 3, 0.3, 0)), edge(-end))
    const s = solve('seat', new Vector3(x, top + 3, z), new Vector3(x, top, z)),
      ahead = new Vector3(0, 0, -1).applyQuaternion(s.world.quat)
    assert.ok(s.valid, s.reason)
    assert.ok(ahead.x * end > 0.99)
    sim.build.place('seat', 0, s.pose, s.group, s.clip)
    const jet = solve('thruster', new Vector3(x - end, top + 3, z), new Vector3(x - end * 1.4, top, z))
    assert.ok(new Vector3(0, 0, -1).applyQuaternion(jet.world.quat).x * end > 0.99, 'and a thruster pushes that way')
  }
})

test('from beside a car, its wheels, its jack and its edge stand for the top above them', () => {
  const { y, solve, put } = yard(),
    jack = put('jack', new Vector3(3, y + 5, 3), new Vector3(3, y, 3)),
    { x, z } = jack.world.pos,
    top = y + def('jack').h * PLATE,
    edge = new Vector3(x + 6 * STUD, top + PLATE / 2, z)
  put('plate-4x12', new Vector3(x, y + 5, z), new Vector3(x, y, z))
  const axle = put('axle', edge.clone().add(new Vector3(3, 0.3, 0)), edge).world.pos,
    wheel = put('wheel-road', new Vector3(axle.x, axle.y, z + 4), new Vector3(axle.x, axle.y, z)).world.pos
  for (const to of [wheel, new Vector3(x, y + 0.6, z), new Vector3(x + 1, top + PLATE / 2, z + 2 * STUD)]) {
    const s = solve('engine-small', to.clone().add(new Vector3(0, 0.1, 4)), to)
    assert.ok(s.valid, s.reason)
    assert.ok(Math.abs(s.world.pos.y - top - PLATE) < 1e-3)
    assert.ok(s.studs >= 4)
  }
})

/** A wall of bricks four high, and what a piece does when it is held against it, turned so many eighths. */
function wall() {
  const sim = new Sim(RAPIER),
    b = sim.build,
    y = sim.terrain.heightAt(6, 6),
    foot = new Vector3(17 * STUD, y, 17 * STUD)
  for (let i = 0; i < 4; i++)
    b.place('brick-2x4', 0, { pos: foot.clone().setY(y + i * 3 * PLATE), quat: new Quaternion() }, null)
  sim.step()
  const against = (id: string, turns: number, plates: number) => {
    const o = new Orientation(),
      from = foot.clone().add(new Vector3(0.1, plates * PLATE, 5)),
      dir = new Vector3(0, 0, -1)
    o.turn(turns)
    return sim.snapper.solve(def(id), o, sim.snapper.aim(from, dir, 9), from, dir, 9)!
  }
  return { b, foot, against }
}

test('a round piece turned an eighth still touches the wall it is glued to', () => {
  const { b, foot, against } = wall()
  for (const id of ['round-2x2', 'round-1x1']) {
    const straight = against(id, 0, 6.4),
      turned = against(id, 1, 6.4)
    for (const s of [straight, turned]) {
      assert.ok(s.valid, `${id}: ${s.reason}`)
      assert.ok(b.support(def(id), s.world, null), `${id} touches`)
    }
    assert.ok(Math.abs(straight.pose.pos.z - turned.pose.pos.z) < 0.015, `${id} is as close either way`)
    assert.ok(turned.pose.pos.z > foot.z + STUD)
  }
})

test('pieces turned an eighth go on a wall at whole plates', () => {
  const { foot, against } = wall()
  for (const id of ['brick-1x2', 'brick-2x4', 'plate-2x4', 'round-2x2'])
    for (let at = 5; at < 8; at += 0.25) {
      const s = against(id, 1, at),
        up = (s.pose.pos.y - foot.y) / PLATE
      assert.ok(s.valid, s.reason)
      assert.ok(Math.abs(up - Math.round(up)) < 1e-3, `${id} pointed at ${at} stands ${up} plates up`)
    }
})

test('tipped until it is upright again, a piece counts as flat and has not moved', () => {
  const X = new Vector3(1, 0, 0),
    Z = new Vector3(0, 0, 1)
  for (let heading = 0; heading < 8; heading++) {
    const o = new Orientation()
    o.turn(heading)
    let q = o.quaternion()
    for (const axis of [X, Z, X.clone().negate()]) {
      assert.ok(o.flat === (axis === X))
      o.tip(axis)
      q = new Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(q)
      assert.ok(o.quaternion().angleTo(q) < 1e-6, `held as it was tipped, from heading ${heading}`)
    }
    assert.ok(o.flat)
  }
})
