import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { BODY, JOINTS } from '../src/render/body.ts'
import { Prints } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'
import type { Lent } from '../src/render/figure/walk.ts'

// A cast that poses its figures itself, in football or in a battle, and leaves some of that to the gait.
const bytes = readFileSync(new URL('../public/assets/figure.glb', import.meta.url)),
  { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, ''),
  figure = new Map(
    scene.children.map((o): [string, Piece[]] => {
      const pieces: Piece[] = []
      o.traverse(m => {
        if (m instanceof THREE.Mesh) pieces.push({ geometry: m.geometry, material: m.material.name })
      })
      return [(o.userData.name as string | undefined) ?? o.name, pieces]
    }),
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
const FLOOR = 2,
  SIZE = 1.3,
  /** As football does it: everybody is updated with the same person, who stands somewhere else. */
  person = {
    seat: null,
    perch: null,
    roost: null,
    pos: new THREE.Vector3(50, 9, 50),
    prev: new THREE.Vector3(50, 9, 50),
    vel: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    yaw: 1,
    bank: 0,
    nose: 0,
    landed: 0,
    grounded: true,
    gliding: false,
    swimming: false,
    flying: false,
  }
/** A runner whose cast leans the body and holds the arms and one leg in its own way, facing `yaw` to the left of the way they run. */
function runner(speed: number, yaw = 0) {
  const rays = { cast: 0 },
    f = new Figure(
      { figure, wardrobe: new Map(), plastic: new THREE.Texture() } as unknown as Assets,
      new THREE.Scene(),
      new Prints(),
    ),
    sim = {
      alpha: 1,
      time: 0,
      emotes: { playing: new Map() },
      build: {
        parts: { get: () => null },
        figures: new Set(),
        rapier: {
          Ray: class {
            origin = { x: 0, y: 0, z: 0 }
          },
        },
      },
      physics: {
        castRay: (ray: { origin: { y: number } }) => {
          rays.cast++
          return { timeOfImpact: ray.origin.y - FLOOR, collider: { parent: () => null } }
        },
      },
    }
  let z = 0
  f.wear(startLook())
  f.root.scale.setScalar(SIZE)
  f.over = (b, body) => {
    f.root.position.set(3, FLOOR, z)
    f.root.rotation.set(0, yaw, 0)
    body.rotation.x = -0.2
    b.torso.rotation.set(-0.1, 0.2, 0)
    b.armL.rotation.set(1.1, 0, -0.3)
    b.armR.rotation.set(-0.4, 0, 0.2)
    b.legL.rotation.set(0.9, 0, 0)
    b.legR.rotation.set(-0.5, 0, 0)
  }
  return {
    f,
    rays,
    frame(lent: Lent | null, dt = 1 / 60) {
      z -= speed * dt
      f.lent = lent
      f.update(person as never, sim as never, dt, 0, false, 0)
    },
  }
}
const poses = (f: Figure, names = Object.keys(f.bone)) =>
  names.map(n => ({
    n,
    p: f.bone[n].getWorldPosition(new THREE.Vector3()).sub(f.root.position),
    q: f.bone[n].getWorldQuaternion(new THREE.Quaternion()),
  }))
function same(a: ReturnType<typeof poses>, b: ReturnType<typeof poses>, told: string, near = 1e-6) {
  for (const [i, { n, p, q }] of a.entries()) {
    assert.ok(p.distanceTo(b[i].p) < near, `${told}: ${n} is off by ${p.distanceTo(b[i].p)}`)
    assert.ok(q.angleTo(b[i].q) < Math.max(near, 1e-3), `${told}: ${n} is turned by ${q.angleTo(b[i].q)}`)
  }
}

test('a cast that lends nothing has its figure to itself', () => {
  const alone = runner(6),
    none = runner(6)
  for (let i = 0; i < 90; i++) {
    alone.frame(null)
    none.frame({ legs: 0, arms: 0 })
    same(poses(alone.f), poses(none.f), `frame ${i}`)
  }
  assert.equal(alone.rays.cast + none.rays.cast, 0, 'nobody looks for ground')
  for (const n in JOINTS) assert.ok(alone.f.bone[n].quaternion.angleTo(new THREE.Quaternion()) < 1e-6, `${n} is bent`)
})
test('lent legs run under a pose that stays as it is, and their boots stay where they stand', () => {
  for (const speed of [3, 6, 8]) {
    const posed = runner(speed),
      lent = runner(speed),
      upper = ['torso', 'head', 'armL', 'armR', 'handL', 'handR', 'foreL', 'foreR'],
      sole = new THREE.Vector3(0, -BODY.ankle, -BODY.toe)
    let bent = 0,
      planted = 0
    const was: (THREE.Vector3 | null)[] = [null, null]
    for (let i = 0; i < 200; i++) {
      posed.frame(null)
      lent.frame({ legs: 1, arms: 0, floor: FLOOR })
      if (i < 60) continue
      const [a, b] = [poses(posed.f, upper), poses(lent.f, upper)]
      for (const [k, { n, q }] of a.entries()) assert.ok(q.angleTo(b[k].q) < 1e-3, `${n} is turned`)
      for (const [k, side] of (['L', 'R'] as const).entries()) {
        bent = Math.max(bent, lent.f.bone[`shin${side}`].quaternion.angleTo(new THREE.Quaternion()))
        // The toe of a boot on the ground: it carries, and rolls, and does not slide.
        const toe = lent.f.bone[`boot${side}`].localToWorld(sole.clone()),
          before = was[k]
        assert.ok(toe.y > FLOOR - 0.03, `a toe is ${FLOOR - toe.y} in the ground`)
        if (before && toe.y < FLOOR + 0.004 && before.y < FLOOR + 0.004) {
          planted++
          assert.ok(Math.abs(toe.z - before.z) < 0.03, `at ${speed}: a toe slid ${toe.z - before.z}`)
        }
        was[k] = toe
      }
    }
    assert.ok(bent > 0.8, `knees bend by ${bent}`)
    assert.ok(planted > 20, `${planted} frames on the ground`)
    assert.equal(lent.rays.cast, 0, 'a level floor needs no looking for')
  }
})
test('lent arms swing with bent elbows over legs that stay posed', () => {
  const posed = runner(6),
    lent = runner(6),
    legs = ['legL', 'legR', 'bootL', 'bootR', 'torso', 'hips']
  let least = 9,
    most = -9
  for (let i = 0; i < 120; i++) {
    posed.frame(null)
    lent.frame({ legs: 0, arms: 1 })
    same(poses(posed.f, legs), poses(lent.f, legs), `frame ${i}`)
    if (i < 40) continue
    const { z } = lent.f.bone.handL.getWorldPosition(new THREE.Vector3()).sub(lent.f.root.position)
    least = Math.min(least, z)
    most = Math.max(most, z)
    assert.ok(lent.f.bone.foreL.quaternion.angleTo(new THREE.Quaternion()) > 0.4, 'the elbow is straight')
  }
  assert.ok(most - least > 0.25, `the hand swings by ${most - least}`)
  assert.ok(lent.rays.cast > 0, 'the ground is looked for when nobody says where it is')
})
test('a cast may lend one arm and keep the other one', () => {
  const posed = runner(6),
    both = runner(6),
    one = runner(6)
  for (let i = 0; i < 90; i++) {
    posed.frame(null)
    both.frame({ legs: 1, arms: 1, floor: FLOOR })
    one.frame({ legs: 1, arms: [1, 0], floor: FLOOR })
    same(poses(both.f, ['armL', 'foreL', 'handL']), poses(one.f, ['armL', 'foreL', 'handL']), `lent, frame ${i}`)
    for (const n of ['armR', 'foreR', 'handR'])
      assert.ok(posed.f.bone[n].quaternion.angleTo(one.f.bone[n].quaternion) < 1e-6, `${n} is not the cast's`)
  }
})
test('what is lent comes and goes without a jerk, and is all given back', () => {
  const posed = runner(6),
    lent = runner(6)
  let was: ReturnType<typeof poses> | null = null
  for (let i = 0; i < 300; i++) {
    const on = i % 100 >= 30 && i % 100 < 70 ? 1 : 0
    posed.frame(null)
    lent.frame({ legs: on, arms: on, floor: FLOOR })
    const now = poses(lent.f)
    if (was)
      for (const [k, { n, p }] of now.entries())
        assert.ok(p.distanceTo(was[k].p) < 0.22, `${n} jumps by ${p.distanceTo(was[k].p)} in frame ${i}`)
    was = now
    if (i % 100 === 29) same(poses(posed.f), now, `frame ${i}`)
  }
})

test('the hips keep their height whichever way somebody runs', () => {
  const lowest = (speed: number, way: number) => {
    const r = runner(speed, (way * Math.PI) / 180)
    let low = Infinity
    for (let i = 0; i < 200; i++) {
      r.frame({ legs: 1, arms: 1, floor: FLOOR })
      if (i > 60) low = Math.min(low, r.f.bone.hips.getWorldPosition(new THREE.Vector3()).y - FLOOR)
    }
    return low / SIZE
  }
  for (const speed of [0.5, 0.9, 1.3, 2, 4, 6, 8]) {
    const ahead = lowest(speed, 0)
    assert.ok(ahead > 0.53, `${ahead} running ahead at ${speed}`)
    for (const way of [45, 90, 100, 135, 180, -90]) {
      const low = lowest(speed, way)
      // Whoever steps up slowly to a side stands with legs wide apart, and so a little lower.
      assert.ok(
        low > ahead - (speed < 1.5 ? 0.065 : 0.04),
        `down to ${low} from ${ahead} at ${speed}, ${way} degrees off`,
      )
    }
  }
})
