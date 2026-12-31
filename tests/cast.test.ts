import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Group, Vector3 } from 'three'
import { Battle } from '../src/core/battle.ts'
import { newFighter } from '../src/core/battle/fighter.ts'
import { RAIDERS } from '../src/core/heroes.ts'
import { FOES, FOE_IDS } from '../src/core/horde.ts'
import { skeleton } from '../src/render/dress.ts'
import { stance } from '../src/render/stance.ts'
import { RIGS } from '../src/render/foes/rigs.ts'
import { balance, motion } from '../src/render/foes/motion.ts'

test('every horde joint has a close and distant model with a single finish pass', () => {
  const file = readFileSync(new URL('../public/assets/foes.glb', import.meta.url)),
    info = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as {
      nodes: { name: string; mesh: number }[]
      meshes: { primitives: { attributes: { COLOR_0: number }; indices: number }[] }[]
      accessors: { count: number; type: string }[]
    }
  const sizes = new Map(
    info.nodes.map(n => {
      const parts = info.meshes[n.mesh].primitives
      assert.equal(parts.length, 1, n.name)
      assert.equal(info.accessors[parts[0].attributes.COLOR_0].type, 'VEC4', n.name + ' must carry a material tag')
      return [n.name, info.accessors[parts[0].indices].count / 3] as const
    }),
  )
  const expected = new Set(['foe-arrow@0', 'foe-rock@0', 'foe-snare@0'])
  for (const id of FOE_IDS) {
    const rig = RIGS[id]
    const cost = [0, 1].map(lod => {
      let total = 0
      for (const piece of Object.values(rig.use)) {
        const name = `foe-${piece}@${lod}`
        expected.add(name)
        const tris = sizes.get(name)
        assert.ok(tris && tris > 0, name)
        total += tris
      }
      return total
    })
    assert.ok(cost[1] < cost[0] * 0.4, id + ' keeps less than 40% of its triangles at distance')
  }
  for (const lod of [0, 1]) expected.add(`foe-brute-bare@${lod}`)
  assert.deepEqual(new Set(sizes.keys()), expected)
})

test('color and crest distinguish the four raiders, who still fight on the same terms', () => {
  assert.equal(new Set(RAIDERS.map(r => r.look.emblem[0])).size, RAIDERS.length)
  for (const r of RAIDERS) {
    for (const key of ['health', 'pace', 'blows', 'skills'] as const) assert.deepEqual(r[key], RAIDERS[0][key])
  }
})

test('all eleven rigs can wind up, hit, recover, climb and be knocked down', () => {
  const battle = Object.assign(Object.create(Battle.prototype), { time: 3 }) as Battle
  for (const id of FOE_IDS) {
    const f = newFighter(9, 1, new Vector3()),
      foe = FOES[id]
    f.foe = foe
    const ranged = !!foe.range
    for (const t of [0, 0.6, 0.82, 1, 1.15]) {
      f.deed = { do: ranged ? 'draw' : 'swing', t: t * foe.wind, end: foe.wind + (ranged ? 0 : 0.35) }
      for (const v of Object.values(motion(battle, f, t * 7, foe.speed)))
        if (typeof v === 'number') assert.ok(Number.isFinite(v), id)
    }
    if (id === 'archer') assert.equal(motion(battle, f, 1, 0).draw, 1)
    f.deed = null
    f.climbs = true
    assert.equal(motion(battle, f, 1, foe.speed).al, 2.5)
    f.climbs = false
    f.until.floor = 4.3
    const start = balance(battle, f, 0, 1 / 60)
    if (foe.fly) {
      assert.equal(start, 0)
      continue
    }
    assert.ok(start > 0 && start < 1)
    assert.equal(balance(battle, f, start, 0.28), 1)
    f.until.floor = 2
    assert.equal(balance(battle, f, 1, 0.29), 0)
    if (id === 'brute') {
      assert.equal(motion(battle, f, 2, 0).bare, false)
      f.until.bare = 10
      assert.equal(motion(battle, f, 2, 0).bare, true)
    }
  }
})

test('the timed Forts shield raises the guard and the sword can still swing', () => {
  const b = Object.assign(Object.create(Battle.prototype), { time: 5, phase: 'play' }) as Battle
  const f = newFighter(1, 0, new Vector3())
  f.hero = RAIDERS[0]
  const pose = () => {
    const { bone } = skeleton()
    stance(bone, new Group(), f, b)
    return bone
  }
  const rest = pose()
  f.raised = 4.8
  f.until.shield = f.raised + f.hero.shield!.time
  const up = pose()
  assert.ok(rest.armL.quaternion.angleTo(up.armL.quaternion) > 0.4)
  const blow = f.hero.blows[0]
  f.deed = { do: 'swing', blow, n: 0, t: blow.wind * 0.84, end: blow.end }
  const hit = pose()
  assert.ok(up.armR.quaternion.angleTo(hit.armR.quaternion) > 0.4)
  assert.ok(up.armL.quaternion.angleTo(hit.armL.quaternion) < 0.01)
  f.deed = null
  f.until.shield = b.time - 0.2
  assert.ok(rest.armL.quaternion.angleTo(pose().armL.quaternion) < 0.01)
})
