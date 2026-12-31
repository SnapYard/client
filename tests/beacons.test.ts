// The lamps that a pack of models names to be found from far away: how the list is checked, and where in the world they shine.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene } from 'three'
import { beaconsOf, checkModels, MODELS } from '../src/core/models.ts'
import { Terrain } from '../src/core/terrain.ts'
import { Beacons } from '../src/render/world/beacons.ts'

test('a pack names its beacons, and is told what is wrong with one', () => {
  const wrong = (beacons: unknown) =>
    checkModels({ pack: 'mill', sites: { mill: { draw: [60, 400], size: 12, blocks: [], beacons } } }).join('; ')
  assert.equal(wrong([[2, 14, -3, 0.8]]), '')
  assert.match(wrong([[2, 14, -3]]), /sites\.mill\.beacons\[0\] should be a list of 4/)
  assert.match(wrong([[2, 14, -3, 9]]), /beacons\[0\]\[3\] should be a number from 0\.2 to 5/)
  assert.match(wrong([[80, 14, -3, 1]]), /beacons\[0\] is not on the model: .*own origin/)
  for (const m of MODELS) assert.deepEqual(checkModels(m), [])
  assert.deepEqual(beaconsOf('no-such-thing'), [])
})

test('the beacon of Kestrel Rock glows over everything else there, and a coast without one draws nothing', () => {
  const site = new Terrain('island').coast.find(s => s.key === 'skyworks')!,
    scene = new Scene(),
    { mesh } = new Beacons(scene, [site, { ...site, key: 'jetty' }]),
    lamp = mesh!.geometry.getAttribute('aLamp'),
    [[x, y, z, radius]] = beaconsOf('skyworks')
  assert.equal(lamp.count, 1)
  assert.deepEqual(scene.children, [mesh])
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} and ${b}`)
  near(lamp.getX(0), site.x + x)
  near(lamp.getY(0), site.y + y)
  near(lamp.getZ(0), site.z + z)
  assert.equal(lamp.getW(0), radius)
  assert.ok(lamp.getY(0) > 85, 'on the head of the rock')
  // It is steady: nothing in how it is drawn knows the time.
  assert.doesNotMatch(mesh!.material.fragmentShader + mesh!.material.vertexShader, /time/i)
  const empty = new Scene()
  assert.equal(new Beacons(empty, [{ ...site, key: 'jetty' }]).mesh, undefined)
  assert.equal(empty.children.length, 0)
})
