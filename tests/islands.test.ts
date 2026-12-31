import { EVERY_SONG } from '../src/songs.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { checkIsland, ISLANDS, modelsOf, roadGap, type Island } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { Ground, GRID, Terrain } from '../src/core/terrain.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()
const at = (path: string) => new URL(`../${path}`, import.meta.url),
  frost = JSON.parse(readFileSync(at('tests/fixtures/frost.json'), 'utf8')) as Island
// oxlint-disable-next-line typescript/no-explicit-any -- these tests break an island in ways its type forbids
const changed = (f: (i: any) => void) => {
  const i = structuredClone(ISLANDS[1])
  f(i)
  return checkIsland(i)
}

test('every island file is sound, with an id of its own, a picture, songs and models', () => {
  assert.equal(new Set(ISLANDS.map(i => i.id)).size, ISLANDS.length)
  for (const i of [...ISLANDS, frost]) assert.deepEqual(checkIsland(i), [], i.id)
  for (const i of ISLANDS) {
    assert.ok(existsSync(at(`islands/${i.id}.json`)), `islands/${i.id}.json should be named after its id`)
    assert.ok(
      existsSync(at(`public/assets/ui/world-${i.id}.jpg`)),
      `${i.id} has no picture. Run: ISLAND=${i.id} npm run scenes -- postcards (in PowerShell, see CONTRIBUTING.md)`,
    )
    for (const s of i.sound.songs ?? [])
      assert.ok(
        EVERY_SONG.some(k => k.id === s),
        `${i.id}: no song ${s}`,
      )
    const names = new Set(
      modelsOf(i).flatMap(f => {
        const g = readFileSync(at(`public/assets/${f}.glb`))
        return (
          JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12)).toString()) as { nodes: { name: string }[] }
        ).nodes.map(n => n.name)
      }),
    )
    const t = new Terrain(i),
      want = [...t.scenery.map(s => `${s.kind}0@1`), ...t.buildings.map(b => `${b.kind}0@1`)]
    for (const w of new Set(want)) assert.ok(names.has(w), `${i.id}: no model ${w}`)
  }
})
test('the checker says plainly what is wrong, whatever it is given', () => {
  for (const junk of [null, 3, 'x', [], {}, { id: 'x' }, JSON.parse('{"__proto__": {"id": "x"}}')])
    assert.ok(checkIsland(junk).length, JSON.stringify(junk))
  assert.match(
    changed(i => {
      i.heights.base = '3'
    })[0],
    /^heights.base should be a number/,
  )
  assert.match(
    changed(i => {
      i.heights.base = NaN
    })[0],
    /^heights.base/,
  )
  assert.match(
    changed(i => {
      i.plants[0].plant.plam = 0.1
    })[0],
    /^plants\[0\].plant.plam is not a field.*palm/,
  )
  assert.match(
    changed(i => {
      i.id = '../secret'
    })[0],
    /^id should be/,
  )
  assert.match(
    changed(i => {
      i.sound.songs = ['../../x']
    })[0],
    /^sound.songs\[0\]/,
  )
  assert.match(
    changed(i => {
      i.ground[1].noise = [{ scale: 0.1, seed: 1, octaves: 1e9 }]
    })[0],
    /octaves/,
  )
  assert.match(
    changed(i => {
      i.road = Array(1e5).fill([0, 90])
    })[0],
    /^road should be a list of 4 to 64/,
  )
  assert.match(
    changed(i => {
      i.road[0] = [0, 5]
    })[0],
    /building yard/,
  )
  assert.match(
    changed(i => {
      i.ground.pop()
    })[0],
    /last ground rule/,
  )
  assert.match(
    changed(i => {
      delete i.soft
    })[0],
    /worms need soft/,
  )
})
test('the checker refuses fields that do not go together', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- as above
  const from = (id: string, f: (i: any) => void) => {
    const i = structuredClone(ISLANDS.find(x => x.id === id)!)
    f(i)
    return checkIsland(i)
  }
  assert.match(
    from('island', i => {
      i.road = []
      i.gates = [0.5]
    }).join(),
    /gates need a road/,
  )
  assert.match(
    from('training-ground', i => {
      delete i.battle.field
    }).join(),
    /battle.field should be/,
  )
  // Every point is far out, but the road between two of them crosses the yard.
  assert.match(
    from('island', i => {
      i.road = [
        [-100, -100],
        [100, 100],
        [100, -100],
        [-100, 100],
      ]
    }).join(),
    /road comes closer than 26 m/,
  )
  assert.match(
    from('island', i => {
      i.eagles[0].path[2] = [200, 60, 200]
    }).join(),
    /200, 200 is more than 240 m/,
  )
  assert.match(
    from('island', i => {
      i.courses[0].gates[3] = [-190, 60, 190]
    }).join(),
    /-190, 190 is more than 240 m/,
  )
})
test('the checker follows the road the game lays', () => {
  const crossing = structuredClone(frost)
  crossing.road = [
    [-100, -90],
    [100, 110],
    [100, -100],
    [-100, 100],
  ]
  for (const i of [...ISLANDS, frost, crossing]) {
    if (!i.road.length) continue
    const laid = Math.min(...new Terrain(i).road.map(p => Math.hypot(p.x, p.z)))
    assert.ok(Math.abs(laid - roadGap(i.road)) < 0.1, `${i.id}: laid ${laid}, checked ${roadGap(i.road)}`)
  }
})
/** People have built here. If you mean to move the ground under them, say so in the pull request and put the new number in. */
test('the ground on released islands stays put', () => {
  const print = (id: string) =>
    createHash('sha256')
      .update(Buffer.from(new Terrain(id).level.buffer))
      .digest('hex')
      .slice(0, 16)
  assert.deepEqual([print('island'), print('desert')], ['7c953f0b1e2a9339', 'fc67b512d40e6f89'])
})
test('an island made only of data can be driven round, with its own ground, plants and buildings', () => {
  const sim = new Sim(RAPIER, new Terrain(frost)),
    t = sim.terrain,
    share = (g: number) => t.ground.reduce((n, v) => n + Number(v === g), 0) / GRID ** 2
  assert.ok(share(Ground.Snow) > 0.2 && share(Ground.Rock) > 0.005 && share(Ground.Grass) === 0, 'snow and rock')
  assert.deepEqual([...new Set(t.scenery.map(s => s.kind))].sort(), ['crag', 'pine'])
  assert.equal(t.buildings[0].kind, 'tower')
  assert.equal(sim.worms.list.length, 0)
  assert.deepEqual(modelsOf(frost).sort(), ['desert', 'scenery'], 'plants from both sets')
  const { seat } = startersOf(frost).car(sim, 0, 2)
  run(sim, 1)
  sim.build.release(seat.links[0])
  run(sim, 2)
  const c = drive(sim, seat)
  c.throttle = 1
  run(sim, 3)
  const p = sim.build.worldPose(seat.links[0]).pos
  assert.ok(Math.hypot(p.x, p.z - 2) > 5, `drove ${Math.hypot(p.x, p.z - 2).toFixed(1)} m`)
  assert.ok(upright(seat) > 0.9)
})
