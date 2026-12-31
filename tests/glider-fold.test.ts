import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fresh, itemOf, slotOf, startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { BODY, BONES } from '../src/render/body.ts'
import { Prints, skeleton } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'
import { FOLDING, shares, Wing } from '../src/render/figure/wing.ts'

// The glider going away behind the back when a glide ends, and coming out again when one starts.
const read = async (file: string) => {
  const bytes = readFileSync(new URL(`../public/assets/${file}.glb`, import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
  return new Map(
    scene.children.map(o => {
      const pieces: Piece[] = []
      o.traverse(m => {
        if (m instanceof THREE.Mesh) pieces.push({ geometry: m.geometry, material: m.material.name })
      })
      return [(o.userData.name as string | undefined) ?? o.name, pieces]
    }),
  )
}
const figure = await read('figure'),
  wardrobe = await read('wardrobe/gliders'),
  IDS = slotOf.get('glider')!.items.map(i => i.id)

/** A glider on a figure that stands still, and where all of it is. */
function worn(id: string) {
  const { root, bone } = skeleton(),
    wing = new Wing(bone.glider),
    pieces = wardrobe.get(`glider/${id}@glider`)!.flatMap(p => shares(p.geometry))
  wing.wear(id)
  const at = () => {
    wing.pose()
    root.updateMatrixWorld(true)
    return pieces.flatMap(([share, g]) => {
      const p = g.attributes.position
      return Array.from({ length: Math.ceil(p.count / 5) }, (_, i) =>
        new THREE.Vector3().fromBufferAttribute(p, i * 5).applyMatrix4(wing.share[share].matrixWorld),
      )
    })
  }
  return { wing, at }
}
const [HALF, DEEP] = BODY.head
const furthest = (a: THREE.Vector3[], b: THREE.Vector3[]) => Math.max(...a.map((p, i) => p.distanceTo(b[i])))

test('every glider comes apart along its keel and loses nothing', () => {
  for (const id of IDS) {
    const all = { frame: 0, spine: 0, left: 0, right: 0 }
    let whole = 0
    for (const { geometry: g } of wardrobe.get(`glider/${id}@glider`)!) {
      whole += g.index!.count
      for (const [share, part] of shares(g)) all[share] += part.index!.count
    }
    assert.equal(all.frame + all.spine + all.left + all.right, whole, id)
    assert.ok(all.frame > 0, `${id} has a bar`)
    const { pleated, furled } = itemOf('glider', id)!
    if (!pleated && !furled) {
      for (const n of [all.left, all.right])
        assert.ok(
          n > whole * 0.15,
          `${id} has no two halves to fold: model them apart, or add pleated: true, or furled: true for a dome, on its line in src/core/look/carried.ts: ${JSON.stringify(all)}`,
        )
    }
  }
})
test('wide open, a glider is just as it was modeled', () => {
  for (const id of IDS) {
    const { wing, at } = worn(id)
    wing.out = 1
    const now = at(),
      rest = new THREE.Vector3().fromArray(BONES.glider.at),
      was = wardrobe.get(`glider/${id}@glider`)!.flatMap(p =>
        shares(p.geometry).flatMap(([, g]) => {
          const a = g.attributes.position
          return Array.from({ length: Math.ceil(a.count / 5) }, (_, i) =>
            new THREE.Vector3().fromBufferAttribute(a, i * 5).add(rest),
          )
        }),
      )
    assert.ok(furthest(now, was) < 1e-6, id)
  }
})
test('it folds without a jump, clear of the head, and is small behind the back at the end', () => {
  for (const id of IDS) {
    const { wing, at } = worn(id)
    wing.out = 1
    let was = at(),
      step = 0,
      frames = 0,
      last = was
    while (wing.out > 0) {
      wing.move(false, 1 / 60)
      const now = at()
      step = Math.max(step, furthest(now, was))
      const inside = now.filter(
        p => Math.abs(p.x) < HALF && p.y > BODY.neck && p.y < 1.5 && Math.abs(p.z) < DEEP - 0.02,
      )
      assert.equal(inside.length, 0, `${id} goes through the head after ${frames} frames`)
      if (wing.out > 0) last = now
      was = now
      frames++
    }
    const size = new THREE.Box3().setFromPoints(last).getSize(new THREE.Vector3()).length(),
      behind = Math.min(...last.map(p => p.z))
    console.log(
      `  ${id}: ${frames} frames, at most ${(step * 100).toFixed(0)} cm in one, ${(size * 100).toFixed(0)} cm across at the end`,
    )
    assert.ok(frames >= 15 && frames <= 20, `${id} takes ${frames} frames`)
    assert.ok(step < 0.6, `${id} moves ${step} m in one frame`)
    assert.ok(size < 0.6, `${id} is still ${size} m across`)
    assert.ok(behind > 0.05, `${id} is not behind the back`)
  }
})
test('a dome draws its ribs in evenly around its middle, and its lines stay on its rim', () => {
  const KEEL = 2.3 - BODY.bar[1],
    BACK = -BODY.bar[2]
  const domes = IDS.filter(id => itemOf('glider', id)!.furled)
  assert.ok(domes.length)
  for (const id of domes) {
    const { wing } = worn(id),
      { frame, spine, left, right } = wing.share,
      rim = (g: THREE.Group, x: number, z: number) => g.localToWorld(new THREE.Vector3(x, KEEL, z))
    let was = Infinity
    for (wing.out = 1; wing.out > 0; wing.move(false, 1 / 60)) {
      wing.pose()
      wing.share.frame.parent!.updateMatrixWorld(true)
      const across = rim(spine, 1.8, BACK).distanceTo(rim(spine, -1.8, BACK)),
        along = rim(spine, 0, 2).distanceTo(rim(spine, 0, -1.6))
      assert.ok(across <= was + 1e-9, 'it only ever gets narrower')
      assert.ok(Math.abs(across - along) < 1e-6, 'and stays round')
      for (const g of [frame, left, right]) assert.ok(rim(g, 1.8, BACK).distanceTo(rim(spine, 1.8, BACK)) < 1e-6)
      was = across
    }
    assert.ok(was < 0.2, `${id} is still ${was} m across`)
  }
})
test('it looks the same at any frame rate, and comes out the way it went', () => {
  const after = (rate: number, open: boolean, seconds: number) => {
    const { wing, at } = worn('delta')
    wing.out = open ? 0 : 1
    for (let i = 0; i < Math.round(seconds * rate); i++) wing.move(open, 1 / rate)
    return at()
  }
  for (const t of [0.1, 0.2, 0.3]) {
    const slow = after(30, false, t)
    for (const rate of [60, 120]) assert.ok(furthest(slow, after(rate, false, t)) < 1e-6, `${rate} a second at ${t}`)
    assert.ok(furthest(after(240, false, t), after(240, true, FOLDING - t)) < 0.03, `opening mirrors it at ${t}`)
  }
})
test('a figure that lands puts its glider away, and one that starts to glide takes it out', () => {
  const pen: unknown = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }),
    element = () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} })
  Object.assign(globalThis, {
    document: { createElement: element, createElementNS: element },
    Path2D: class {},
    Image: class {
      addEventListener() {}
    },
  })
  const f = new Figure(
      { figure, wardrobe, plastic: new THREE.Texture() } as unknown as Assets,
      new THREE.Scene(),
      new Prints(),
    ),
    none = new THREE.Vector3(),
    person = {
      seat: null,
      perch: null,
      roost: null,
      pos: none,
      prev: none,
      vel: none,
      normal: new THREE.Vector3(0, 1, 0),
      yaw: 0,
      bank: 0,
      nose: 0,
      landed: 0,
      grounded: false,
      gliding: true,
      swimming: false,
      flying: false,
    },
    sim = {
      alpha: 1,
      time: 0,
      emotes: { playing: new Map() },
      build: {
        figures: new Set(),
        rapier: {
          Ray: class {
            origin = {}
          },
        },
      },
      physics: { castRay: () => null },
    },
    frame = () => f.update(person as never, sim as never, 1 / 60, 0, false, 0),
    shown = () => {
      let n = 0
      for (const { mesh, pieces } of f.batches)
        for (const p of pieces) if (p.slot === 'glider' && mesh.getVisibleAt(p.id)) n++
      return n
    }
  for (const id of IDS) {
    f.wear({ ...startLook(), glider: fresh('glider', id) })
    person.gliding = false
    for (let i = 0; i < 30; i++) frame()
    assert.equal(shown(), 0, 'put away')
    person.gliding = true
    frame()
    const all = shown()
    assert.ok(all > 0, 'on its way out in the first picture')
    for (let i = 0; i < 40; i++) frame()
    person.gliding = false
    person.grounded = true
    let frames = 0
    const turned = () => f.bone.glider.rotation.x + f.bone.glider.parent!.rotation.x
    let was = turned()
    while (shown() && frames < 99) {
      assert.equal(shown(), all, 'all of it or none')
      const now = turned()
      assert.ok(now > was - 0.01 && now < was + 0.4, `${id} turns from ${was} to ${now} in one frame`)
      was = now
      frame()
      frames++
    }
    assert.ok(frames >= 15 && frames <= 20, `${id} is gone after ${frames} frames`)
    person.grounded = false
  }
  f.dispose()
})
