import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fresh, startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { Prints } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'

// Robes, kilts and aprons on the real models: the legs under them never come through, however far they swing.
const read = async (file: string) => {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  return scene.children.map((o): [string, Piece[]] => {
    const pieces: Piece[] = []
    o.traverse(m => {
      if (m instanceof THREE.Mesh) pieces.push({ geometry: m.geometry, material: m.material.name })
    })
    return [(o.userData.name as string | undefined) ?? o.name, pieces]
  })
}
const figure = new Map(await read('figure')),
  wardrobe = new Map(
    (await Promise.all(['limbs', 'outfits', 'body', 'tailor', 'forge'].map(f => read(`wardrobe/${f}`)))).flat(),
  )
const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
})
const HZ = 60

/** Somebody dressed like this who goes at this speed, and what is drawn of them. */
function walker(worn: object, speed: number, jumps = false) {
  const f = new Figure(
      { figure, wardrobe, plastic: new THREE.Texture() } as unknown as Assets,
      new THREE.Scene(),
      new Prints(),
    ),
    pos = new THREE.Vector3(),
    person = {
      seat: null as object | null,
      perch: null,
      roost: null,
      pos,
      prev: pos,
      vel: new THREE.Vector3(0, 0, -speed),
      normal: new THREE.Vector3(0, 1, 0),
      yaw: 0,
      bank: 0,
      nose: 0,
      landed: 0,
      grounded: true,
      gliding: false,
      swimming: false,
      flying: false,
    },
    sim = {
      alpha: 1,
      time: 0,
      physics: {
        castRay: (r: { origin: THREE.Vector3 }) => ({ timeOfImpact: r.origin.y, collider: { parent: () => null } }),
      },
      emotes: { playing: new Map() },
      bodyPose() {},
      build: {
        figures: new Set(),
        rapier: {
          Ray: class {
            origin: unknown
            dir: unknown
            constructor(origin: unknown, dir: unknown) {
              this.origin = origin
              this.dir = dir
            }
          },
        },
        parts: { get: () => null },
      },
    }
  f.wear({ ...startLook(), ...worn } as ReturnType<typeof startLook>)
  let frame = 0
  const step = () => {
    pos.z -= speed / HZ
    if (jumps) {
      const turn = ((frame % HZ) / HZ) * Math.PI
      pos.y = 0.6 * Math.sin(turn)
      person.vel.y = 2 * Math.cos(turn)
      person.grounded = frame % HZ > 56
    }
    frame++
    f.update(person as never, sim as never, 1 / HZ, 0, false, 0)
  }
  return { f, step }
}
interface Drawn {
  slot: string
  bone: string
  group: THREE.Group
  id: number
  shape: THREE.BufferGeometry
}
const drawn = (f: Figure) =>
  (f as unknown as { batches: { mesh: THREE.BatchedMesh; pieces: Drawn[] }[] }).batches.flatMap(({ mesh, pieces }) =>
    pieces.map(p => ({ mesh, ...p })),
  )
/** The cloth of a piece of clothing as it is drawn just now, seen from the hips. */
const cloth = (f: Figure, slot: string) =>
  drawn(f)
    .filter(p => p.slot === slot && p.group === f.bone.hips)
    .map(({ mesh, id }) => {
      const at = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(id))!,
        all = mesh.geometry.attributes.position.array,
        g = new THREE.BufferGeometry()
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(all.slice(at.vertexStart * 3, (at.vertexStart + at.vertexCount) * 3), 3),
      )
      g.setIndex(
        Array.from(
          mesh.geometry.index!.array.slice(at.indexStart, at.indexStart + at.indexCount),
          i => i - at.vertexStart,
        ),
      )
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    })
/** How far anything on the legs is outside the cloth. What is under the hem may be: there the first cloth is on the far side. */
function through(f: Figure) {
  const around = cloth(f, 'legs'),
    ray = new THREE.Raycaster(),
    from = f.bone.hips.matrixWorld.clone().invert(),
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    dir = new THREE.Vector3()
  assert.ok(around.length)
  let worst = 0
  for (const { slot, bone, group, shape } of drawn(f)) {
    if (slot !== 'body' || !/^leg/.test(bone)) continue
    m.multiplyMatrices(from, group.matrixWorld)
    for (let i = 0; i < shape.attributes.position.count; i += 37) {
      p.fromBufferAttribute(shape.attributes.position, i).applyMatrix4(m)
      const far = Math.hypot(p.x, p.z)
      if (p.y > -0.02 || far < 0.1) continue
      dir.set(-p.x / far, 0, -p.z / far)
      ray.set(p.clone().addScaledVector(dir, -1), dir)
      const out = (ray.intersectObjects(around, false)[0]?.distance ?? 1) - 1
      if (out < 0.2) worst = Math.max(worst, out)
    }
  }
  return worst
}

test('no leg comes through a robe, at a walk, at a run or in a jump', () => {
  for (const [speed, jumps] of [
    [0, false],
    [1.4, false],
    [4.3, false],
    [7.4, false],
    [4.3, true],
  ] as const) {
    const { f, step } = walker({ legs: fresh('legs', 'robe') }, speed, jumps)
    for (let i = 0; i < 82; i++) {
      step()
      if (i < 60 || i % 7) continue
      const out = through(f)
      assert.ok(out < 0.004, `${(out * 1000).toFixed()} mm out at ${speed} m/s${jumps ? ', jumping' : ''}`)
    }
  }
})
test('a robe hangs as it was sewn from somebody who stands, and is no longer when they run', () => {
  const low = (f: Figure) =>
      Math.min(...cloth(f, 'legs').map(m => (m.geometry.computeBoundingBox(), m.geometry.boundingBox!.min.y))),
    still = walker({ legs: fresh('legs', 'robe') }, 0),
    fast = walker({ legs: fresh('legs', 'robe') }, 7.4)
  for (let i = 0; i < 70; i++) {
    still.step()
    fast.step()
    assert.ok(low(fast.f) > low(still.f) - 0.002)
  }
  for (const { mesh, group, shape, id } of drawn(still.f)) {
    if (group !== still.f.bone.hips || !mesh.geometry) continue
    const { vertexStart } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(id))!,
      now = mesh.geometry.attributes.position,
      sewn = shape.attributes.position
    for (let i = 0; i < sewn.count; i += 5)
      assert.ok(Math.abs(now.getY(vertexStart + i) - sewn.getY(i)) < 0.004, 'the hem stays where it is')
  }
})
test('the strips of a kilt swing, and none of them is stretched', () => {
  const { f, step } = walker({ legs: fresh('legs', 'kilt') }, 7.4),
    sewn = drawn(f).filter(p => p.slot === 'legs' && p.group === f.bone.hips),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    long = (g: THREE.BufferGeometry, i: number, k: number) =>
      a.fromBufferAttribute(g.attributes.position, i).distanceTo(b.fromBufferAttribute(g.attributes.position, k))
  assert.ok(sewn.length)
  let most = 0,
    swing = 0,
    edges = 0,
    longer = 0
  for (let i = 0; i < 80; i++) {
    step()
    if (i < 50 || i % 5) continue
    for (const [n, { geometry }] of cloth(f, 'legs').entries()) {
      const { shape } = sewn[n],
        { array } = geometry.index!
      for (let c = 0; c < array.length; c += 3) {
        const was = long(shape, array[c], array[c + 1])
        if (was < 0.015) continue
        const now = long(geometry, array[c], array[c + 1]) / was
        edges++
        if (now > 1.15) longer++
        most = Math.max(most, now)
      }
      for (let c = 0; c < shape.attributes.position.count; c++)
        swing = Math.max(swing, geometry.attributes.position.getY(c) - shape.attributes.position.getY(c))
    }
  }
  assert.ok(swing > 0.05, `a knee lifts a strip, ${swing} m`)
  // Only around the outside of its bend is a strip any longer.
  assert.ok(longer < edges * 0.1, `${longer} of ${edges} edges are longer than they were sewn`)
  assert.ok(most < 2.5, `an edge is ${most} times as long as it was`)
})
test('an apron goes around the robe under it', () => {
  const { f, step } = walker({ legs: fresh('legs', 'robe'), chest: fresh('chest', 'apron') }, 4.3),
    ray = new THREE.Raycaster()
  for (let i = 0; i < 90; i++) {
    step()
    if (i < 50 || i % 8) continue
    const robe = cloth(f, 'legs'),
      apron = cloth(f, 'chest')
    // Forward is -z, and it is slit in the middle.
    for (const x of [-0.12, -0.06, 0.06, 0.12]) {
      ray.set(new THREE.Vector3(x, -0.15, -2), new THREE.Vector3(0, 0, 1))
      const [outer] = ray.intersectObjects(apron, false),
        [inner] = ray.intersectObjects(robe, false)
      assert.ok(outer && inner, `there is an apron at ${x}`)
      assert.ok(outer.distance < inner.distance, `at ${x} the robe is ${outer.distance - inner.distance} m out`)
    }
  }
})
