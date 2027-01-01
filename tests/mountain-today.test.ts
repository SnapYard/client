// What a player does at the mountain of Green Isle from now on stays where they put it. Only what was left in that sea before there was a
// mountain is set down beside it, once, and what is where the turtle comes to rest.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import type { Link, Part } from '../src/core/build.ts'
import { boatKit } from '../src/core/boatyard.ts'
import { def } from '../src/core/catalog.ts'
import { fromTheRock, fromTheShallows } from '../src/core/from-the-rock.ts'
import { HOME } from '../src/core/island.ts'
import { Plan } from '../src/core/kit.ts'
import { Orientation } from '../src/core/orientation.ts'
import { quay, RISEN, rocks } from '../src/core/sanctuary.ts'
import { anchor, guardian, shallows } from '../src/core/shallows.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STEP, STUD } from '../src/core/units.ts'
import type { Place } from '../src/game/store.ts'
import RAPIER from './physics.ts'
import { game, page } from './saves-page.ts'

const { store, visit } = await game(),
  site = HOME.sanctuary!,
  [X, Z] = site.at,
  pier = quay(site),
  stones = rocks(site).map(r => ({ r, shape: new RAPIER.Cuboid(r.w / 2, r.h / 2, r.d / 2) })),
  LEVEL = new Quaternion(),
  copy = <T>(o: T): T => JSON.parse(JSON.stringify(o)),
  fresh = () => new Sim(RAPIER, new Terrain('island')),
  run = (sim: Sim, seconds: number) => {
    for (let i = 0; i < seconds / STEP; i++) sim.step()
  },
  at = (sim: Sim, id: number) => sim.build.worldPose(sim.build.parts.get(id)!.links[0]).pos,
  place = (sim: Sim, more: Partial<Place> = {}): Place =>
    copy({
      build: sim.build.save(),
      at: [0, 4, 9],
      yaw: 1,
      stocked: [...sim.terrain.offshore.map(o => o.spec.id), RISEN],
      ...more,
    })
function boat(sim: Sim, x: number, y: number, z: number, jacked = false) {
  sim.terrain.ensure(x, z, 20)
  const seat = sim.build.stamp(new Plan(boatKit(sim, 'launch')!, 0), new Vector3(x, y, z)).find(p => p.def.seat)!
  if (!jacked) sim.build.release(seat.links[0])
  return seat
}
/** How deep any of these is in a stone, in meters. */
function depth(sim: Sim, links: Iterable<Link>) {
  let most = 0
  for (const l of links) {
    const { pos, quat } = sim.build.worldPose(l)
    for (const q of sim.build.queryShapes(l.part.def)) {
      if ((q.link ?? 0) !== l.index) continue
      const middle = q.pos.clone().applyQuaternion(quat).add(pos)
      for (const { r, shape } of stones) {
        if (Math.abs(middle.x - r.x) > r.w / 2 + 6 || Math.abs(middle.z - r.z) > r.d / 2 + 6) continue
        const hit = q.shape.contactShape(middle, quat.clone().multiply(q.quat), shape, r, LEVEL, 0)
        if (hit) most = Math.max(most, -hit.distance)
      }
    }
  }
  return most
}

test('a piece in hand goes nowhere into the mountain or on it: not on the pier, the landing, the cliff or the roof', () => {
  const sim = fresh()
  sim.step()
  let looked = 0
  for (const id of ['brick-2x4', 'plate-2x4', 'jack', 'seat'].filter(id => {
    try {
      return !!def(id)
    } catch {
      return false
    }
  }))
    // prettier-ignore
    for (const [from, to] of [
      [[pier.x + 5, pier.y + 2, pier.z], [pier.x + 7, pier.y, pier.z]],
      [[pier.x + 12, pier.y + 2, pier.z], [pier.x + 17, pier.y, pier.z]],
      [[pier.x - 4, 2, pier.z - 20], [pier.x + 60, 2, pier.z - 20]],
      [[X, 40, Z], [X, 0, Z]],
      [[X + 8, 45, Z + 30], [X + 9, 0, Z + 31]],
    ] as [number[], number[]][]) {
      const eye = new Vector3(...from),
        dir = new Vector3(...to).sub(eye).normalize(),
        aim = sim.snapper.aim(eye, dir, 60)
      assert.ok(aim && !aim.link, `${id} points at the mountain from ${from}`)
      const snap = sim.snapper.solve(def(id), new Orientation(), aim, eye, dir, 60)
      assert.ok(!snap?.valid, `${id} from ${from}`)
      looked++
    }
  assert.ok(looked >= 10)
})

test('a piece on something that stands beside the rock, and a build on its jack, are refused as soon as they would touch it', () => {
  const sim = fresh(),
    plan = new Plan(boatKit(sim, 'launch')!, 0)
  sim.step()
  let free = 0,
    refused = 0,
    brick = 0
  // Along the whole of the west face, a stud at a time.
  for (let z = Z - 60; z < Z + 60; z += 7.1)
    for (let x = pier.x - 14; x < X; x += STUD * 2) {
      const spot = new Vector3(Math.round(x / STUD) * STUD, -6.4, Math.round(z / STUD) * STUD),
        stop = sim.build.blocked(plan, spot),
        low = { pos: spot.clone().setY(1), quat: LEVEL },
        no = sim.build.overlaps(def('brick-2x4'), low)
      const depthOf = (d: ReturnType<typeof def>, pos: Vector3, quat: Quaternion) => {
        let most = 0
        for (const q of sim.build.queryShapes(d))
          for (const { r, shape } of stones) {
            const hit = q.shape.contactShape(
              q.pos.clone().applyQuaternion(quat).add(pos),
              quat.clone().multiply(q.quat),
              shape,
              r,
              LEVEL,
              0,
            )
            if (hit) most = Math.max(most, -hit.distance)
          }
        return most
      }
      if (!stop) {
        free++
        for (const p of plan.parts) assert.ok(depthOf(def(p.def), p.pos.clone().add(spot), p.quat) < 0.03)
      } else refused++
      if (!no) assert.ok(depthOf(def('brick-2x4'), low.pos, LEVEL) < 0.03)
      else brick++
      if (stop && no) break
    }
  assert.ok(free > 20 && refused > 10 && brick > 5, `${free} ${refused} ${brick}`)
})

/** Sends a build off and says how deep it was at worst, and at the end. */
function crash(sim: Sim, seat: Part, v: Vector3, seconds: number) {
  const links = [...sim.build.mechanism(seat.links[0])]
  for (const body of new Set(links.map(l => l.group.body))) body.setLinvel(v, true)
  let worst = 0,
    met = false
  const all = links.map(l => l)
  for (let i = 0; i < seconds / STEP; i++) {
    sim.step()
    const x = at(sim, seat.id).x
    if (x > pier.x - 14 && i % 2 === 0) worst = Math.max(worst, depth(sim, all))
    met ||= sim.build.debris().length > 0 || seat.links[0].group.body.linvel().x < 0
  }
  return { worst, end: depth(sim, all), met }
}
test('a boat and a plane that are driven hard into the cliff do not end up in it, and are never moved for it', () => {
  const said: string[] = []
  for (const speed of [17, 40]) {
    const sim = fresh(),
      b = boat(sim, pier.x - 16, 0, Z + 32)
    run(sim, 0.5)
    const { worst, end, met } = crash(sim, b, new Vector3(speed, 0, 0), 3)
    said.push(`boat at ${speed} m/s: ${worst.toFixed(3)} m at worst, ${end.toFixed(3)} m at rest`)
    assert.ok(met, 'it did hit')
    assert.ok(end < 0.1)
  }
  const sim = fresh()
  startersOf(sim.terrain.island).flyer(sim, 0, 0)
  const m = [...sim.build.parts.values()].find(p => p.def.seat)!
  sim.build.release(m.links[0])
  const from = at(sim, m.id).clone()
  for (const body of new Set([...sim.build.mechanism(m.links[0])].map(l => l.group.body))) {
    const t = body.translation()
    body.setTranslation({ x: t.x - from.x + pier.x - 10, y: t.y - from.y + 14, z: t.z - from.z }, true)
  }
  const { worst, end } = crash(sim, m, new Vector3(70, 0, 0), 3)
  said.push(`plane at 70 m/s: ${worst.toFixed(3)} m at worst, ${end.toFixed(3)} m at rest`)
  assert.ok(end < 0.1)
  console.log(said.join('\n'))
})

test('whatever is in the rock in a world of today stays there, however it came to be, and an old one is moved once', () => {
  const sim = fresh(),
    b = boat(sim, X, 0, Z),
    was = at(sim, b.id).clone()
  assert.ok(fromTheRock(sim, sim.build.save()), 'it is in the rock')
  const today = visit('island', place(sim))
  assert.ok(at(today.sim, b.id).distanceTo(was) < 1e-3, 'not moved')
  const old = visit('island', place(sim, { stocked: sim.terrain.offshore.map(o => o.spec.id) }))
  const once = at(old.sim, b.id).clone()
  assert.ok(once.distanceTo(was) > 5)
  assert.ok(old.yard.stocked.includes(RISEN))
  assert.ok(old.game.save())
  page.said.length = 0
  const again = visit('island', store.read().places!.island)
  assert.ok(at(again.sim, b.id).distanceTo(once) < 1e-3)
  assert.deepEqual(page.said, [], 'and nothing is said a second time')
})

test('a new world and a copy that was put aside say which they are, and an older version of the game forgets it', () => {
  const { yard } = visit('island', {})
  assert.ok(yard.stocked.includes(RISEN))
  // What that version did with the names it reads: it kept those that it knows.
  const known = new Sim(RAPIER, new Terrain({ ...HOME, sanctuary: undefined }))
  assert.equal(
    known.terrain.offshore.some(o => o.spec.id === RISEN || o.spec.puzzles?.some(p => p.id === RISEN)),
    false,
  )
})

test('builds against the cliff, on the roof and on the pier are not in the rock', () => {
  const sim = fresh(),
    berth = boat(sim, pier.x + 4.48, 0, pier.z + pier.width / 2 + 3.73),
    top = boat(sim, X, 29, Z)
  const brick = sim.build.toss('brick-2x4', 1, new Vector3(pier.x + 6, pier.y + 1, pier.z), new Vector3())!
  run(sim, 6)
  assert.equal(fromTheRock(sim, sim.build.save()), null)
  assert.ok(depth(sim, [...berth.links, ...top.links, ...brick.links]) < 0.03)
})

test('from wherever one lands on the mountain one can walk down, and Home answers there', () => {
  // Every half meter of it: where one can stand, and from where one gets to a place that leads down. The rest is a trap.
  const CELL = 0.5,
    WIDE = 0.4,
    TALL = 1.9,
    JUMP = 1.4,
    N = 300,
    floors: number[][] = [],
    all = rocks(site).map(r => ({ r, foot: r.y - r.h / 2, top: r.y + r.h / 2 }))
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const x = X + (i - N / 2) * CELL,
        z = Z + (j - N / 2) * CELL,
        here = all.filter(({ r }) => Math.abs(x - r.x) < r.w / 2 + WIDE && Math.abs(z - r.z) < r.d / 2 + WIDE)
      floors.push([0, ...here.map(h => h.top)].filter(y => !here.some(h => h.foot < y + TALL && h.top > y + 0.05)))
    }
  const good = floors.map(f => new Set(f.filter(y => y < 3.5))),
    queue = good.flatMap((g, k) => [...g].map(y => [k, y]))
  for (let q = queue.pop(); q; q = queue.pop()) {
    const [k, y] = q
    for (const n of [k - N, k + N, k % N ? k - 1 : -1, k % N < N - 1 ? k + 1 : -1])
      for (const from of floors[n] ?? []) {
        // Down as far as they like, with nothing in the way, and up by what a jump does.
        const roomy = !floors[k].some(f => f > y && f <= from + JUMP)
        if (good[n].has(from) || y - from > JUMP || !roomy) continue
        good[n].add(from)
        queue.push([n, from])
      }
  }
  const high = floors.flatMap((f, k) => f.filter(y => y > 20).map(y => [k, y] as const)),
    traps = high.filter(([k, y]) => !good[k].has(y))
  console.log(`${high.length} places to stand up there, ${traps.length} without a way down`)
  assert.ok(high.length > 20000)
  assert.deepEqual(
    traps.slice(0, 12).map(([k, y]) => [(Math.floor(k / N) - N / 2) * CELL, y, ((k % N) - N / 2) * CELL]),
    [],
  )
  // And by the character itself, through the halls and off the edge.
  const sim = fresh(),
    c = sim.character
  for (const way of [1, -1]) {
    c.teleport(new Vector3(X, 62, Z))
    c.vel.set(0, 0, 0)
    sim.input.x = 0
    run(sim, 4)
    assert.ok(c.pos.y > 20)
    assert.equal(sim.homeward.refuses({ id: 0, seat: null }), '')
    sim.input.x = way
    for (let i = 0; i < 40 / STEP && !c.swimming && c.pos.y > 3.5; i++) {
      // Over the low walls at the edge.
      sim.input.jump = i % 90 < 8
      sim.step()
    }
    sim.input.jump = false
    assert.ok(c.swimming || c.pos.y < 3.5, `${c.pos.toArray()}`)
  }
})

const turtle = new Vector3(X + guardian.out, 0, Z)
test('a boat where the turtle comes to rest is set down beside it, and whoever sat in it sits there still', () => {
  const sim0 = fresh(),
    b = boat(sim0, turtle.x, 0, turtle.z),
    far = boat(sim0, 400, 0, -100)
  run(sim0, 2)
  const v = visit('island', place(sim0, { seat: b.id, at: at(sim0, b.id).toArray() })),
    { sim, yard, driver } = v,
    was = at(sim, b.id).clone(),
    there = at(sim, far.id).clone(),
    n = sim.build.parts.size
  page.said.length = 0
  yard.clearShallows()
  const now = at(sim, b.id).clone()
  assert.ok(now.distanceTo(was) > 5 && now.distanceTo(was) < 70, `${now.distanceTo(was)} m`)
  assert.ok(Math.abs(now.y - was.y) < 1e-3)
  assert.ok(at(sim, far.id).distanceTo(there) < 1e-3)
  assert.equal(sim.build.parts.size, n)
  assert.equal((driver.machine!.seat as Part).id, b.id)
  assert.match(page.said.join(), /turtle/)
  anchor(sim, site)
  run(sim, 4)
  assert.ok(Math.abs(at(sim, b.id).y) < 1.5, 'afloat')
  assert.equal(sim.build.mechanism(sim.build.parts.get(b.id)!.links[0]).size, sim0.build.mechanism(b.links[0]).size)
})
test('what stands on the turtle, or beside it, stays, and a swimmer who is where it comes gets out', () => {
  const sim = fresh()
  anchor(sim, site)
  const top = boat(sim, turtle.x, 26, turtle.z)
  run(sim, 5)
  assert.ok(at(sim, top.id).y > 8, 'it lies on it')
  assert.equal(fromTheShallows(sim, new Vector3(0, 4, 9)), null)
  const swims = fromTheShallows(sim, new Vector3(turtle.x, -0.9, turtle.z))!
  assert.ok(swims.me && !swims.moved)
  for (const r of shallows(site))
    assert.ok(Math.abs(swims.me.x - r.x) > r.w / 2 || Math.abs(swims.me.z - r.z) > r.d / 2 || r.tip)
})
