// Where the open sand begins and ends, for machines and for data files.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { def } from '../src/core/catalog.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, DESTINATIONS, type Destination } from '../src/core/destination.ts'
import { ISLANDS, islandOf, modelsOf, type Island } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { FAR, HALF, Terrain } from '../src/core/terrain.ts'

await RAPIER.init()
const shelf = JSON.parse(readFileSync(new URL('fixtures/sun-shelf.json', import.meta.url), 'utf8')) as Destination,
  SAND = 'You can’t build on the open sand'
// oxlint-disable-next-line typescript/no-explicit-any -- these tests break a destination in ways its type forbids
const changed = (f: (d: any) => void) => {
  const d = structuredClone(shelf)
  f(d)
  return d
}

test('a car nosed over the edge of the island goes on a jack only when all of it is inside', () => {
  const sim = new Sim(RAPIER, new Terrain('desert', [shelf])),
    { build, terrain: t } = sim,
    z = -70,
    { seat } = startersOf(t.island).car(sim, 0, 0),
    me = { id: 0, pos: new Vector3(), seat: null, here: true },
    /** The furthest east that any piece reaches. */
    reach = () => Math.max(...[...build.parts.values()].map(p => build.worldPose(p.links[0]).pos.x))
  assert.ok(build.release(seat.links[0]))
  const live = () => build.parts.get(seat.id)!.links[0]
  t.ensure(HALF, z, 24)
  /** Puts it down heading east, with its furthest piece so far past the edge. */
  const put = (past: number) => {
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2),
      groups = new Set([...build.mechanism(live())].map(l => l.group))
    for (const g of groups) {
      const p = new Vector3().copy(g.body.translation() as Vector3).applyQuaternion(turn),
        r = g.body.rotation()
      g.body.setTranslation(p, true)
      g.body.setRotation(turn.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w)), true)
    }
    const dx = HALF + past - reach(),
      dy = t.heightAt(HALF, z) + 0.6 - build.worldPose(live()).pos.y + 0.6,
      dz = z - build.worldPose(live()).pos.z
    for (const g of groups) {
      const p = g.body.translation()
      g.body.setTranslation({ x: p.x + dx, y: p.y + dy, z: p.z + dz }, true)
      g.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    }
  }
  put(1)
  const n = build.parts.size
  assert.equal(act(sim, me, { do: 'lift', at: [seat.id, 0], color: 0 }).why, SAND)
  assert.ok(build.parts.size === n && !live().group.fixed, 'left as it was')
  const groups = new Set([...build.mechanism(live())].map(l => l.group))
  for (const g of groups) {
    const p = g.body.translation()
    g.body.setTranslation({ x: p.x - 2.5, y: p.y, z: p.z }, true)
  }
  assert.equal(act(sim, me, { do: 'lift', at: [seat.id, 0], color: 0 }).why, '')
  assert.ok(reach() < HALF && live().group.fixed)
  // Nothing hangs where it could not have been put: each piece can be taken off and put back.
  for (const p of build.parts.values())
    assert.ok(!build.barred(p.def, { pos: p.links[0].pos, quat: p.links[0].quat }, p.links[0].group), p.def.id)
})

test('nothing can be built past the far wall either', () => {
  const t = new Terrain('desert', [shelf]),
    sim = new Sim(RAPIER, t),
    pose = (x: number) => ({ pos: new Vector3(x, t.heightAt(x, 0), 0.7), quat: new Quaternion() })
  for (const x of [FAR - 2, FAR, FAR + 2, FAR + 60, -FAR - 2]) {
    assert.ok(sim.build.barred(def('jack'), pose(x), null), `${x}`)
    const { pos } = pose(x)
    assert.equal(
      act(
        sim,
        { id: 1, pos: pos.clone(), seat: null },
        { do: 'place', def: 'jack', color: 0, pos: pos.toArray(), quat: [0, 0, 0, 1], group: 0, clip: 'ground' },
      ).why,
      SAND,
    )
  }
  assert.equal(sim.build.parts.size, 0)
  assert.ok(!sim.build.barred(def('jack'), pose(7), null))
  const home = new Sim(RAPIER, new Terrain('desert', []))
  assert.ok(!home.build.barred(def('jack'), pose(7), null), 'an island with nowhere to go is as it was')
})

test('an island fetches the models of what grows on its destinations and of what comes with a shape', () => {
  const desert = islandOf('desert'),
    asks = (f: (d: Destination) => void) => {
      const d = changed(f)
      DESTINATIONS.push(d)
      try {
        return modelsOf(desert)
      } finally {
        DESTINATIONS.splice(DESTINATIONS.indexOf(d), 1)
      }
    },
    plain = (d: Destination) => (d.finds = [])
  assert.ok(!asks(plain).includes('voyage'))
  const strip = { shape: 'airstrip', name: 'strip', x: 0, z: 0, rx: 5, rz: 24, plates: 115, blend: 3 } as const
  for (const f of [
    (d: Destination) =>
      (d.scatter = { tries: 9, height: { above: 0 }, plants: [{ on: ['rock'], plant: { columns: 0.5 } }] }),
    (d: Destination) => d.land.forms.push({ shape: 'falls', name: 'falls', x: 0, z: 0 }),
    (d: Destination) => d.land.forms.push({ ...strip, lights: true }),
  ])
    assert.ok(
      asks(d => {
        plain(d)
        f(d)
      }).includes('voyage'),
      f.toString(),
    )
  assert.ok(
    !asks(d => {
      plain(d)
      d.land.forms.push(strip)
    }).includes('voyage'),
    'a strip without lamps needs none',
  )
})

test('an island with a pier and nowhere to go still has its jetty', () => {
  const t = new Terrain('island', [])
  assert.deepEqual([t.offshore.length, t.piers.length, t.coast.map(s => s.key)], [0, 1, ['jetty']])
  assert.ok(modelsOf(t.island).includes('voyage'))
})

test('the survey says which landmark stands in the worm’s lane', () => {
  const says = (sites: unknown[], more?: (d: Destination) => void) =>
    surveyDestination(
      changed(d => {
        d.sites = sites
        more?.(d)
      }),
    ).filter(s => s.includes('stands in the lane'))
  // The mark is at -38.5, 0 here.
  assert.deepEqual(says([{ kind: 'castaway', x: -38.5, z: 0 }]), [
    'landing: the castaway at -38.5 m, 0 m stands in the lane. Keep 2 to 15 m out from the edge clear, 80 m each way',
  ])
  assert.equal(says([{ kind: 'columns', x: -38.5, z: 70 }]).length, 1, 'on the way out')
  assert.equal(says([{ kind: 'columns', x: -46.5, z: 10 }]).length, 0, 'beside it')
  // Long ways around it reaches in, and turned along the lane it does not.
  assert.equal(says([{ kind: 'castaway', x: -51, z: 0 }]).length, 1)
  assert.equal(says([{ kind: 'castaway', x: -51, z: 0, turn: Math.PI / 2 }]).length, 0)
  assert.equal(says([{ kind: 'castaway', x: -38.5, z: 0, y: 40 }]).length, 0, 'high over it')
  assert.equal(says([{ kind: 'ginger', x: -38.5, z: 0 }]).length, 0, 'nothing solid')
  for (const d of DESTINATIONS) assert.deepEqual(surveyDestination(d), [], d.id)
})

test('a dry destination needs an island with worms', () => {
  const calm = { ...structuredClone(islandOf('desert')), worms: undefined } as Island,
    says = checkDestination(shelf, [calm, ...ISLANDS.filter(i => i.id !== 'desert')], [])
  assert.deepEqual(says, ['Amber Reach has no worms, and nobody can get here without one: give it some'])
  assert.deepEqual(checkDestination(shelf, ISLANDS, []), [])
})
