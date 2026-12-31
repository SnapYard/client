// What a player built is written out and read back in two ways: the whole world, as it is saved, and one build on its jack, as
// "My builds" keeps it. Here hundreds of builds that nobody would think of go through both, and have to come back the same.
// SEED=7 node --test tests/build-fuzz.test.ts makes other builds. A failure names the seed of the build.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Part, SaveData } from '../src/core/build.ts'
import { boundsOf, COLORS, PARTS, type PartDef } from '../src/core/catalog.ts'
import { isKit, Plan, tidyKit, type KitBuild } from '../src/core/kit.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import { chance, SEED, type Chance } from './chance.ts'
import { run } from './help.ts'

await RAPIER.init()
const BUILDS = Number(process.env.BUILDS) || 240,
  /** So many builds are made in one world, each in place of the last. */
  AT_ONCE = 20

// ---------------------------------------------------------------- making builds
/** Every kind of piece has its turn, and those that work come oftener than one in so many bricks. */
const OPEN = PARTS.filter(d => !d.game && !d.jack),
  WORKING: PartDef[][] = [
    OPEN.filter(d => d.axle),
    OPEN.filter(d => d.wheel),
    OPEN.filter(d => d.seat),
    OPEN.filter(d => d.engine),
    OPEN.filter(d => d.lift),
    OPEN.filter(d => d.joint),
    OPEN.filter(d => d.thrust || d.hover || d.marine),
  ],
  FLAT = OPEN.filter(d => /^(plate|brick)-\d+x\d+$/.test(d.id) && d.w * d.d >= 4),
  AXES = [new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0), new Vector3(0, 0, -1)]
/** How many of each piece went into the builds of this run. */
const used = new Map<string, number>()
/** How they were joined, which ways round they were put, and how many of them on another plane than the ground's. */
const kinds = new Set<string>(),
  turns = new Set<number>()
let tilted = 0

/** Points at a place on a build from somewhere around it, as a player does, and puts a piece there if the game allows it. */
function add(sim: Sim, d: PartDef, by: Chance, on: Part): Part | null {
  const { build, snapper } = sim,
    look = new Orientation()
  look.turn(by.below(8))
  for (let n = by.odds(0.3) ? 1 + by.below(3) : 0; n; n--) look.tip(by.pick(AXES))
  const { pos, quat } = build.worldPose(on.links[by.below(on.links.length)]),
    { min, max } = boundsOf(on.def, quat),
    at = new Vector3(
      min.x + by.next() * (max.x - min.x),
      min.y + by.next() * (max.y - min.y),
      min.z + by.next() * (max.z - min.z),
    ).add(pos),
    a = by.next() * Math.PI * 2,
    // Mostly from above, now and then from below or the side.
    rise = by.odds(0.6) ? 1 + by.next() * 3 : by.next() * 2 - 1,
    dir = new Vector3(Math.cos(a), rise, Math.sin(a)).normalize().negate(),
    from = at.clone().addScaledVector(dir, -9),
    hit = (c: Parameters<typeof sim.isPerson>[0]) => sim.isPerson(c),
    snap = snapper.solve(d, look, snapper.aim(from, dir, 20, hit), from, dir, 20, hit)
  // Only on the build itself: what stands on the ground beside it is no part of it.
  if (!snap?.valid || snap.action !== 'place' || snap.clip === 'ground') return null
  const p = build.place(d.id, by.below(COLORS.length), snap.pose, snap.group, snap.clip)
  if (!p) return null
  if (!build.mechanism(on.links[0]).has(p.links[0])) {
    build.remove(p)
    return null
  }
  used.set(d.id, (used.get(d.id) ?? 0) + 1)
  turns.add(look.heading)
  if (!look.flat) tilted++
  return p
}
/** Sets what a player can set on a piece. */
function tune(sim: Sim, p: Part, by: Chance) {
  const { def: d } = p,
    { build } = sim
  if ((d.thrust || d.lift || d.hover || d.joint?.motor || d.marine === 'motor') && by.odds(0.6))
    build.setChannel(p, 1 + by.below(9))
  if ((d.lift || d.hover || d.thrust) && by.odds(0.6)) p.up = by.odds(0.5)
  if (d.seat)
    for (const key of ['w', 'a', 's', 'd'] as const)
      if (by.odds(0.4)) build.setKey(p, key, [...new Set([1 + by.below(9), 1 + by.below(9)])])
}
/** A build of up to 30 pieces on a jack over the middle of the platform, so many meters up. */
function make(sim: Sim, by: Chance, up: number): Part[] {
  const { build } = sim,
    parts: Part[] = [],
    ground = sim.terrain.heightAt(0, 0) + up,
    jack = build.place(
      'jack',
      by.below(COLORS.length),
      { pos: new Vector3(0, ground, 0), quat: new Orientation().quaternion() },
      null,
      'ground',
    )!
  parts.push(jack)
  sim.step() // what was just put down can be pointed at after a step
  // A floor of a few plates first, or most of what follows would find no room.
  const wanted = 6 + by.below(25)
  for (let tries = 0; parts.length < wanted && tries < wanted * 6; tries++) {
    const d = parts.length < 4 ? by.pick(FLAT) : by.odds(0.45) ? by.pick(by.pick(WORKING)) : by.pick(OPEN),
      axles = d.wheel ? parts.filter(p => p.def.axle) : [],
      on = parts.length === 1 ? jack : axles.length ? by.pick(axles) : by.pick(parts.slice(1)),
      p = add(sim, d, by, on)
    if (!p) continue
    tune(sim, p, by)
    parts.push(p)
    sim.step()
  }
  return parts
}

// ---------------------------------------------------------------- comparing
/** All there is to say of some pieces, each called by its place in the list. */
function tell(sim: Sim, parts: Part[]) {
  const name = new Map(parts.map((p, i) => [p, `${i} ${p.def.id}`])),
    groups = new Map<unknown, string[]>()
  for (const p of parts)
    p.links.forEach((l, i) => groups.set(l.group, [...(groups.get(l.group) ?? []), `${name.get(p)}/${i}`]))
  return {
    poses: parts.map(p => sim.build.worldPose(p.links[0])),
    pieces: parts.map(p => {
      const keys = Object.entries(p.keys ?? {}).filter(([, v]) => v?.length)
      return `${name.get(p)}: color ${p.color}, up ${p.up}, channel ${p.channel ?? 0}, keys ${JSON.stringify(keys.sort())}, mounted ${p.mounted}, joint ${!!p.joint}, ground ${p.ground}`
    }),
    joins: [...new Set(parts.flatMap(p => p.edges))]
      .map(
        e =>
          `${[e.a, e.b]
            .map(l => `${name.get(l.part)}/${l.index}`)
            .sort()
            .join(' to ')}, ${e.studs} by ${e.kind}`,
      )
      .sort(),
    bodies: [...groups].map(([g, all]) => `${(g as Part['links'][0]['group']).fixed} ${all.sort().join(' + ')}`).sort(),
  }
}
type Told = ReturnType<typeof tell>
/** Says only what differs: a whole build is more than anybody reads. */
function same(now: Told, was: Told, what: string) {
  for (const k of ['pieces', 'joins', 'bodies'] as const) {
    const lost = was[k].filter(x => !now[k].includes(x)),
      extra = now[k].filter(x => !was[k].includes(x))
    if (lost.length || extra.length || now[k].length !== was[k].length)
      assert.fail(
        `${what}: the ${k} differ\n  was: ${lost.slice(0, 4).join('\n       ')}\n  now: ${extra.slice(0, 4).join('\n       ')}`,
      )
  }
  was.poses.forEach(({ pos, quat }, i) => {
    const off = pos.distanceTo(now.poses[i].pos),
      turned = quat.angleTo(now.poses[i].quat)
    assert.ok(off < 1e-5 && turned < 1e-4, `${what}: ${was.pieces[i]} is ${off} m off, and turned by ${turned}`)
  })
}
const all = (sim: Sim) => [...sim.build.parts.values()]
const written = <T>(v: T) => JSON.parse(JSON.stringify(v)) as T
/** How far each piece is from its like in the other world. One that is only in one of them is 99 m off. */
const apart = (a: Sim, of: Part[], b: Sim, like: Part[]) =>
  of.map((p, i) => {
    const here = a.build.parts.has(p.id),
      there = b.build.parts.has(like[i].id)
    if (!here || !there) return here === there ? 0 : 99
    return a.build.worldPose(p.links[0]).pos.distanceTo(b.build.worldPose(like[i].links[0]).pos)
  })

/** Which of the pieces is the seat that a machine is driven from. */
const drives = (sim: Sim, parts: Part[]) => {
  const seat = sim.vehicles.machineOf(parts[0])?.seat
  return seat ? parts.indexOf(seat) : -1
}

test(`${BUILDS} builds come back whole out of a saved world and out of "My builds", and go on as they were`, () => {
  const land = () => new Terrain('island', [])
  let sizes = 0
  const drift: number[] = []
  for (let first = 0; first < BUILDS; first += AT_ONCE) {
    const home = new Sim(RAPIER, land()),
      saved = new Sim(RAPIER, land()),
      kits = new Sim(RAPIER, land())
    for (let n = first; n < Math.min(BUILDS, first + AT_ONCE); n++) {
      const seed = SEED * 100_003 + n,
        which = `SEED=${SEED}, build ${n}`,
        by = chance(seed),
        // Every other one so high that it falls for a second and touches nothing. Among the rest some hold on to the ground.
        high = n % 2 === 0
      for (const s of [home, saved, kits]) s.build.clear()
      make(home, by, high ? 200 * PLATE : 0)
      // In the order that a build is kept in: as its pieces were put in.
      const jack = all(home).find(p => p.def.jack)!,
        parts = [...new Set([...home.build.mechanism(jack.links[0])].map(l => l.part))].sort((a, b) => a.id - b.id),
        was = tell(home, parts)
      assert.equal(parts.length, home.build.parts.size, `${which}: it hangs together`)
      sizes += parts.length
      for (const p of parts) for (const e of p.edges) kinds.add(e.kind)

      // The whole world, saved and loaded.
      const data: SaveData = written(home.build.save())
      saved.build.load(data)
      const theirs = parts.map(p => saved.build.parts.get(p.id)!)
      same(tell(saved, theirs), was, `${which}: saved and loaded`)
      assert.deepEqual(written(saved.build.save()), data, `${which}: saved again`)

      // One build, kept and put down again in the same place.
      if (parts.length < 2) continue
      const kit: KitBuild = written(home.build.pack(jack.links[0])!),
        foot = jack.links[0].pos
      assert.ok(isKit({ ...kit, id: 'a', name: 'b', at: 0 }), `${which}: it can be read back`)
      assert.deepEqual(written(tidyKit(kit)), kit, `${which}: nothing is lost when it is tidied`)
      const copies = kits.build.stamp(new Plan(kit), foot)
      same(tell(kits, copies), was, `${which}: put down again`)
      assert.deepEqual(written(kits.build.pack(copies[0].links[0])), kit, `${which}: kept again`)

      // Off its jack, for a second. First what fills or folds on the jack comes to rest. Of what lands only the start is
      // compared: which corner of a heap gives way first hangs on the last digit of a number.
      const jacks = [jack, saved.build.parts.get(jack.id)!, copies[parts.indexOf(jack)]]
      const lists = [parts, theirs, copies]
      let driver: number | undefined
      ;[home, saved, kits].forEach((s, i) => {
        run(s, 1.6)
        driver ??= drives(s, lists[i])
        assert.equal(drives(s, lists[i]), driver, `${which}: another seat drives`)
        s.build.release(jacks[i].links[0])
        run(s, high ? 1 : 0.1)
      })
      const one = Math.max(...apart(home, parts, saved, theirs)),
        two = Math.max(...apart(home, parts, kits, copies)),
        simple = !parts.some(p => p.def.joint || p.def.lift)
      assert.ok(Math.max(one, two) < (simple ? 0.001 : 0.5), `${which}: a second later it is ${one} and ${two} m off`)
      drift.push(one, two)
    }
  }
  // Balloons that jostle and halves that rub on a hinge push each other in the order they were made in, so a few of those
  // builds come out a little apart.
  const off = drift.filter(d => d > 0.001).length
  assert.ok(off <= drift.length * 0.05, `${off} of ${drift.length} are more than a millimeter off after a second`)
  // That all this was tried at all: other pieces, other ways around, and every way of holding on.
  assert.ok(sizes / BUILDS > 10, `builds of ${sizes / BUILDS} pieces`)
  if (BUILDS >= 200) assert.ok(used.size > OPEN.length * 0.9, `only ${used.size} of ${OPEN.length} pieces were used`)
  assert.equal(turns.size, 8)
  assert.ok(tilted > BUILDS / 2, `${tilted} pieces lie on their side or upside down`)
  assert.deepEqual([...kinds].sort(), ['clip', 'pin', 'stud'])
})
