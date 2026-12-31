import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Worn } from '../src/render/dress.ts'
import { BODY } from '../src/render/body.ts'
import { limbs, pieces } from '../src/render/figure/joints.ts'

// A bent elbow shows what a straight arm covers: the ends of both halves of the sleeve, and the inside of armor above and below.
const read = async (file: string) => {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  return new Map(
    scene.children.map((o): [string, THREE.Mesh[]] => {
      const all: THREE.Mesh[] = []
      o.traverse(m => m instanceof THREE.Mesh && all.push(m))
      return [(o.userData.name as string | undefined) ?? o.name, all]
    }),
  )
}
const figure = await read('figure'),
  SIDES = [
    ['L', -1],
    ['R', 1],
  ] as const,
  /** The parts of what is on an arm, by joint. */
  shared = (meshes: THREE.Mesh[], bone: string, slot: string) =>
    meshes.flatMap(({ geometry }) => limbs({ bone, slot, geometry } as Worn)),
  point = (g: THREE.BufferGeometry, i: number) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i)
/** The halves of a sleeve and what fills the elbow between them, all measured from the elbow. */
function sleeve(side: 'L' | 'R', s: number) {
  const mesh = figure.get(`arm${side}`)!.filter(m => (m.material as THREE.Material).name === 'sleeve'),
    parts = new Map(shared(mesh, `arm${side}`, 'body')),
    fore = parts.get(`fore${side}`)!,
    upper = parts.get(`arm${side}`)!.clone(),
    elbow = new THREE.Vector3(s * Math.sin(BODY.splay), -Math.cos(BODY.splay), 0).multiplyScalar(BODY.elbow),
    loose = [...pieces(fore, fore.index!.array)],
    knob = loose.find(p => Math.abs(p.low + p.high) < 0.001)!
  assert.ok(knob, 'something fills the elbow')
  upper.translate(-elbow.x, -elbow.y, -elbow.z)
  return { fore, upper, knob }
}

test('no end of a sleeve comes out of the elbow, however far it bends', () => {
  for (const [side, s] of SIDES) {
    const { fore, upper, knob } = sleeve(side, s),
      planes = knob.faces.map(f => {
        const [a, b, c] = [0, 1, 2].map(k => point(fore, fore.index!.array[f + k]))
        return new THREE.Plane().setFromCoplanarPoints(a, b, c)
      }),
      out = (p: THREE.Vector3) => Math.max(...planes.map(q => q.distanceToPoint(p))),
      down = new THREE.Vector3(s * Math.sin(BODY.splay), -Math.cos(BODY.splay), 0),
      across = new THREE.Vector3(Math.cos(BODY.splay), s * Math.sin(BODY.splay), 0),
      /** What is past the elbow, seen from its own half. */
      past = (g: THREE.BufferGeometry, way: number) =>
        Array.from({ length: g.attributes.position.count }, (_, i) => point(g, i)).filter(p => p.dot(down) * way > 0),
      ends = past(upper, 1),
      others = past(fore, -1).filter(p => p.length() < 0.09 && p.dot(down) < -0.014)
    assert.ok(planes.every(p => p.constant < 0) && ends.length > 8 && others.length > 8)
    // The upper half turns in the knob, which goes with the lower one.
    for (let bend = 0; bend <= 2.6; bend += 0.1)
      for (const p of ends) {
        const far = out(p.clone().applyAxisAngle(across, -bend))
        assert.ok(far < 0.002, `${side}: bent by ${bend.toFixed(1)}, ${(far * 1000).toFixed(1)} mm out`)
      }
    for (const p of others) assert.ok(out(p) < 0.002, `${side}: ${(out(p) * 1000).toFixed(1)} mm out`)
  }
})
test('on a straight arm nothing of the elbow comes through the sleeve', () => {
  const ray = new THREE.Raycaster()
  for (const [side, s] of SIDES) {
    const { fore, upper, knob } = sleeve(side, s),
      parts = [upper, fore].map(g => {
        const own = g.clone()
        // The sleeve alone.
        if (g === fore) own.setIndex([...g.index!.array].filter((_, i) => !knob.faces.includes(i - (i % 3))))
        return new THREE.Mesh(own, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      })
    for (const i of new Set(knob.faces.flatMap(f => [0, 1, 2].map(k => fore.index!.array[f + k])))) {
      const p = point(fore, i),
        down = new THREE.Vector3(s * Math.sin(BODY.splay), -Math.cos(BODY.splay), 0),
        out = p.clone().addScaledVector(down, -p.dot(down)).normalize()
      ray.set(p, out)
      assert.ok(ray.intersectObjects(parts).length, `${side}: ${p.toArray().map(v => v.toFixed(3))} is bare`)
    }
  }
})
test('nothing at a bent elbow is as dark as it was on a straight arm', () => {
  for (const [side, s] of SIDES) {
    const { fore, upper } = sleeve(side, s)
    for (const g of [fore, upper])
      for (let i = 0; i < g.attributes.position.count; i++)
        if (Math.abs(point(g, i).y) < 0.03)
          assert.ok(g.attributes.color.getX(i) > 0.45, `${side}: ${g.attributes.color.getX(i)}`)
  }
})
test('armor on an arm is closed where a bent elbow or a raised arm lets one look into it', async () => {
  const items = new Map(
      (await Promise.all(['limbs', 'outfits', 'forge'].map(f => read(`wardrobe/${f}`)))).flatMap(m => [...m]),
    ),
    ray = new THREE.Raycaster(),
    down = new THREE.Vector3(Math.sin(BODY.splay), -Math.cos(BODY.splay), 0),
    across = new THREE.Vector3(Math.cos(BODY.splay), Math.sin(BODY.splay), 0),
    ahead = new THREE.Vector3(0, 0, -1)
  for (const [name, way, off] of [
    ...['gauntlets', 'bracers', 'spiked', 'tech', 'wraps'].map((n): [string, number, number] => [
      `arms/${n}`,
      -1,
      0.07,
    ]),
    ...['round', 'layered', 'spiked', 'tech', 'mantle', 'funnels'].map((n): [string, number, number] => [
      `shoulders/${n}`,
      1,
      0.095,
    ]),
  ]) {
    const meshes = items
        .get(`${name}@armR`)!
        .map(m => new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))),
      mid = way < 0 ? BODY.elbow : 0.09
    // Beside the sleeve, on each side of it, looking along the arm.
    for (let a = 0; a < 8; a++) {
      const t = (a / 8) * 2 * Math.PI + 0.3,
        from = down
          .clone()
          .multiplyScalar(mid + way * 0.3)
          .addScaledVector(across, Math.sin(t) * off)
          .addScaledVector(ahead, Math.cos(t) * off)
      ray.set(from, down.clone().multiplyScalar(-way))
      const hit = ray.intersectObjects(meshes)[0]
      assert.ok(hit, `${name}: open at ${t.toFixed(1)}`)
      const y = down.dot(hit.point)
      assert.ok(way < 0 ? y < BODY.elbow + 0.01 : y > 0.05, `${name}: open as far as ${y.toFixed(3)}`)
      assert.ok(hit.face!.normal.dot(ray.ray.direction) < 0, `${name}: seen from its back`)
    }
  }
})
