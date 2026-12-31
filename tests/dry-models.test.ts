// Landmarks from data files: their sizes and solid shapes.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { checkDestination } from '../src/core/destination.ts'
import { islandOf, modelsOf } from '../src/core/island.ts'
import { blocksOf, checkModels, drawnAt, type ModelPack, MODELS, packsOf, siteKinds } from '../src/core/models.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { siteBlocks } from '../src/core/terrain/sites.ts'
import { changed, shrine } from './sands.ts'

await RAPIER.init()

test('models come from data files, with their sizes and solid shapes', () => {
  assert.deepEqual(checkModels(shrine), [])
  const says = (f: (m: ModelPack) => void, like: RegExp) => {
    const m = structuredClone(shrine)
    f(m)
    assert.match(checkModels(m).join('\n'), like)
  }
  for (const junk of [null, 3, [], {}]) assert.ok(checkModels(junk).length)
  says(m => (m.sites.spire.draw = [400, 60]), /spire\.draw should be the nearer distance, then the farther/)
  says(m => (m.sites.grotto = m.sites.spire), /the game has a model called grotto already/)
  says(m => m.finds!.push('spire'), /two models are called spire/)
  says(m => (m.sites.spire.blocks[0] = [0, 0] as never), /blocks\[0\] should be a list of 6/)
  assert.match(checkModels(shrine, [{ ...shrine, pack: 'other' }])[0], /other has a model called spire already/)
  const d = changed(v => {
    v.sites = [{ kind: 'spire', x: -5, z: -10 }]
    v.finds[0].model = 'idol'
  })
  assert.ok(checkDestination(d).length)
  MODELS.push(shrine)
  try {
    assert.deepEqual(checkDestination(d), [])
    assert.deepEqual(drawnAt('spire'), [60, 400, 6])
    assert.deepEqual(blocksOf('spire'), shrine.sites.spire.blocks)
    assert.ok(siteKinds().includes('spire') && siteKinds().includes('grotto'))
    assert.deepEqual([...packsOf(['spire', 'idol'])], ['shrine'])
    const t = new Terrain('desert', [d]),
      sim = new Sim(RAPIER, t),
      s = t.coast.find(q => q.key === 'spire')!
    t.ensure(s.x, s.z, 12)
    sim.step()
    const hit = sim.physics.castRay(new RAPIER.Ray({ x: s.x - 5, y: s.y + 6, z: s.z }, { x: 1, y: 0, z: 0 }), 10, true)
    assert.ok(hit && Math.abs(hit.timeOfImpact - 4.1) < 0.05, 'solid')
  } finally {
    MODELS.splice(MODELS.indexOf(shrine), 1)
  }
  assert.ok(modelsOf(islandOf('island')).includes('voyage') && !modelsOf(islandOf('desert')).includes('voyage'))
})

test('a wide landmark is solid at its edge before anybody is near its middle', () => {
  const t = new Terrain('desert'),
    sim = new Sim(RAPIER, t),
    s = t.coast.find(q => q.key === 'temple')!
  // Its forecourt: the block that goes farthest from the middle.
  let slab = [0, 0, 0, 0, 0, 0]
  siteBlocks(s, (x, y, z, hx, hy, hz) => {
    if (Math.abs(z) + hz > Math.abs(slab[2]) + slab[5]) slab = [x, y, z, hx, hy, hz]
  })
  const [x, y, z, , hy, hz] = slab,
    out = z + Math.sign(z) * (hz - 2),
    at = { x: s.x + x * Math.cos(s.yaw) + out * Math.sin(s.yaw), z: s.z + out * Math.cos(s.yaw) - x * Math.sin(s.yaw) },
    top = s.y + y + hy
  assert.ok(Math.hypot(at.x - s.x, at.z - s.z) > 50 && top > t.heightAt(at.x, at.z) + 0.1)
  const down = () => {
      sim.step()
      const ray = new RAPIER.Ray({ x: at.x, y: top + 5, z: at.z }, { x: 0, y: -1, z: 0 })
      return sim.physics.castRay(ray, 10, true)?.timeOfImpact ?? Infinity
    },
    court = () => Math.abs(down() - 5) < 0.02
  t.ensure(at.x, at.z, 2)
  assert.ok(court(), 'the forecourt, not the sand under it')
  // Left alone long enough it goes, as the ground around it does, and it comes back.
  for (let i = 0; i < 500; i++) t.ensure(0, 0, 2)
  t.trim(0)
  assert.ok(!court())
  t.ensure(at.x, at.z, 2)
  assert.ok(court())
})
