import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { boatKit, foundBoat, marineKit } from '../src/core/boatyard.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, DESTINATIONS, findKey, type Destination } from '../src/core/destination.ts'
import { FIND_MODELS, MODELS, SITES } from '../src/core/models.ts'
import { Resident } from '../src/core/people.ts'
import { stock } from '../src/core/pit.ts'
import { prizes, worn } from '../src/core/prizes.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'

await RAPIER.init()
const at = (path: string) => new URL(`../${path}`, import.meta.url),
  gull = JSON.parse(readFileSync(at('tests/fixtures/gull-rock.json'), 'utf8')) as Destination,
  volcano = DESTINATIONS.find(d => d.id === 'volcano-island')!
const sha = (a: ArrayBufferView) =>
  createHash('sha256')
    .update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    .digest('hex')
// oxlint-disable-next-line typescript/no-explicit-any -- these tests break a destination in ways its type forbids
const changed = (f: (d: any) => void, from = gull) => {
  const d = structuredClone(from)
  f(d)
  return d as Destination
}
// oxlint-disable-next-line typescript/no-explicit-any -- as above
const wrong = (f: (d: any) => void) => checkDestination(changed(f))
// oxlint-disable-next-line typescript/no-explicit-any -- as above
const stands = (f: (d: any) => void) => surveyDestination(changed(f))

test('every destination file is sound, is named after its id, and stands well on its own land', () => {
  assert.equal(new Set(DESTINATIONS.map(d => d.id)).size, DESTINATIONS.length)
  for (const d of [...DESTINATIONS, gull]) {
    const from =
      d === gull ? 'tests/fixtures/gull-rock.json, which keeps its own place in the sea: put yours elsewhere' : d.id
    assert.deepEqual(checkDestination(d), [], from)
    assert.deepEqual(surveyDestination(d), [], d.id)
  }
  for (const d of DESTINATIONS)
    assert.ok(
      existsSync(at(`islands/destinations/${d.id}.json`)),
      `islands/destinations/${d.id}.json: name it after its id`,
    )
})

test('there is a model for every landmark, plant and thing to find that a file can name', () => {
  const inside = (file: string) => {
    const g = readFileSync(at(`public/assets/${file}.glb`))
    return new Set(
      (JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12)).toString()) as { nodes: { name: string }[] }).nodes.map(
        n => n.name,
      ),
    )
  }
  const has = (names: Set<string>, kinds: string[], finds: readonly string[]) => {
    for (const kind of kinds) for (const lod of [0, 1]) assert.ok(names.has(`${kind}@${lod}`), kind)
    for (const model of finds) assert.ok(names.has(model), model)
  }
  has(inside('voyage'), Object.keys(SITES), FIND_MODELS)
  for (const m of MODELS) has(inside(m.pack), Object.keys(m.sites), [...(m.finds ?? []), ...Object.keys(m.doors ?? {})])
})

// Pinned so that nothing moves by accident. The Cinder Forge reshaped the west shore and cleared the plants under
// its walls; every landmark that stood before it still stands.
test('Volcano Island is, tile for tile, the island with the Cinder Forge on it', () => {
  // With nowhere else to sail to: another place puts buoys and plants of its own into the same sea.
  const t = new Terrain('island', [volcano]),
    v = t.offshore[0]
  assert.equal(sha(v.level), 'e98d223024e668ec68e5c2c18a5ff080ba18caa50ed8959f81fba3a8308deb3a')
  assert.equal(sha(v.color), 'a222aadd4b1ad6fedc9d087d6e7e7dae6d4e8bf04b89a960070e4b215110bd70')
  const count = (kind: string) => t.coast.filter(s => s.key === kind).length
  assert.deepEqual(
    [
      'jetty',
      'buoyRed',
      'buoyGreen',
      'grotto',
      'castaway',
      'windsock',
      'taxi',
      'geode',
      'forge',
      'forgeHall',
      'forgeDock',
      'columns',
      'coconut',
      'ginger',
    ].map(count),
    [2, 5, 5, 1, 1, 1, 22, 10, 1, 1, 1, 67, 138, 149],
  )
  const s = new Sim(RAPIER, t)
  stock(s)
  // 47 pieces lay about the island before the forge; the other 99 are the casting floor.
  assert.equal(s.build.parts.size, 146)
  assert.deepEqual(
    ['launch', 'raft', foundBoat('volcano-island', 'plans')].map(b => boatKit(s, b)!.parts.length),
    [20, 8, 23],
  )
})

test('the checker says plainly what is wrong, whatever it is given', () => {
  for (const junk of [null, 3, 'x', [], {}, { id: 'x' }, JSON.parse('{"__proto__": {"id": "x"}}')])
    assert.ok(checkDestination(junk).length, JSON.stringify(junk))
  const first = (f: Parameters<typeof wrong>[0], says: RegExp) => assert.match(wrong(f).join('\n'), says)
  first(d => (d.id = 'Gull Rock'), /^id should be lower-case letters, numbers and dashes/)
  // What code or another file names is one word, and the message says so: a dash is what it refuses.
  first(d => (d.land.forms[0].name = 'tuning-fork'), /land\.forms\[0\]\.name should be one word .* like tuningFork/)
  first(d => (d.land.base = '3'), /land\.base should be a number/)
  first(d => (d.at = [100, 0]), /at is on the island: go at least 410 m out/)
  first(d => (d.at = [-560.3, -420]), /off the ground grid/)
  first(d => (d.at = volcano.at.map((n: number) => n + 70)), /Volcano Island is in the way/)
  first(d => (d.world = 'atlantis'), /there is no island called atlantis/)
  first(d => (d.world = 'siege-isles'), /needs a pier before anywhere can be reached from it/)
  first(d => (d.world = 'desert'), /Amber Reach is dry: leave out pier, and use a landing/)
  first(d => (d.ground[0].ground = 'gold'), /ground\[0\]: gold is not in surfaces/)
  first(d => (d.ground[0].in = 'meadow'), /there is no shape called meadow/)
  first(d => (d.ground[0].in = 'green.lines'), /a flat has no parts/)
  first(d => d.ground.push({ ground: 'sand', height: { below: 2 } }), /the last ground rule should only name a ground/)
  first(d => d.land.forms.push({ ...d.land.forms[0] }), /two shapes in land.forms have the same name/)
  first(d => (d.land.forms[0].shape = 'canyon'), /land\.forms\[0\]/)
  first(d => (d.sites[0].kind = 'lighthouse'), /sites\[0\]\.kind/)
  first(d => (d.scatter.plants[0].on = ['snow']), /scatter: snow is not in surfaces/)
  first(d => (d.builds[0].pieces[0][0] = 'brick-9x9'), /there is no piece called brick-9x9/)
  first(d => (d.builds[0].pieces[0][1] = 'Mauve'), /there is no color called Mauve/)
  first(d => (d.builds[0].pieces[0][2] = 0.3), /whole or half studs/)
  first(d => (d.builds[0].prefab = 'hangar'), /a build needs either a prefab or pieces/)
  first(d => delete d.finds[0].outfit, /the find feather needs either an outfit or a build/)
  first(d => d.finds[1].build.pieces.shift(), /the build Gull Skiff needs a jack to stand on/)
  first(d => (d.finds[1].id = 'feather'), /two finds are called feather/)
  first(d => (d.finds[0].model = 'chest'), /finds\[0\]\.model/)
  first(d => (d.finds[0].outfit.look.hat = 'cinder'), /hat is not a part of the figure/)
  first(d => (d.people[0].look.shirt = 'sailor puce'), /there is no color called puce/)
  first(d => (d.people[1].id = 'marlo'), /two people are called marlo/)
  first(d => (d.people[1].quest.rings = []), /people\[1\]\.quest\.rings/)
  first(d => (d.extra = 1), /extra/)
  // Whoever has the wrong word is given the right ones.
  first(d => (d.builds[0].pieces[0][0] = 'Boat Deck 8×14'), /no piece called Boat Deck 8×14\. Like it are: boat-deck, /)
  first(
    d => (d.builds[0].pieces[0][0] = 'lighthouse'),
    /no piece called lighthouse\. The ids are in src\/core\/catalog\//,
  )
  first(d => (d.builds[0].pieces[0][1] = 'Gray'), /no color called Gray\. There is: Red, .*Light Gray, Dark Gray/)
  first(d => (d.people[0].look.shirt = 'sailor puce'), /no color called puce for it\. There is: .*navy/)
  first(d => (d.finds[1].outfit = d.finds[0].outfit), /the find skiff needs either an outfit or a build, not both/)
  first(
    d => (d.at = [volcano.at[0] - 210, volcano.at[1] - 210]),
    /keep 250 m between .*, east to west or north to south/,
  )
  first(
    d => d.builds.push({ x: 26.6, z: 0, plates: 10, pieces: [['brick-1x1', 'Red', 0, 0, 0]] }),
    /^builds\[1\]: the brick-1x1 at 0, 0, 0 has no stud .* These are of its middle: at 0\.5, 0, 0\.5 it has one$/,
  )
})

test('the survey of the land says what stands badly, and what number to use', () => {
  assert.match(
    stands(d => (d.finds[0].at[1] = 20))[0],
    /the find feather is 11\.6 m above the ground\. Its height should be about 8\.8 m/,
  )
  assert.match(stands(d => (d.finds[1].at = [70, 1, 0]))[0], /the find skiff is in the sea/)
  assert.match(
    stands(d => d.people[0].walk.push([60, 0]))[0],
    /Marlo has a step of|Marlo would walk into the sea at 60, 0/,
  )
  assert.match(stands(d => (d.people[0].walk[1] = [-10, 6])).join('\n'), /Marlo has a step of \d/)
  assert.match(
    stands(d => (d.people[1].quest.rings[0] = [26, 0, 0, 1]))[0],
    /ring 1 of Round the rock is not over deep water/,
  )
  assert.match(stands(d => (d.people[1].quest.rings[0][3] = 0))[0], /its way through should be 1 long/)
  assert.match(stands(d => (d.builds[0].plates = 30))[0], /a build is 30 plates up, and the ground at .* is 10/)
  // One that was meant to stand on another build is told which it is, and where its pieces belong.
  assert.match(
    stands(d => d.builds.push({ ...d.builds[0], plates: 14 }))[0],
    /^builds\[1\]: .* is 10\. Give it plates 10\. What stands on other pieces goes in their entry, after them$/,
  )
  assert.match(
    stands(d => (d.pier.at = [30.1, 0])).join('\n'),
    /pier: (the water beside it is only .* deep|beside it is land, .* above the sea)/,
  )
  assert.match(stands(d => (d.pier.at = [100.1, 0]))[0], /pier: there is no land 30 m in from it/)
})

test('two destinations share one sea: land, piers, crossings, pieces, boats, people and prizes for each', () => {
  const t = new Terrain('island', [volcano, gull]),
    [v, g] = t.offshore,
    s = new Sim(RAPIER, t),
    c = s.character
  assert.deepEqual(
    t.piers.map(p => [p.name, p.land?.spec.id ?? null]),
    [
      ['Lighthouse Pier', null],
      ['Cinder Pier', 'volcano-island'],
      ['Gull Pier', 'gull-rock'],
    ],
  )
  assert.equal(
    sha(v.level),
    'e98d223024e668ec68e5c2c18a5ff080ba18caa50ed8959f81fba3a8308deb3a',
    'a neighbor changes nothing',
  )
  assert.equal(t.landAt(g.x - 10, g.z + 6), g)
  assert.equal(t.landAt(v.x, v.z), v)
  assert.equal(t.landAt(0, 0), null)
  assert.equal(t.heightAt(g.x - 10, g.z + 6), 8.4)
  assert.ok(t.heightAt((g.x + v.x) / 2, (g.z + v.z) / 2) > 0, 'the island itself is between them')
  // A jetty and a pair of buoys at each pier. Only the straight way over open water is buoyed and charted:
  // Gull Rock is behind the island.
  const count = (kind: string) => t.coast.filter(q => q.key === kind).length
  assert.equal(count('jetty'), 3)
  assert.equal(count('buoyRed'), 6)
  assert.deepEqual(
    t.routes.map(r => r.map(p => p.name)),
    [['Lighthouse Pier', 'Cinder Pier']],
  )
  assert.equal(t.crossing, t.routes[0])
  assert.ok(
    t.coast.every(q => !q.key.startsWith('buoy') || t.heightAt(q.x, q.z) < -1),
    'no buoy on dry land',
  )
  assert.ok(t.coast.some(q => q.key === 'windsock' && Math.hypot(q.x - g.x - 21, q.z - g.z + 5.6) < 0.01))
  assert.ok(t.coast.some(q => q.key === 'coconut' && t.landAt(q.x, q.z) === g))

  // Solid ground, working studs and its own pieces on the second one too.
  assert.deepEqual(stock(s), ['volcano-island', 'volcano-island/casting-floor', 'gull-rock'])
  assert.equal(s.build.parts.size, 148)
  c.teleport(new Vector3(g.x + 26, 6, g.z + 5))
  run(s, 1.5)
  assert.ok(Math.abs(c.pos.y - 1.4) < 0.15 && c.grounded, 'stands on the green')

  // Its find is a boat that anybody at a pier can put in the water, by its full name.
  const skiff = foundBoat('gull-rock', 'skiff'),
    kit = boatKit(s, skiff)!
  assert.ok(marineKit(kit) && kit.parts.length === 6)
  assert.equal(boatKit(s, 'gull-rock/feather'), undefined)
  const pier = g.pier!,
    visitor = { id: 3, pos: new Vector3(pier.x, pier.y, pier.z), seat: null },
    before = s.build.parts.size
  assert.equal(act(s, visitor, { do: 'launch', boat: skiff }).why, '')
  assert.equal(s.build.parts.size, before + 5, 'afloat, with its jack let go')

  // Somebody with nothing to ask only greets. Somebody with one ring is helped by one pass.
  const [marlo, wren] = g.spec.people!.map(p => new Resident(g, p))
  assert.equal(marlo.quest, undefined)
  assert.ok(Math.abs(marlo.body.pos.y - 1.4) < 0.2)
  const quest = wren.quest!
  assert.ok(quest.accept())
  c.swimming = true
  c.pos.set(quest.rings[0].x, 0.2, quest.rings[0].z)
  assert.equal(quest.pass(c, false)?.n, 0)
  assert.equal(quest.state, 'ready')
  assert.ok(quest.collect())
  assert.equal(quest.keys.reward, 'gull-rock/wren/reward')

  // What can be earned, with the people's thanks first, and what it lets you wear.
  const all = prizes([volcano, gull])
  assert.deepEqual(
    all.map(p => [p.place, p.name, p.key]),
    [
      ['Volcano Island', 'Harbor Pilot', 'volcano-island/finn/reward'],
      ['Volcano Island', 'Ember Admiral', 'volcano-island/odell/reward'],
      ['Volcano Island', 'Cinder Captain', 'volcano-island/crown'],
      ['Gull Rock', 'Rock Runner', 'gull-rock/wren/reward'],
      ['Gull Rock', 'Gull Keeper', findKey(gull, gull.finds![0])],
    ],
  )
  assert.ok(worn([all[2]], 'head', 'cinder') && !worn([all[0]], 'head', 'cinder'))
})

test('a dry island has nothing out at sea, whatever the list says', () => {
  const t = new Terrain('desert', [volcano])
  assert.deepEqual([t.offshore.length, t.piers.length, t.routes.length, t.crossing], [0, 0, 0, null])
  // What stands there is the island's own, such as its lookout: no jetty, no buoys and nothing of the volcano.
  const own = t.island.landmarks ?? []
  assert.deepEqual(
    t.coast.map(s => [s.key, s.x, s.y, s.z]),
    own.map(s => [s.kind, s.x, s.y, s.z]),
  )
  assert.ok(t.coast.every(s => t.heightAt(s.x, s.z) > 0))
})
