import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Battle, Fighter } from '../src/core/battle.ts'
import { HEROES } from '../src/core/heroes.ts'
import { fresh, slotOf, startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { BODY } from '../src/render/body.ts'
import { Prints, skeleton, worn } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'
import { grasp, grasps, palmAt, release, type Side } from '../src/render/figure/hands.ts'
import { stance } from '../src/render/stance.ts'

// A hand is closed around whatever it holds, and open otherwise: the rule in src/render/figure/hands.ts, on the real models.
const HANDS = ['handL', 'handR'] as const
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
  clothes = readdirSync(new URL('../public/assets/wardrobe/', import.meta.url)).filter(f => f.endsWith('.glb')),
  wardrobe = new Map((await Promise.all(clothes.map(f => read(`wardrobe/${f.slice(0, -4)}`)))).flat()),
  assets = { figure, wardrobe, plastic: new THREE.Texture() } as unknown as Assets,
  HELD = slotOf.get('held')!.items.map(i => i.id)

// A page that only pretends, for the prints on the face and the shirt.
const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
  element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
Object.assign(globalThis, {
  document: { createElement: element, createElementNS: element },
  Path2D: class {},
  Image: class {
    addEventListener() {}
  },
})

const holding = (id: string) => ({ ...startLook(), held: fresh('held', id) }),
  /** The hands that an item fills, by what it is modeled on. */
  full = (id: string) =>
    ['L', 'R']
      .filter(s => wardrobe.has(`held/${id}@hand${s}`) || wardrobe.has(`held/${id}@arm${s}`))
      .map(s => `hand${s}`)

function somebody() {
  const f = new Figure(assets, new THREE.Scene(), new Prints()),
    none = new THREE.Vector3(),
    person = {
      seat: null as unknown,
      perch: null as unknown,
      roost: null as unknown,
      pos: none,
      prev: none,
      vel: none,
      normal: new THREE.Vector3(0, 1, 0),
      yaw: 0,
      bank: 0,
      nose: 0,
      landed: 0,
      grounded: true,
      gliding: false,
      swimming: false,
    },
    playing = new Map<number, unknown>(),
    seat = { links: [{ group: null, pos: none, quat: new THREE.Quaternion() }] },
    sim = {
      alpha: 1,
      time: 0,
      emotes: { playing },
      bodyPose: (_: unknown, p: THREE.Vector3, q: THREE.Quaternion) => (p.set(0, 0, 0), q.identity()),
      build: {
        parts: new Map([[1, seat]]),
        figures: new Set(),
        rapier: {
          Ray: class {
            origin = {}
          },
        },
      },
      physics: { castRay: () => null },
    }
  return {
    f,
    person,
    playing,
    sim,
    /** Which hands are closed after a second of this. Each shows one shape, whole, at every moment. */
    closed(id = 'none', seconds = 1) {
      f.wear(holding(id))
      let now: string[] = []
      for (let i = 0; i < seconds * 60; i++) {
        sim.time += 1 / 60
        f.update(person as never, sim as never, 1 / 60, 0, false, 0, 'play', 1)
        now = HANDS.filter(hand => {
          const shapes = new Set(
            f.batches.flatMap(({ mesh, pieces }) =>
              pieces.filter(p => p.hand && p.bone === hand && mesh.getVisibleAt(p.id)).map(p => p.hand),
            ),
          )
          assert.equal(shapes.size, 1, `${hand} has one shape`)
          return shapes.has('closed')
        })
      }
      return now
    },
  }
}

test('the figure has both shapes of both hands, and a still picture of it one of each', () => {
  for (const hand of HANDS)
    for (const shape of ['open', 'closed']) assert.ok(figure.has(`${hand}~${shape}`), hand + shape)
  for (const id of HELD) {
    const shown = worn(assets, holding(id)).filter(p => p.hand)
    assert.deepEqual(
      [...new Set(shown.map(p => `${p.bone} ${p.hand}`))].sort(),
      HANDS.map(h => `${h} ${full(id).includes(h) ? 'closed' : 'open'}`),
      id,
    )
  }
})

test('a hand closes around every item there is, and only the hand that the item is on', () => {
  const { f, closed } = somebody()
  for (const id of HELD)
    // The sword that goes with a bow is out as well, away from battles.
    assert.deepEqual(closed(id, 0.05), full(id), `held/${id}`)
  assert.deepEqual(closed('none', 0.05), [])
  assert.ok(full('sword').length === 1 && full('shield').length === 2 && full('daggers').length === 2)
  f.sword = false
  assert.deepEqual(closed('hunter', 0.05), ['handL'], 'with the sword away only the bow is held')
  f.dispose()
})

test('wheels, bars, saddles and winches are held on to, and nothing is while swimming or in an emote', () => {
  const { f, person, playing, sim, closed } = somebody(),
    both = [...HANDS]
  for (const id of ['none', 'wrench']) {
    person.seat = { id: 1 }
    assert.deepEqual(closed(id), both, 'at the wheel')
    person.seat = null
    person.gliding = true
    person.grounded = false
    assert.deepEqual(closed(id), both, 'on the bar of a glider')
    person.gliding = false
    person.roost = { riding: true, eagle: { bank: 0, nose: 0, quat: new THREE.Quaternion(), pos: new THREE.Vector3() } }
    assert.deepEqual(closed(id), both, 'in the saddle')
    person.roost = null
    person.perch = { riding: true, worm: { pull: 0 } }
    assert.deepEqual(closed(id), both, 'at the winches')
    person.perch = null
    person.swimming = true
    assert.deepEqual(closed(id), [], 'swimming')
    person.swimming = false
    person.grounded = true
    closed(id)
    for (const move of ['wave', 'clap', 'cheer', 'shrug']) {
      playing.set(1, { move, start: sim.time, yaw: 0, pitch: 0 })
      assert.deepEqual(closed(id, 0.6), [], move)
    }
    playing.clear()
    assert.deepEqual(closed(id), full(id), 'back on their feet')
  }
  f.dispose()
})

test('the hand on a bowstring is closed until the arrow is let go', () => {
  const { bone, root } = skeleton(),
    fighter = {
      id: 1,
      hero: { id: 'ranger' },
      deed: { do: 'draw', t: 0.5 },
      down: 0,
      pos: new THREE.Vector3(),
      intent: { aim: new THREE.Vector3(0, 1, -9) },
      until: {},
    },
    battle = { time: 1, phase: 'fight', on: () => false },
    pose = () => {
      release(bone)
      stance(bone, root as never, fighter as unknown as Fighter, battle as unknown as Battle)
      return grasps(bone.handR)
    }
  assert.ok(pose())
  Object.assign(fighter, { deed: null })
  battle.time += 0.05
  assert.ok(!pose())
})

test('a pose has a hand closed only for as long as it says so, and once it is settled', () => {
  const { bone } = skeleton()
  grasp(bone.handL, 0.1)
  assert.ok(!grasps(bone.handL))
  grasp(bone.handL)
  assert.ok(grasps(bone.handL) && !grasps(bone.handR))
  release(bone)
  assert.ok(!grasps(bone.handL))
})

test('the closed hand has no hole through it, and the palm is where the game says', () => {
  const hit = (name: string, from: THREE.Vector3, way: THREE.Vector3) => {
      const hits = figure.get(name)!.flatMap(p => {
        const mesh = new THREE.Mesh(p.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
        return new THREE.Raycaster(from, way).intersectObject(mesh)
      })
      return Math.min(...hits.map(h => h.distance))
    },
    down = BODY.reach - BODY.wrist
  for (const [name, side] of [
    ['handL', -1],
    ['handR', 1],
  ] as [string, Side][]) {
    const along = new THREE.Vector3(Math.cos(BODY.splay), side * Math.sin(BODY.splay), 0),
      grip = new THREE.Vector3(side * Math.sin(BODY.splay) * down, -Math.cos(BODY.splay) * down, -0.01)
    // Nothing is seen through it anywhere between the thumb, the fingers and the palm.
    for (let i = 0; i < 24; i++)
      for (const r of [0, 0.02, 0.04, 0.055]) {
        const a = (i / 24) * 2 * Math.PI,
          from = grip.clone().addScaledVector(along, 0.3)
        from.y += Math.sin(a) * r
        from.z += Math.cos(a) * r
        const deep = hit(`${name}~closed`, from, along.clone().negate())
        assert.ok(deep < 0.36, `${name} is open at ${r} from the grip, ${i * 15} degrees around`)
      }
    const off = hit(`${name}~open`, palmAt(side, 0.2), new THREE.Vector3(0, 0, 1)) - 0.2
    assert.ok(Math.abs(off) < 0.008, `${name}'s palm is ${off} from where it should be`)
  }
})

test('a great axe is held in both hands, ready, blocking and through every blow', () => {
  const hero = HEROES.find(h => h.id === 'berserker')!,
    down = BODY.reach - BODY.wrist,
    grip = (side: Side) => new THREE.Vector3(side * Math.sin(BODY.splay) * down, -Math.cos(BODY.splay) * down, -0.01),
    along = new THREE.Vector3(Math.cos(BODY.splay), Math.sin(BODY.splay), 0)
  const held = (what: string, deed: object | null, blocking = false) => {
    const { root, bone } = skeleton()
    const f = { id: 1, hero, deed, blocking, down: 0, raised: 0, until: {}, pos: root.position, intent: {} }
    stance(bone, root, f as unknown as Fighter, { time: 1, phase: 'wave', on: () => false } as unknown as Battle)
    root.updateMatrixWorld(true)
    // The lower grip of the axes in blender/wardrobe_held.py.
    const lower = bone.handR.localToWorld(grip(1).addScaledVector(along, -0.285)),
      off = bone.handL.localToWorld(grip(-1)).distanceTo(lower)
    assert.ok(off < 0.035, `${what}: the left hand is ${off} from the axe`)
    for (const arm of ['armL', 'armR'])
      assert.ok(Math.abs(bone[arm].scale.y - 1) < 0.2, `${what}: ${arm} is ${bone[arm].scale.y} of its length`)
    assert.ok(grasps(bone.handL) && grasps(bone.handR), `${what}: a hand is open`)
  }
  held('ready', null)
  held('blocking', null, true)
  for (const [n, blow] of hero.blows.entries())
    for (let t = 0.02; t < blow.end; t += 0.04) held(`blow ${n} at ${t}`, { do: 'swing', n, t, blow, end: blow.end })
})
