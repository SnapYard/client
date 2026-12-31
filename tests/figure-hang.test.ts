// What hangs from the waist of somebody on foot: whatever their legs do, it lies over them, and a cape lies over all of it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fresh, startLook } from '../src/core/look.ts'
import { MOVES, type Emote } from '../src/core/emotes.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BRICK, PLATE, STUD } from '../src/core/units.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { COLS, ROWS } from '../src/render/cape.ts'
import { Prints } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'
import { pieces } from '../src/render/figure/joints.ts'
import { walker } from './on-foot.ts'

await RAPIER.init()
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
walker()
const assets = {
  figure: new Map(await read('figure')),
  wardrobe: new Map(
    (await Promise.all(['limbs', 'outfits', 'body', 'tailor', 'forge'].map(f => read(`wardrobe/${f}`)))).flat(),
  ),
  plastic: new THREE.Texture(),
} as unknown as Assets

type Leg = [from: number, x: number, z: number, run?: boolean, jump?: boolean]
const WAYS: Record<string, Leg[]> = {
  walk: [
    [0.5, 0, -1],
    [2, 0, 0],
  ],
  'run, turn and stop': [
    [0.5, 0, -1, true],
    [2, 1, 0, true],
    [2.8, 0, 0],
  ],
  'walk backward': [
    [0.5, 0, 1],
    [1.8, 0, 0],
  ],
  'running jump': [
    [0.5, 0, -1, true],
    [1.5, 0, -1, true, true],
    [1.6, 0, -1, true],
    [2.8, 0, 0],
  ],
  stairs: [
    [0.5, 0, -1, true],
    [2, 0, 0],
    [2.4, 0, 1, true],
    [3.6, 0, 0],
  ],
}
const _p = new THREE.Vector3()
interface Drawn {
  slot: string
  group: THREE.Group
  id: number
  shape: THREE.BufferGeometry
  mesh: THREE.BatchedMesh
}

function hanging(
  worn: object,
  way: Leg[],
  climb: string,
  each: (f: Figure, t: number, cloth: THREE.Mesh[]) => void,
  hz = 60,
  move?: Emote,
) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain, build } = sim,
    f = new Figure(assets, new THREE.Scene(), new Prints())
  f.wear({ ...startLook(), ...worn })
  terrain.ensure(0, 0, 26)
  const ground = terrain.heightAt(0, 0)
  if (climb === 'stairs')
    for (let n = 0; n < 3; n++)
      build.place(
        'stairs-4x4',
        0,
        { pos: new THREE.Vector3(0, ground + n * 6 * PLATE, -3 - n * 3 * STUD), quat: new THREE.Quaternion() },
        null,
      )
  if (climb === 'tall steps')
    for (let n = 0; n < 4; n++)
      for (let i = 0; i <= n; i++)
        build.place(
          'brick-2x4',
          0,
          { pos: new THREE.Vector3(0, ground + i * BRICK, -2 - n * 2 * STUD), quat: new THREE.Quaternion() },
          null,
        )
  c.teleport(new THREE.Vector3(0, ground + 0.02, 0))
  // As a battle does it: its own pose, a knee up in a spell, over legs that it lends to the gait in part.
  if (climb === 'a knee raised in a battle') {
    f.lent = { legs: 0, arms: 0, floor: ground }
    f.over = (b, body) => {
      const up = Math.sin(Math.min(1, sim.time) * Math.PI)
      f.root.position.set(c.pos.x, ground, c.pos.z)
      f.root.rotation.set(0, c.yaw, 0)
      body.rotation.x = -0.1 * up
      b.legL.rotation.set(0.55 * up, 0, 0)
      b.legR.rotation.set(-0.3 * up, 0, 0)
      f.lent!.legs = sim.time > 1 ? 1 : 0
    }
  }
  const drawn = f.batches.flatMap(({ mesh, pieces }) => pieces.map((p): Drawn => ({ mesh, ...p }))),
    cloth: THREE.Mesh[] = [],
    copies = drawn
      .filter(p => p.group === f.bone.hips && (p.slot === 'legs' || p.slot === 'chest'))
      .map(({ mesh, id }) => {
        const at = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(id))!,
          from = mesh.geometry.attributes.position.array,
          g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at.vertexCount * 3), 3))
        g.setIndex(
          Array.from(
            mesh.geometry.index!.array.slice(at.indexStart, at.indexStart + at.indexCount),
            i => i - at.vertexStart,
          ),
        )
        cloth.push(new THREE.Mesh(g, both))
        return () => {
          g.attributes.position.array.set(from.slice(at.vertexStart * 3, (at.vertexStart + at.vertexCount) * 3))
          g.computeBoundingSphere()
          g.computeBoundingBox()
        }
      })
  for (let i = 0; i < (way.at(-1)![0] + 0.8) * hz; i++) {
    const t = i / hz,
      [, x, z, run = false, jump = false] = way.findLast(w => w[0] <= t + 1e-6) ?? [0, 0, 0]
    Object.assign(sim.input, { x, z, run, jump })
    for (let tick = 0; tick < 120 / hz; tick++) sim.step()
    f.update(c, sim as never, 1 / hz, 0, false, 0)
    if (move && !sim.emotes.playing.size && t < 0.4) sim.emotes.start(0, move, c.yaw, sim.time)
    if (t < 0.4) continue
    for (const copy of copies) copy()
    each(f, t, cloth)
  }
  sim.physics.free()
  f.dispose()
}
/** The thighs, knees and shins, as solids, and what of them is in front: there cloth lies on them. */
const solids = (f: Figure) =>
  f.batches.flatMap(b =>
    b.pieces.flatMap(({ slot, group, shape }) => {
      const name = Object.keys(f.bone).find(n => f.bone[n] === group) ?? '',
        at = shape.attributes.position
      if (slot !== 'body' || !/^(leg|knee|shin)[LR]$/.test(name)) return []
      const points = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i))
      return [
        {
          group,
          hull: new ConvexHull().setFromPoints(points),
          front: /^shin/.test(name)
            ? []
            : points.filter((p, i) => i % 3 === 0 && p.z < -0.06 && Math.abs(p.x) < 0.07 && p.y < 0 && p.y > -0.19),
        },
      ]
    }),
  )
const _m = new THREE.Matrix4(),
  _back = new THREE.Matrix4(),
  _inv = new THREE.Matrix4(),
  _out = new THREE.Vector3(),
  ray = new THREE.Raycaster(),
  both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
/** How far any of the cloth is inside a leg, and how much of the front of the thighs and knees has no cloth over it, of all that is near
 * enough to the waist for the shortest cloth to reach. */
function legs(f: Figure, limbs: ReturnType<typeof solids>, parts: THREE.Mesh[]) {
  let inside = 0,
    bare = 0,
    all = 0
  _inv.copy(f.bone.hips.matrixWorld).invert()
  for (const { group, hull, front } of limbs) {
    _m.multiplyMatrices(_inv, group.matrixWorld)
    _back.copy(_m).invert()
    for (const { geometry } of parts) {
      const at = geometry.attributes.position
      for (let i = 0; i < at.count; i += 3) {
        // Around the waist a thigh goes into the hips.
        if (_p.fromBufferAttribute(at, i).y > -0.02) continue
        _p.applyMatrix4(_back)
        let deep = 9
        for (const { normal, constant } of hull.faces) {
          deep = Math.min(deep, constant - normal.dot(_p))
          if (deep < 0) break
        }
        inside = Math.max(inside, deep)
      }
    }
    _out.set(0, 0, -1).transformDirection(_m)
    for (const p of front) {
      all++
      _p.copy(p).applyMatrix4(_m)
      if (Math.hypot(_p.y - 0.03, _p.z + 0.15) > 0.18 || _p.z > -0.16) continue
      ray.set(_p.addScaledVector(_out, -0.02), _out)
      ray.far = 1
      if (!ray.intersectObjects(parts, false).length) bare++
    }
  }
  return { inside, bare: bare / all }
}
/** How far any of the cloth sticks out behind the cape. */
function behind(f: Figure, parts: THREE.Mesh[]) {
  const { now } = f.cape as unknown as { now: Float32Array },
    index: number[] = [],
    g = new THREE.BufferGeometry()
  _inv.copy(f.bone.hips.matrixWorld).invert()
  for (let r = 0; r < ROWS - 1; r++)
    for (let k = 0; k < COLS - 1; k++) {
      const a = r * COLS + k
      index.push(a, a + 1, a + COLS, a + COLS + 1, a + COLS, a + 1)
    }
  g.setFromPoints(
    Array.from({ length: ROWS * COLS }, (_, i) => new THREE.Vector3().fromArray(now, i * 3).applyMatrix4(_inv)),
  ).setIndex(index)
  const cape = new THREE.Mesh(g, both)
  let most = 0
  _out.set(0, 0, -1)
  ray.far = 0.25
  for (const { geometry } of parts) {
    const at = geometry.attributes.position
    for (let i = 0; i < at.count; i += 7) {
      if (_p.fromBufferAttribute(at, i).z < 0.05) continue
      ray.set(_p, _out)
      most = Math.max(most, ray.intersectObject(cape, false)[0]?.distance ?? 0)
    }
  }
  return most
}
/** How far any of the cloth in front goes to the side from where it hangs when they stand: then it slides off a raised thigh. */
function aside(parts: THREE.Mesh[], rest: Float32Array[]) {
  let most = 0
  for (const [n, { geometry }] of parts.entries()) {
    const { array } = geometry.attributes.position,
      stood = (rest[n] ??= array.slice() as Float32Array)
    for (let i = 0; i < array.length; i += 3)
      if (stood[i + 2] < -0.13 && Math.abs(stood[i]) < 0.2) most = Math.max(most, Math.abs(array[i] - stood[i]))
  }
  return most
}
/** The longest way that any of it goes from one picture to the next. */
function jump(parts: THREE.Mesh[], before: Float32Array[]) {
  let most = 0
  for (const [n, { geometry }] of parts.entries()) {
    const { array } = geometry.attributes.position,
      was = before[n]
    if (was)
      for (let i = 0; i < array.length; i += 21)
        most = Math.max(most, Math.hypot(array[i] - was[i], array[i + 1] - was[i + 1], array[i + 2] - was[i + 2]))
    before[n] = array.slice() as Float32Array
  }
  return most
}

const kilt = fresh('legs', 'kilt'),
  robe = fresh('legs', 'robe'),
  apron = fresh('chest', 'apron'),
  WEARS: Record<string, object> = {
    'a kilt': { legs: kilt, back: fresh('back', 'royal') },
    'a robe': { legs: robe, back: fresh('back', 'dust') },
    'an apron': { chest: apron },
    'an apron over a robe': { chest: apron, legs: robe },
  }
for (const [name, worn] of Object.entries(WEARS))
  test(`${name} lies over the legs, whatever they do`, () => {
    for (const [doing, way] of Object.entries(WAYS)) {
      const worst = { inside: 0, bare: 0, behind: 0, aside: 0, jump: 0 },
        when = { inside: 0, bare: 0, behind: 0, aside: 0, jump: 0 },
        before: Float32Array[] = [],
        rest: Float32Array[] = []
      let limbs: ReturnType<typeof solids> | undefined,
        frame = 0
      hanging(worn, way, doing, (f, t, parts) => {
        const note = (what: keyof typeof worst, value: number) => {
          if (value > worst[what]) [worst[what], when[what]] = [value, t]
        }
        limbs ??= solids(f)
        note('jump', jump(parts, before))
        if (frame++ % 3) return
        const now = legs(f, limbs, parts)
        note('inside', now.inside)
        note('bare', now.bare)
        note('aside', aside(parts, rest))
        if (f.cape.mesh.visible) note('behind', behind(f, parts))
      })
      const told = (what: keyof typeof worst) => `${worst[what].toFixed(3)} at ${when[what].toFixed(2)} s, ${doing}`
      assert.ok(worst.inside < 0.01, `it is inside a leg by ${told('inside')}`)
      assert.ok(worst.behind < 0.02, `it sticks out behind the cape by ${told('behind')}`)
      assert.ok(worst.jump < 0.3, `it jumps, in meters: ${told('jump')}`)
      // Between strips and past their ends there is always some of a thigh to be seen.
      if (name === 'a kilt') assert.ok(worst.aside < 0.05, `a strip slides off a thigh by ${told('aside')}`)
      const most = name === 'a kilt' ? 0.18 : 0.02
      assert.ok(worst.bare < most, `this much of the thighs comes through: ${told('bare')}`)
    }
  })

/** A part of what is sewn on cloth, and the cloth near it: for each face the piece of clothing it is in, and its corners. */
type Face = [part: number, a: number, b: number, c: number]
interface Sewn {
  face: Face
  near: Face[]
}
const _t = [0, 1, 2].map(() => new THREE.Vector3()),
  _n = new THREE.Vector3(),
  _mid = new THREE.Vector3(),
  _hit = new THREE.Vector3(),
  line = new THREE.Ray(),
  corner = (at: THREE.BufferGeometry, [, ...ids]: Face) =>
    ids.forEach((i, n) => _t[n].fromBufferAttribute(at.attributes.position, i))
/** How far the cloth is outside of a face that is sewn on it, and how large that face is, if it faces outward. */
function under({ face, near }: Sewn, shapes: THREE.BufferGeometry[]) {
  corner(shapes[face[0]], face)
  _mid.copy(_t[0]).add(_t[1]).add(_t[2]).divideScalar(3)
  _n.subVectors(_t[1], _t[0]).cross(_t[2].sub(_t[0]))
  const size = _n.length()
  if (size < 1e-9 || (_n.x * _mid.x + _n.z * _mid.z) / size < 0.6 * Math.hypot(_mid.x, _mid.z)) return null
  line.direction.copy(_n).divideScalar(-size)
  line.origin.copy(_mid).addScaledVector(line.direction, -0.05)
  let deep = 0
  for (const f of near) {
    corner(shapes[f[0]], f)
    if (line.intersectTriangle(_t[0], _t[1], _t[2], false, _hit))
      deep = Math.max(deep, 0.05 - _hit.distanceTo(line.origin))
  }
  return { deep, size }
}
/** All that shows on the outside of some cloth when it is sewn. */
function sewnOn(f: Figure) {
  const shapes = f.batches.flatMap(b =>
      b.pieces.filter(p => p.group === f.bone.hips && (p.slot === 'legs' || p.slot === 'chest')).map(p => p.shape),
    ),
    loose = shapes.flatMap((g, part) =>
      [...pieces(g, g.index!.array)].map(({ low, high, faces }) => ({
        tall: high - low,
        low,
        faces: faces.map((i): Face => [part, g.index!.getX(i), g.index!.getX(i + 1), g.index!.getX(i + 2)]),
      })),
    ),
    tallest = Math.max(...loose.map(p => p.tall)),
    lowest = Math.min(...loose.map(p => p.low)),
    cloth = loose.filter(p => p.tall > tallest * 0.9 && p.low < lowest + 0.02),
    middle = (face: Face) => {
      corner(shapes[face[0]], face)
      return new THREE.Vector3().add(_t[0]).add(_t[1]).add(_t[2]).divideScalar(3)
    },
    all = cloth.flatMap(p => p.faces.map(face => ({ face, at: middle(face) }))),
    sewn = loose
      .filter(p => !cloth.includes(p))
      .flatMap(p => p.faces)
      .map((face): Sewn => {
        const at = middle(face)
        return { face, near: all.filter(c => c.at.distanceTo(at) < 0.08).map(c => c.face) }
      })
  return sewn.filter(s => under(s, shapes)?.deep === 0)
}
const POSES: [doing: string, way: Leg[], move?: Emote][] = [
  ['standing', [[1, 0, 0]]],
  [
    'turning on the spot',
    [
      [0.5, 0.01, 0],
      [0.9, 0, 0.01],
      [1.3, -0.01, 0],
    ],
  ],
  ...Object.entries(WAYS).map(([doing, way]): [string, Leg[]] => [doing, way]),
  [
    'tall steps',
    [
      [0.5, 0, -1],
      [3, 0, 0],
    ],
  ],
  [
    'a knee raised in a battle',
    [
      [1, 0, -1, true],
      [2, 1, 0],
      [2.6, 0, 0],
    ],
  ],
  ...MOVES.map((move): [string, Leg[], Emote] => [move, [[1.6, 0, 0]], move]),
]
for (const [name, worn, most] of [
  ['a robe', { legs: robe }, 0.002],
  // The tacks at its upper edge dip into it as a thigh comes up.
  ['an apron', { chest: apron }, 0.008],
] as const)
  test(`the strip, the braids and the buckle of ${name} stay on it, whatever its wearer does`, () => {
    for (const [doing, way, move] of POSES) {
      let sewn: Sewn[] | undefined,
        looked = 0
      hanging(
        worn,
        way,
        doing,
        (f, t, parts) => {
          sewn ??= sewnOn(f)
          assert.ok(sewn.length > 200, `${sewn.length} faces are sewn on it`)
          const shapes = parts.map(p => p.geometry)
          let all = 0,
            gone = 0
          for (const s of sewn) {
            const now = under(s, shapes)
            if (!now) continue
            all += now.size
            if (now.deep) gone += now.size
            const mm = (now.deep * 1000).toFixed(1)
            assert.ok(now.deep < most, `the cloth is ${mm} mm in front of it at ${t.toFixed(2)} s, ${doing}`)
          }
          assert.ok(gone < all * 0.01, `${((gone / all) * 100).toFixed(1)}% of it is under the cloth, ${doing}`)
          looked++
        },
        20,
        move,
      )
      assert.ok(looked > 5)
    }
  })
