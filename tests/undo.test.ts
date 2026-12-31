import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { STEPS, type Part, type Pose } from '../src/core/build.ts'
import { def, glues, needsStuds, PARTS } from '../src/core/catalog.ts'
import { facing } from '../src/core/facing.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { buildPlane } from '../src/core/starter.ts'
import { PLATE, STUD } from '../src/core/units.ts'

await RAPIER.init()

/** A small repeatable stream of numbers from 0 to 1. */
function dice(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}
/** A chassis on a jack, and a hand that points at it. */
function bench() {
  const sim = new Sim(RAPIER),
    b = sim.build,
    y = sim.terrain.heightAt(3, 3)
  const point = (id: string, from: Vector3, to: Vector3, turns: number) => {
    const d = def(id),
      dir = to.clone().sub(from).normalize(),
      aim = sim.snapper.meant(d, from, dir, 12, sim.snapper.aim(from, dir, 12)),
      way = aim?.link && facing(d, aim.link, b),
      o = new Orientation()
    if (way) o.copy(way)
    else o.turn(turns)
    return sim.snapper.solve(d, o, aim, from, dir, 12)
  }
  for (const id of ['jack', 'plate-4x12']) {
    const s = point(id, new Vector3(3, y + 6, 3), new Vector3(3, y, 3), 0)!
    b.place(id, 0, s.pose, s.group, s.clip)
    sim.step()
  }
  return { sim, b, point, top: y + def('jack').h * PLATE }
}
type Yard = ReturnType<typeof bench>['b']
const round = (p: Pose) => [...p.pos.toArray(), ...p.quat.toArray().map(Math.abs)]
const shot = (b: Yard) =>
  new Map(
    [...b.parts.values()].map(p => [
      p.id,
      {
        at: round(b.worldPose(p.links[0])),
        held: p.edges
          .map(e => [e.a.part.id, e.a.index, e.b.part.id, e.b.index].join('.') + e.kind + e.studs)
          .map(sides),
        is: [p.def.id, p.color, p.channel, p.up, p.ground],
      },
    ]),
  )
/** The two ends of a joint may be told in either order. */
const sides = (s: string) => {
  const [a, ai, b, bi, how] = s.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)(.*)$/)!.slice(1)
  return [`${a}.${ai}`, `${b}.${bi}`].sort().join('-') + how
}
function same(b: Yard, was: ReturnType<typeof shot>, when: string) {
  const now = shot(b)
  assert.deepEqual([...now.keys()].sort(), [...was.keys()].sort(), `${when}: the same pieces`)
  for (const [id, p] of was) {
    const q = now.get(id)!,
      name = `${when}: ${b.parts.get(id)!.def.id}`
    assert.deepEqual(q.held.sort(), p.held.sort(), `${name} is held as before`)
    assert.deepEqual(q.is, p.is, `${name} is as it was`)
    assert.ok(Math.max(...q.at.map((n, i) => Math.abs(n - p.at[i]))) < 0.01, `${name} is where it was`)
  }
}

test('undo and redo put a build back exactly, whatever was placed, nudged or taken out', () => {
  const pieces = PARTS.filter(d => !d.game && !d.jack && d.w <= 12 && d.d <= 12)
  let placed = 0
  for (const seed of [5, 78, 992, 1234]) {
    const { sim, b, point, top } = bench(),
      roll = dice(seed)
    for (let n = 0; n < 25; n++) {
      const d = pieces[Math.floor(roll() * pieces.length)],
        a = roll() * Math.PI * 2,
        from = new Vector3(3 + Math.cos(a) * 4, top + roll() * 2, 3 + Math.sin(a) * 4),
        to = new Vector3(3 + (roll() - 0.5) * 12 * STUD, top + roll() - 0.3, 3 + (roll() - 0.5) * 4 * STUD),
        s = point(d.id, from, to, Math.floor(roll() * 8))
      if (!s?.valid) continue
      const before = shot(b),
        p = b.place(d.id, n % 7, s.pose, s.group, s.clip)!
      placed++
      assert.ok(!needsStuds(d) || !p.edges.some(e => e.kind === 'clip'), `${d.id} is not glued`)
      const after = shot(b)
      b.undo()
      same(b, before, 'undo')
      b.redo()
      same(b, after, 'redo')
      if (!b.move(b.parts.get(p.id)!, new Vector3(STUD, 0, 0))) {
        const moved = shot(b)
        b.undo()
        same(b, after, 'undo a nudge')
        b.redo()
        same(b, moved, 'redo a nudge')
        b.undo()
      }
      if (n % 8 === 0) {
        const all = [...b.parts.values()]
        for (const x of all) if (x.def.lift) x.up = roll() < 0.5
        const after = shot(b)
        b.remove(all[Math.floor(roll() * all.length)])
        for (let i = 0; i < 120; i++) sim.step()
        b.undo()
        same(b, after, 'undo a removal, once the rest has fallen')
        // Switching one on is not a step, so redoing everything will not know of it.
        for (const x of b.parts.values()) if (x.def.lift) x.up = undefined
      }
      sim.step()
    }
    b.redoStack.length = 0
    const whole = shot(b)
    while (b.undo());
    assert.equal(b.parts.size, 0)
    while (b.redo());
    same(b, whole, 'redo everything')
  }
  assert.ok(placed > 30, `${placed} placed`)
})

test('hours of building keep the last steps and no more, and those can still be taken back', () => {
  const { b, point, top } = bench(),
    { pose, group, clip } = point('brick-2x4', new Vector3(3, top + 4, 3), new Vector3(3, top, 3), 0)!,
    was = b.parts.size
  for (let n = 0; n < STEPS / 2 + 50; n++) b.remove(b.place('brick-2x4', n % 7, pose, group, clip)!)
  assert.equal(b.undoStack.length, STEPS)
  assert.equal(b.parts.size, was)
  assert.ok(b.undo())
  assert.equal(b.parts.size, was + 1, 'the last brick is back')
  let steps = 1
  while (b.undo()) steps++
  assert.equal(steps, STEPS)
  assert.equal(b.parts.size, was)
  while (b.redo()) steps--
  assert.equal(steps, 0)
  assert.equal(b.undoStack.length, STEPS)
})

test('working pieces need studs; bricks can be glued, but not to what spins or folds away', () => {
  for (const id of [
    'seat',
    'engine-v8',
    'thruster',
    'propeller',
    'balloon',
    'antigravity',
    'axle',
    'wheel-road',
    'hinge',
  ])
    assert.ok(!glues(def(id), def('brick-2x4')), id)
  for (const id of ['brick-2x4', 'plate-4x8', 'wing-left', 'window-1x2'])
    assert.ok(glues(def(id), def('brick-2x4')), id)
  for (const id of ['wheel-road', 'propeller', 'balloon']) assert.ok(!glues(def('brick-2x4'), def(id)), id)
})

test('a core taken off and put back by undo is still on', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    { seat } = buildPlane(sim, 0, 0),
    cores = () => [...b.parts.values()].filter(p => p.def.id === 'antigravity-small')
  assert.equal(cores().length, 4)
  b.remove(cores()[0])
  assert.ok(b.undo())
  assert.deepEqual(
    cores().map(p => p.up),
    [true, true, true, true],
  )
  b.release(seat.links[0])
  sim.step()
  assert.ok(cores().every(p => p.up))
})

/** What a friend takes off a car, or nudges, before its owner drives it away and jacks it up elsewhere. */
function shared() {
  const { sim, b } = bench(),
    base = [...b.parts.values()].find(p => p.def.id === 'plate-4x12')!,
    live = (p: Part) => b.parts.get(p.id)!,
    along = (x: number) => new Vector3(x * STUD, 0, 0).applyQuaternion(live(base).links[0].quat),
    on = (y: number, x: number, id = 'brick-2x2') => {
      const { pos, quat, group } = live(base).links[0],
        pose = {
          pos: along(x)
            .setY(y * PLATE)
            .add(pos),
          quat: quat.clone(),
        }
      return b.place(id, 1, pose, b.onGrid(group) ? null : group)!
    },
    friend = <T>(what: () => T) => {
      b.actor = 1
      const done = what()
      b.actor = 0
      return done
    },
    free = () => assert.ok(b.release(live(base).links[0])),
    away = () => {
      const { body } = live(base).links[0].group,
        t = body.translation()
      body.setTranslation({ x: t.x + 5, y: t.y + 1, z: t.z }, true)
      sim.step()
      assert.ok(b.lift(live(base).links[0], 0))
    },
    car = () => new Set([...b.mechanism(live(base).links[0])].map(l => l.part.id)),
    far = (p: Part) => {
      const at = (q: Part) => b.worldPose(live(q).links[0]).pos
      return at(p).distanceTo(at(base))
    }
  return { b, live, along, on, friend, free, away, car, far }
}

for (const loose of [false, true])
  test(`undo does not join a piece to a car that was ${loose ? 'loose' : 'on its jack'} then and is elsewhere now`, () => {
    const { b, on, friend, free, away, car, far } = shared(),
      brick = on(1, 4)
    if (loose) free()
    friend(() => b.remove(brick))
    if (!loose) free()
    away()
    friend(() => b.undo())
    assert.ok(!b.parts.has(brick.id) || !car().has(brick.id), `held from ${b.parts.has(brick.id) && far(brick)} m away`)
  })

test('nor what fell with that piece, when there is nothing left to put it back on', () => {
  const { b, on, friend, free, away, car, live } = shared(),
    low = on(1, 4),
    high = on(4, 4)
  free()
  friend(() => b.remove(low))
  assert.ok(!car().has(high.id))
  b.remove(live(high))
  away()
  const n = b.parts.size
  assert.ok(!friend(() => b.undo()))
  assert.equal(b.parts.size, n)
})

test('a piece still goes back on a car that has only been let off its jack, or whose plate was nudged under it', () => {
  const one = shared(),
    brick = one.on(1, 4)
  one.friend(() => one.b.remove(brick))
  one.free()
  assert.ok(one.friend(() => one.b.undo()))
  assert.ok(one.car().has(brick.id))

  const two = shared(),
    plate = two.on(1, 3, 'plate-2x4'),
    top = two.on(2, 2)
  two.friend(() => two.b.remove(top))
  assert.equal(two.b.move(two.live(plate), two.along(1)), '')
  assert.ok(two.friend(() => two.b.undo()))
  assert.ok(two.car().has(top.id))
  // On the plate as it lies now: by the two studs that are still under it.
  assert.deepEqual(
    two.live(top).edges.map(e => e.studs),
    [2],
  )
})
