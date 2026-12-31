// The raised studs on the ground near the camera: where there are any, on the island and on destinations.
import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { GRID, Ground, HALF, Terrain, TILE } from '../src/core/terrain.ts'
import { metersIn } from '../src/core/terrain/rooms.ts'
import { STUD, STUD_HEIGHT } from '../src/core/units.ts'
import { Studs } from '../src/render/world/studs.ts'

/** Sees everything, so that only distance counts. */
const wide = new THREE.Frustum()
for (const p of wide.planes) p.set(new THREE.Vector3(0, 1, 0), 1e6)

function look(t: Terrain) {
  const scene = new THREE.Scene(),
    studs = new Studs(scene, t, new THREE.Material()),
    mesh = scene.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry>
  return {
    studs,
    from(x: number, up: number, z: number) {
      const eye = new THREE.Vector3(x, t.heightAt(x, z) + up, z)
      studs.update(eye, wide)
      const { array } = mesh.geometry.getAttribute('offset'),
        all = new Map<string, THREE.Vector3>()
      for (let k = 0; k < mesh.geometry.instanceCount; k++) {
        const p = new THREE.Vector3().fromArray(array, k * 3)
        all.set(`${Math.floor(p.x / STUD)},${Math.floor(p.z / STUD)}`, p)
      }
      assert.equal(all.size, mesh.geometry.instanceCount, 'no stud is there twice')
      return { eye, all }
    },
  }
}
/** Every stud that ought to be there is, exactly on its tile, and no other. */
function check(t: Terrain, { eye, all }: ReturnType<ReturnType<typeof look>['from']>) {
  let wanted = 0
  const reach = Math.ceil(21 / STUD),
    a = Math.floor(eye.x / STUD),
    b = Math.floor(eye.z / STUD)
  for (let j = b - reach; j <= b + reach; j++)
    for (let i = a - reach; i <= a + reach; i++) {
      const x = (i + 0.5) * STUD,
        z = (j + 0.5) * STUD,
        y = t.heightAt(x, z),
        far = eye.distanceTo(new THREE.Vector3(x, y, z))
      // At the very edge rounding decides.
      if (Math.abs(far - 20.5) < 0.01) {
        all.delete(`${i},${j}`)
        continue
      }
      const k = t.tileIndex(x, z),
        land = k < 0 ? t.landAt(x, z) : null,
        brick = k < 0 ? !!land : t.ground[k] !== Ground.Road,
        inside = !!land && t.rooms.some(r => r.y < y + STUD_HEIGHT && metersIn(r, { x, y: r.y, z }) !== null),
        due = far < 20.5 && y > -1.69 && brick && !inside,
        is = all.get(`${i},${j}`)
      assert.equal(!!is, due, `at ${x.toFixed(2)}, ${z.toFixed(2)}`)
      if (is) assert.ok(Math.abs(is.y - y) < 1e-4 && Math.hypot(is.x - x, is.z - z) < 1e-3)
      wanted += Number(due)
    }
  assert.equal(all.size, wanted)
  return wanted
}

const island = new Terrain('island'),
  desert = new Terrain('desert')

test('the island and destinations have the same studs, wherever there is brick ground', () => {
  for (const [t, places] of [
    [
      island,
      [
        [-60, 0],
        [66, -48],
        [447, 345],
        [508, 418],
        [520, 336],
      ],
    ],
    [
      desert,
      [
        [20, 40],
        [70, 575],
        [113, 512],
        [116, 585],
      ],
    ],
  ] as const) {
    const { from } = look(t)
    for (const [x, z] of places) assert.ok(check(t, from(x, 1.6, z)) > 1500, `there are many at ${x}, ${z}`)
  }
})
test('none come up through the floor of the forge, and the temple keeps those beside its floor', () => {
  const forge = look(island).from(582, 1.8, 331)
  check(island, forge)
  assert.ok(!forge.all.has(`${Math.floor(579.4 / STUD)},${Math.floor(330.2 / STUD)}`), 'in a trench')
  assert.ok(check(desert, look(desert).from(116, 1.8, 606)) > 5000)
})
test('there are none past the edge of a land, on open sand or out at sea', () => {
  const sand = look(desert)
  assert.ok(check(desert, sand.from(1, 1.6, 560)) > 500)
  assert.ok(check(desert, sand.from(-HALF + 2, 1.6, 40)) > 500)
  assert.equal(sand.from(0, 1.6, 380).all.size, 0)
  assert.equal(look(island).from(340, 8, 200).all.size, 0)
})
test('a flight from land to land keeps few patches', () => {
  const { studs, from } = look(island),
    kept = studs as unknown as { patches: Map<number, unknown> }
  let most = 0
  for (let n = 0; n <= 900; n++) {
    from(-HALF + (n / 900) * (GRID * TILE + 360), 6, 336 * Math.min(1, n / 500))
    most = Math.max(most, kept.patches.size)
  }
  assert.ok(most < 700, `${most} at most`)
})
