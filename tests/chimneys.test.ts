// The chimneys that a pack of models names: how the list is read and checked, and that their smoke comes and goes without a jump.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3, type InstancedBufferGeometry, type Mesh } from 'three'
import { checkModels, drawnAt, MODELS, roomsOf, smokeOf } from '../src/core/models.ts'
import { Terrain } from '../src/core/terrain.ts'
import { Chimneys } from '../src/render/world/chimneys.ts'

const works = (smoke: unknown) => ({
  pack: 'mill',
  sites: { mill: { draw: [60, 400], size: 12, blocks: [], smoke } },
})

test('a pack names the mouths of its chimneys, and is told what is wrong with one', () => {
  const wrong = (smoke: unknown) => checkModels(works(smoke)).join('; ')
  assert.equal(wrong([[2, 14, -3, 0.8]]), '')
  assert.equal(wrong([]), '')
  assert.match(wrong([[2, 14, -3]]), /sites\.mill\.smoke\[0\] should be a list of 4/)
  assert.match(wrong([[2, 14, -3, 0]]), /sites\.mill\.smoke\[0\]\[3\] should be a number from 0\.2 to 5/)
  assert.match(wrong([[2, '14', -3, 1]]), /smoke\[0\]\[1\] should be a number/)
  assert.match(wrong({ at: 1 }), /smoke should be a list/)
  assert.match(
    wrong([
      [2, 14, -3, 1],
      [80, 14, -3, 1],
    ]),
    /smoke\[1\] is not on the model: .*own origin/,
  )
  for (const m of MODELS) assert.deepEqual(checkModels(m), [])
  assert.deepEqual(smokeOf('no-such-thing'), [])
})

test('the chimneys of the forge end above its roof, the tallest of them the widest', () => {
  const mouths = smokeOf('forge'),
    roof = Math.max(...roomsOf('forge')!.within!.seen.map(b => b[3]), roomsOf('forgeHall')!.box![3])
  assert.equal(mouths.length, 4)
  assert.ok(roof > 25)
  for (const [, y] of mouths) assert.ok(y > roof + 5, `${y} m, and the roof is at ${roof} m`)
  const tallest = mouths.toSorted((a, b) => b[1] - a[1])[0]
  assert.equal(tallest[3], Math.max(...mouths.map(m => m[3])))
})

test('their smoke is drawn from near and not from indoors or far away, and never jumps', () => {
  const site = new Terrain('island').coast.find(s => s.key === 'forge')!,
    scene = new Scene(),
    smoke = new Chimneys(scene, [site]),
    mesh = scene.children[0] as Mesh<InstancedBufferGeometry>,
    from = (x: number, y: number, z: number) => new Vector3(site.x + x, site.y + y, site.z + z),
    shown = (eye: Vector3) => {
      smoke.update(100, eye)
      return mesh.visible
    }
  assert.ok(shown(from(80, 3, 0)) && shown(from(150, 3, 0)))
  assert.ok(!shown(from(0, 4, 0)), 'in the hall')
  assert.ok(!shown(from(-25, 4, 0)), 'in the dock')
  assert.ok(!shown(from(drawnAt('forge')[0] + 1, 0, 0)), 'where the forge is drawn plainly')

  const read = (time: number, eye: Vector3) => {
    smoke.update(time, eye)
    const { attributes: a, instanceCount: n } = mesh.geometry
    return Array.from({ length: n }, (_, i) => ({
      at: new Vector3(a.aAt.getX(i), a.aAt.getY(i), a.aAt.getZ(i)),
      thick: a.aTint.getW(i),
    }))
  }
  // A whole life of every puff at 60 pictures a second. A new one is not to be seen yet, and an old one no longer.
  let was = read(100, from(80, 3, 0))
  assert.ok(Math.max(...was.map(p => p.thick)) > 0.3)
  for (let t = 1; t < 60 * 18; t++) {
    const now = read(100 + t / 60, from(80, 3, 0))
    now.forEach((p, i) => {
      assert.ok(Math.abs(p.thick - was[i].thick) < 0.05, `${was[i].thick} then ${p.thick}`)
      if (p.thick > 0.05) assert.ok(p.at.distanceTo(was[i].at) < 0.15)
    })
    was = now
  }
  // And while somebody sails toward it, 0.3 m from one picture to the next.
  let most = 0
  for (let x = 200; x > 150; x -= 0.3) {
    const thick = Math.max(0, ...read(100, from(x, 3, 0)).map(p => p.thick))
    assert.ok(thick >= most - 1e-6 && thick - most < 0.03)
    most = thick
  }
})
