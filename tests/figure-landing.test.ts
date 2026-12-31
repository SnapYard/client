// A cape on somebody who comes down under a glider: from the last second in the air until they stand, on the ground and on an eagle.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { fresh, startLook } from '../src/core/look.ts'
import { GLIDERS } from '../src/core/glider.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { COLS, ROWS } from '../src/render/cape.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** How the cape hangs just now: how high its hem is over the hips, how much of it shows its lining, and how far it is in the body. */
function hanging(f: ReturnType<typeof walker>['f'], solid: { group: THREE.Object3D; box: THREE.Box3 }[]) {
  const { now } = f.cape as unknown as { now: Float32Array },
    at = (row: number, column: number, out: THREE.Vector3) => out.fromArray(now, (row * COLS + column) * 3),
    hips = f.bone.hips.getWorldPosition(_v).y
  let hem = -9,
    lining = 0,
    inside = 0
  _m.copy(f.root.matrixWorld).invert()
  for (let k = 0; k < COLS; k++) hem = Math.max(hem, at(ROWS - 1, k, _v).y - hips)
  for (let row = 0; row < ROWS - 1; row++)
    for (let k = 0; k < COLS; k++) {
      if (k < COLS - 1) {
        at(row, k, _v)
        at(row + 1, k, _n)
          .sub(_v)
          .cross(at(row, k + 1, _w).sub(_v))
          .normalize()
          .transformDirection(_m)
        if (_n.z < -0.3) lining += 1 / ((ROWS - 1) * (COLS - 1))
      }
      for (const { group, box } of solid) {
        group.worldToLocal(at(row + 1, k, _v))
        if (box.containsPoint(_v))
          inside = Math.max(
            inside,
            Math.min(..._w.subVectors(box.max, _v).toArray(), ..._n.subVectors(_v, box.min).toArray()),
          )
      }
    }
  return { hem, lining, inside }
}
/** Flies somebody down onto the ground, or after an eagle as a player would, and tells how the cape hung at its worst once they are down. */
function comesDown(kind: string, eagle: { at: number; side: number; high: number; behind: number } | null, hz: number) {
  const sim = new Sim(RAPIER, eagle ? new Terrain('island') : new Terrain('island', [])),
    c = sim.character,
    { f } = walker(),
    e = sim.eagles.list[0]
  f.wear({ ...startLook(), back: fresh('back', 'dust') })
  if (eagle) {
    while (sim.steps < eagle.at * 120) sim.step()
    c.teleport(
      _v
        .set(eagle.side, eagle.high, eagle.behind)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), e.yaw)
        .add(e.pos),
    )
    c.yaw = e.yaw
  } else {
    sim.terrain.ensure(0, 0, 60)
    c.teleport(_v.set(0, sim.terrain.heightAt(0, 0) + 14, 0))
  }
  for (let i = 0; i < 12; i++) sim.step()
  assert.ok(c.glide(GLIDERS[kind]), 'the glider opens')
  const solid = f.batches.flatMap(b =>
      b.pieces.flatMap(({ slot, shape, group }) => {
        const name = Object.keys(f.bone).find(n => f.bone[n] === group) ?? ''
        if (slot !== 'body' || !/^(arm|fore|elbow|torso|head)/.test(name)) return []
        shape.computeBoundingBox()
        return [{ group, box: shape.boundingBox! }]
      }),
    ),
    worst = { hem: -9, lining: 0, inside: 0 },
    /** The hem over the hips in every picture. */
    hems: number[] = []
  let down = Infinity
  for (let t = 0; t < Math.min(12, down + 2); t += 1 / hz) {
    const off = eagle ? turned(Math.atan2(c.pos.x - e.pos.x, c.pos.z - e.pos.z) - c.yaw) + c.bank * 0.25 : 0,
      far = eagle ? Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) : 0
    sim.input.steer = down < t || far < 5 || Math.abs(off) < 0.05 ? 0 : -Math.sign(off)
    sim.input.pitch = down < t ? 0 : 1
    for (let i = 0; i < 120 / hz; i++) sim.step()
    f.update(c, sim as never, 1 / hz, 0, false, 0)
    if (down > t && (c.roost || c.grounded)) down = t
    const now = hanging(f, solid)
    hems.push(now.hem)
    if (down > t) continue
    for (const what of ['hem', 'lining', 'inside'] as const) worst[what] = Math.max(worst[what], now[what])
  }
  const on = c.roost ? 'eagle' : c.grounded ? 'ground' : 'nothing'
  sim.physics.free()
  f.dispose()
  return { ...worst, on, before: Math.max(...hems.slice(0, Math.round(down * hz)).slice(-hz)), last: hems.at(-1)! }
}

test('a cape falls down the back when a glide ends, on the ground and on an eagle', () => {
  for (const [kind, eagle] of [
    ['delta', null],
    ['leaf', null],
    ['dune', { at: 44, side: 0, high: 5, behind: 20 }],
    ['leaf', { at: 52, side: 0, high: 5, behind: 20 }],
    ['delta', { at: 30, side: 2, high: 5, behind: 20 }],
  ] as const)
    for (const hz of [30, 60]) {
      const it = comesDown(kind, eagle, hz),
        told = `${kind} onto ${it.on} at ${hz} pictures a second: ${JSON.stringify(it)}`
      assert.equal(it.on, eagle ? 'eagle' : 'ground', told)
      assert.ok(it.hem < it.before, `the hem goes up, ${told}`)
      assert.ok(it.lining < 0.15, `it turns over, ${told}`)
      assert.ok(it.inside < 0.05, `it goes through the shoulders, ${told}`)
      assert.ok(it.last < 0, `it does not come down, ${told}`)
    }
})
