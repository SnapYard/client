import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { clock, enter, isScore, layCourse, PLACES, RING, type Gate, type Score } from '../src/core/course.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { GIRTH } from '../src/core/worm-body.ts'
import { run } from './help.ts'

await RAPIER.init()
const clamp = (v: number) => Math.max(-1, Math.min(1, v)),
  near = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
/** On the eagle's back with the reins, short of the first ring. */
function flyer() {
  const sim = new Sim(RAPIER, new Terrain('island')),
    e = sim.eagles.list[0],
    c = sim.character,
    g = sim.courses.list[0].gates[0]
  e.pos.copy(g.at).addScaledVector(g.way, -45)
  e.yaw = g.yaw
  e.pos0.copy(e.pos)
  c.teleport(new Vector3(0, 3, -1).applyQuaternion(e.quat).add(e.pos))
  c.vel.copy(e.vel)
  for (let i = 0; i < 240 && !c.roost; i++) sim.step()
  assert.ok(sim.eagles.mount(c))
  return { sim, e, c }
}
/** On a worm that has come up by itself, with the ropes in hand. */
function rider() {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    c = sim.character,
    open = (w: (typeof sim.worms.list)[0]) =>
      [-0.9, -0.45, 0, 0.45, 0.9].every(a =>
        [15, 30, 45].every(d =>
          sim.terrain.isSoft(w.head.x - Math.sin(w.yaw + a) * d, w.head.z - Math.cos(w.yaw + a) * d),
        ),
      )
  let n = 0
  const ready = () => sim.worms.list.find(w => w.out > 40 && open(w))
  while (!ready() && n++ < 90000) sim.worms.step(1 / 120, [], c)
  const w = ready()!,
    p = w.at(w.s - 12, new Vector3())
  p.y += GIRTH + 3
  c.teleport(p)
  for (let i = 0; i < 120 && !c.perch; i++) {
    w.at(w.s - 12, p)
    c.pos.x = p.x
    c.pos.z = p.z
    c.vel.x = c.vel.z = 0
    sim.step()
  }
  assert.ok(sim.worms.mount(c))
  return { sim, w, c }
}
/** Steers for the middle of each gate in turn, lining up first, as somebody who knows the way would. */
function pilot(sim: Sim, from: () => { pos: Vector3; yaw: number }, seconds: number, hurry = false) {
  const course = sim.courses.list[0],
    seen: string[] = [],
    misses: string[] = []
  let lined = false,
    best = 1e9,
    target = -1,
    done = 0
  for (let i = 0; i < seconds * 120 && !done; i++) {
    const at = sim.courses.run?.next ?? 0,
      g: Gate = course.gates[at],
      { pos, yaw } = from(),
      d = new Vector3().subVectors(g.at, pos)
    if (target !== at) {
      target = at
      best = 1e9
    }
    if (!at) lined ||= -d.dot(g.way) < -38 && -d.dot(g.way) > -70 && Math.hypot(d.x, d.z) < 75
    const to = !at && !lined ? g.at.clone().addScaledVector(g.way, -55) : g.at,
      off = near(Math.atan2(pos.x - to.x, pos.z - to.z) - yaw),
      flat = Math.hypot(to.x - pos.x, to.z - pos.z),
      rise = to.y - pos.y
    sim.input.steer = clamp(-off * 2.5)
    sim.input.pitch = clamp((-rise / Math.max(12, flat)) * 2.4)
    sim.input.run = hurry && Math.abs(off) < 0.15
    sim.step()
    if (at) {
      const now = Math.hypot(d.x, d.z)
      best = Math.min(best, now)
      if (now > best + 25) {
        misses.push(`gate ${at + 1} by ${best.toFixed(0)} m`)
        break
      }
    }
    for (const x of sim.courses.news.splice(0)) {
      seen.push(x.type)
      if (x.type === 'finish') done = x.time
    }
  }
  return { done, seen, misses }
}
test('an eagle can fly every ring of its course, faster by hurrying', () => {
  const times = [false, true].map(hurry => {
    const { sim, e } = flyer(),
      r = pilot(sim, () => ({ pos: e.pos, yaw: e.yaw }), 180, hurry)
    assert.deepEqual(r.misses, [])
    assert.ok(r.done, r.seen.join())
    assert.equal(r.seen.filter(x => x === 'gate').length, sim.courses.list[0].gates.length - 2)
    return r.done
  })
  console.log(`# eagle ${times.map(clock).join(', hurrying ')}`)
  assert.ok(times[1] < times[0] - 3)
})
test('a worm can be ridden from where it comes up, through every arch', () => {
  const { sim, w } = rider(),
    r = pilot(sim, () => ({ pos: w.head, yaw: w.yaw }), 300)
  console.log(`# worm ${clock(r.done)} ${r.misses} ${r.seen}`)
  assert.deepEqual(r.misses, [])
  assert.ok(r.done)
})
test('rings hang clear of the land, and arches stand on deep sand', () => {
  for (const island of ISLANDS)
    for (const spec of island.courses ?? []) {
      const t = new Terrain(island)
      for (const [n, g] of layCourse(spec, t).gates.entries()) {
        if (spec.ride === 'eagle')
          for (const s of [-1, 0, 1]) {
            const y = Math.max(0, t.heightAt(g.at.x + g.way.z * s * RING, g.at.z - g.way.x * s * RING))
            assert.ok(g.at.y - RING * Math.sqrt(1 - s * s) > y, `ring ${n + 1} of ${spec.name}`)
          }
        else
          for (const s of [-1, 0, 1])
            assert.ok(
              t.isSoft(g.at.x + g.way.z * s * (RING + 2), g.at.z - g.way.x * s * (RING + 2)),
              `arch ${n + 1} of ${spec.name}`,
            )
      }
    }
})
test('the clock needs the reins, the right way through, and every ring in order', () => {
  const { sim, c } = flyer(),
    k = sim.courses,
    [a, b, d] = k.list[0].gates
  const pass = (g: Gate, s = 1, off = 0) => {
    const p = (v: number) =>
      ({
        roost: c.roost,
        perch: null,
        pos: g.at
          .clone()
          .addScaledVector(g.way, v * s)
          .add(new Vector3(0, off, 0)),
      }) as never
    k.step(1 / 120, p(-1))
    k.step(1 / 120, p(1))
  }
  k.run = null
  pass(a, -1)
  assert.equal(k.run, null, 'not backwards')
  pass(a, 1, RING + 1)
  assert.equal(k.run, null, 'not over the top')
  pass(a)
  assert.equal(k.run!.next, 1)
  pass(d)
  assert.equal(k.run!.next, 1, 'none may be skipped')
  pass(b)
  assert.equal(k.run!.next, 2)
  pass(a)
  assert.equal(k.run!.next, 1, 'the start begins again')
  sim.eagles.release(c)
  run(sim, 0.1)
  assert.equal(k.run, null)
  assert.equal(k.news.at(-1)!.type, 'lost')
})
test('the board keeps the best, in order', () => {
  let board: Score[] = []
  for (const [i, t] of [50, 40, 60, 45, 70, 80, 90, 100, 110].entries()) {
    const r = enter(board, { name: 'A', time: t, at: i })
    board = r.board
    if (t === 40) assert.equal(r.place, 0)
    if (t === 110) assert.equal(r.place, -1)
  }
  assert.equal(board.length, PLACES)
  assert.deepEqual(
    board.map(b => b.time),
    [40, 45, 50, 60, 70, 80, 90, 100],
  )
  assert.equal(clock(48.321), '0:48.32')
  assert.equal(clock(65), '1:05.00')
  assert.ok(!isScore({ name: 'x', time: 'soon', at: 1 }) && !isScore(null) && isScore(board[0]))
})
test('a course may go back the way it came', () => {
  const spec = structuredClone(ISLANDS[0].courses![0])
  spec.gates = [
    [100, 40, 0],
    [100, 40, 60],
    [100, 40, 0],
    [60, 40, 0],
  ]
  const sim = new Sim(RAPIER, new Terrain({ ...ISLANDS[0], courses: [spec] })),
    k = sim.courses
  for (const g of k.list[0].gates) {
    assert.ok(Math.abs(g.way.length() - 1) < 1e-6)
    for (const v of [-1, 1])
      k.step(1 / 120, {
        roost: { riding: true },
        perch: null,
        pos: g.at.clone().addScaledVector(g.way, v),
      } as never)
  }
  assert.equal(k.news.at(-1)!.type, 'finish')
})
