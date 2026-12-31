import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { BODY, BONES } from '../src/render/body.ts'
import { faceGeometry, shirtGeometry } from '../src/render/dress.ts'

// The figure is modeled by blender/figure_body.py and posed by src/render/body.ts. The two have to be the same body, and what is
// printed on it or worn on it has to lie on it.
const text = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
/** Every number in a list or a plain value of a script, in order. */
const numbers = (script: string, name: string) => {
  const line = new RegExp(`^(?:[A-Z, ]+, )?${name}\\b[^=\\n]*= (.*(?:\\n(?=[ )]).*)*)`, 'm').exec(script)
  assert.ok(line, `${name} is in the script`)
  return line[1]
    .replace(/#.*$/gm, '')
    .match(/-?\d*\.\d+|-?\d+/g)!
    .map(Number)
}
const model = async (file: string) => {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  // Each part hangs from its own joint.
  for (const o of scene.children) o.position.set(0, 0, 0)
  scene.updateMatrixWorld(true)
  return new Map(scene.children.map(o => [(o.userData.name as string | undefined) ?? o.name, o]))
}
const near = (a: number[], b: number[], what: string) =>
  assert.ok(
    a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6),
    `${what}: ${a.join()} and ${b.join()}`,
  )

test('the game and Blender have the same measurements of the figure', () => {
  const py = text('blender/figure_body.py'),
    same = (name: string, ours: number[]) => near(numbers(py, name), ours, name)
  same('SHOULDER', [...BODY.shoulder, (BODY.splay * 180) / Math.PI, BODY.reach, BODY.wrist])
  assert.deepEqual(numbers(py, 'PALM').slice(0, 2), BODY.palm)
  assert.deepEqual(numbers(py, 'HIP').slice(0, 2), BODY.hip)
  assert.equal(numbers(py, 'CHIN').at(-1), BODY.crown)
  same('HEAD', [...BODY.head, BODY.square, BODY.brow])
  same('WIDTH', BODY.width.flat())
  same('DEPTH', BODY.depth.flat())
  same('FLAT', [BODY.flat, BODY.side])
  same('BAR', BODY.bar.slice(1))
  const pivots = py.slice(py.indexOf('PIVOT = dict('), py.indexOf('def between'))
  for (const [bone, [x, y, z]] of [
    ['hips', BONES.hips.at],
    ['torso', BONES.torso.at],
    ['head', BONES.head.at],
    ['wingL', BONES.wingL.at],
    ['wingR', BONES.wingR.at],
    ['key', BONES.key.at],
  ] as const)
    assert.ok(
      new RegExp(`${bone}=\\(${[x, y, z].map(v => String(v).replace(/^(-?)0\./, '$1\\.')).join(', ')}\\)`).test(pivots),
      bone,
    )
})

test('the face and the shirt are printed on the body, and neither float off it nor sink into it', async () => {
  const figure = await model('figure')
  for (const [name, print, most] of [
    ['head', faceGeometry(), 0.006],
    ['torso', shirtGeometry(), 0.008],
  ] as const) {
    const at = print.attributes.position,
      ray = new THREE.Raycaster(),
      body = figure.get(name)!,
      off: number[] = []
    body.traverse(o => o instanceof THREE.Mesh && (o.material.side = THREE.DoubleSide))
    for (let i = 0; i < at.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(at, i),
        out = new THREE.Vector3(p.x, 0, p.z),
        far = out.length()
      ray.set(new THREE.Vector3(0, p.y, 0).addScaledVector(out.normalize(), 1), out.clone().negate())
      const hit = ray.intersectObject(body, true)[0]
      assert.ok(hit, `${name} is behind its print at ${p.toArray().join()}`)
      off.push(far - (1 - hit.distance))
    }
    const low = Math.min(...off),
      high = Math.max(...off)
    console.log(`  ${name}: from ${(low * 1000).toFixed(1)} to ${(high * 1000).toFixed(1)} mm off it`)
    assert.ok(low > -0.0005 && high < most, `${name}: ${low} to ${high}`)
  }
})

test("clothes are cut on the dummy that the guide describes, and lie outside the figure's chest and head", async () => {
  const fitting = text('blender/fitting.py'),
    guide = text('docs/adding-an-outfit.md'),
    [r, chin, crown] = numbers(fitting, 'HEAD_R'),
    [x, y] = numbers(fitting, 'SHOULDER')
  assert.match(guide, new RegExp(`Head \\| From ${chin} to ${crown} high, 0?${String(r).replace('0.', '.')}`))
  assert.match(guide, new RegExp(`Shoulders \\| ${y} high and ${x}`))
  const figure = await model('figure'),
    body = await model('wardrobe/body'),
    helmets = await model('wardrobe/helmets'),
    /** How far out somebody comes along a line toward the middle of the figure. */
    reach = (o: THREE.Object3D, bone: string, height: number, z: number) => {
      o.traverse(m => m instanceof THREE.Mesh && (m.material.side = THREE.DoubleSide))
      const hit = new THREE.Raycaster(
        new THREE.Vector3(0.03, height - BONES[bone].at[1], z),
        new THREE.Vector3(0, 0, -Math.sign(z)),
      ).intersectObject(o, true)[0]
      return hit ? Math.abs(z) - hit.distance : -1
    }
  for (const id of ['plate', 'knight', 'samurai', 'space'])
    for (const z of [-1, 1]) {
      const own = reach(figure.get('torso')!, 'torso', 0.95, z),
        its = reach(body.get(`chest/${id}@torso`)!, 'torso', 0.95, z)
      assert.ok(its > own && its < own + 0.13, `chest/${id} at ${z}: ${its}, over ${own}`)
    }
  for (const id of ['knight', 'viking', 'great']) {
    const own = reach(figure.get('head')!, 'head', 1.45, 1),
      its = reach(helmets.get(`head/${id}@head`)!, 'head', 1.45, 1)
    assert.ok(its > own && its < own + 0.08, `head/${id}: ${its}, over ${own}`)
  }
})
