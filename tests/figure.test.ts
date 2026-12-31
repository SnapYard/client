import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { act } from '../src/core/act.ts'
import { PARTS, def } from '../src/core/catalog.ts'
import { startLook } from '../src/core/look.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Assets } from '../src/render/assets.ts'
import { BattleRenderer } from '../src/render/battle.ts'
import { EagleRenderer } from '../src/render/eagle.ts'
import { Prints } from '../src/render/dress.ts'
import { Figure } from '../src/render/figure.ts'
import type { Harpoons } from '../src/render/harpoons.ts'
import { partMaterials, PartsRenderer } from '../src/render/parts.ts'
import { Thumbnails } from '../src/render/parts/thumbnails.ts'
import { People } from '../src/render/people.ts'
import { Stage } from '../src/render/stage.ts'
import { steady } from '../src/render/surface.ts'
import { canvas } from './graphics-card.ts'
import { seatOf, start, world } from './worlds.ts'

// The figures, the pieces and the stage they are drawn on, with a page and a graphics card that only pretend.
await RAPIER.init()

const box = () => {
  const g = new THREE.BoxGeometry()
  return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 3).fill(1), 3))
}
/** Every piece is a box, and the first of them wears each finish there is. */
function props() {
  const sky = new THREE.DataTexture(
    new Uint16Array(64 * 32 * 4).fill(0x3800),
    64,
    32,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  )
  sky.mapping = THREE.EquirectangularReflectionMapping
  const assets = {
    parts: new Map(),
    scenery: new Map(),
    figure: new Map(),
    wardrobe: new Map([['gear/harpoon@gear', [{ geometry: box(), material: 'steel' }]]]),
    sky,
    sun: new THREE.Vector3(0.4, 0.7, 0.3).normalize(),
    horizon: new THREE.Color(1, 1, 1),
    light: 0xffffff,
    haze: 0.001,
    plastic: new THREE.Texture(),
    water: new THREE.Texture(),
    clothes: { ready: async () => {}, fit: async () => {} },
  } as unknown as Assets
  const set = partMaterials(assets),
    made = Object.keys(set).filter(k => !['clear', 'field', 'lamp'].includes(k))
  for (const [i, p] of PARTS.entries())
    assets.parts.set(
      `${p.id}#0@0`,
      (i ? ['plastic'] : made).map(material => ({ geometry: box(), material })),
    )
  return { assets, set }
}
function stage(assets: Assets, light = false) {
  const c = canvas()
  return { ...c, stage: new Stage({ renderer: steady(c.element, c.gl, {}), light }, assets) }
}
const gone = (list: THREE.EventDispatcher<{ dispose: object }>[]) => {
  const left = new Set(list)
  for (const o of list) o.addEventListener('dispose', () => left.delete(o))
  return left
}

test('somebody who leaves takes all of their own with them', async () => {
  const { assets } = props(),
    { stage: s } = stage(assets),
    sim = new Sim(RAPIER, new Terrain('desert')),
    people = new People(sim, assets, s),
    held = s.csm.shaders.size
  people.add(1, startLook())
  await new Promise(setImmediate)
  const { figure, harpoons } = [
    ...(people as unknown as { all: Map<number, { figure: Figure; harpoons: Harpoons }> }).all.values(),
  ][0]
  const f = figure as unknown as Record<'face' | 'shirt', THREE.Mesh> & {
      cape: { map: THREE.Texture; geometry: THREE.BufferGeometry }
    },
    h = harpoons as unknown as { rope: THREE.InstancedMesh; spears: { mesh: THREE.InstancedMesh }[] }
  const left = gone([
      ...figure.materials,
      ...harpoons.materials,
      f.face.geometry,
      f.shirt.geometry,
      f.cape.map,
      f.cape.geometry,
      h.rope.geometry,
    ]),
    shared = gone([h.spears[0].mesh.geometry])
  assert.ok(s.csm.shaders.size > held)
  people.remove(1)
  assert.equal(s.csm.shaders.size, held, 'the shadows still hold their materials')
  assert.equal(left.size, 0, 'something of theirs is still on the graphics card')
  assert.equal(shared.size, 1, 'the spears belong to everybody')
})

test('a figure says which way it faces all the way round', () => {
  const f = new Figure(props().assets, new THREE.Scene())
  for (let yaw = -3; yaw <= 3; yaw += 0.5) {
    f.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    assert.ok(Math.abs(f.root.rotation.y - yaw) < 1e-6, `${f.root.rotation.y} for ${yaw}`)
  }
})

test('a car undone from under a guest leaves them standing, and the world goes on, in a frame too short for a step', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    { sim } = w.h,
    kit = sim.build.pack(seatOf(sim).links[0])!
  assert.equal(await w.ask(bo, { do: 'stamp', kit, turns: 0, at: [-12, sim.terrain.heightAt(-12, 0) + 0.6, 0] }), '')
  const seat = [...bo.sim.build.parts.values()].findLast(p => p.def.seat)!
  assert.notEqual(seat.id, seatOf(sim).id)
  bo.sim.character.sit(seat)
  bo.seat = seat
  w.run(0.4)
  const o = sim.others.get(1)!,
    f = new Figure(props().assets, new THREE.Scene())
  assert.equal(o.seat?.id, seat.id)
  f.stand(o, sim)
  assert.ok(f.root.position.distanceTo(o.pos) < 1)
  assert.equal(act(sim, { id: 1, pos: o.pos, seat: null }, { do: 'undo' }).why, '')
  assert.ok(!sim.build.parts.has(seat.id))
  sim.advance(1e-6)
  f.stand(o, sim)
  assert.ok(f.root.position.distanceTo(o.pos) < 1)
  for (let i = 0; i < 5; i++) sim.advance(1 / 60)
  assert.equal(o.seat, null)
})

test('the same jersey and face need only one set of drawings until the last player changes', () => {
  const pool = new Prints(),
    l = startLook()
  const a = pool.wear(l),
    b = pool.wear(structuredClone(l))
  assert.equal(a.shirt, b.shirt)
  for (const [i, face] of b.faces.entries()) assert.equal(a.faces[i], face)
  l.mouth[0] = l.mouth[0] === 'smile' ? 'grin' : 'smile'
  const c = pool.wear(l)
  assert.notEqual(a.faces[0], c.faces[0])
  assert.equal(a.shirt, c.shirt)
  const left = gone([a.shirt, ...a.faces, ...c.faces])
  a.release()
  assert.equal(left.size, 5)
  b.release()
  assert.equal(left.size, 3)
  c.release()
  assert.equal(left.size, 0)
})

test('an empty window keeps the last projection and large windows respect the pixel budget', () => {
  const { stage: s } = stage(props().assets)
  const size = () => s.renderer.getDrawingBufferSize(new THREE.Vector2())
  const previous = size()
  try {
    for (const [innerWidth, innerHeight] of [
      [0, 600],
      [800, 0],
      [0, 0],
    ]) {
      Object.assign(globalThis, { innerWidth, innerHeight })
      s.resize()
      assert.equal(s.camera.aspect, 4 / 3)
      assert.deepEqual(size(), previous)
    }
    Object.assign(globalThis, { innerWidth: 2560, innerHeight: 1440, devicePixelRatio: 1.5 })
    s.pixelLimit = 2560 * 1440
    s.resize()
    assert.equal(s.camera.aspect, 16 / 9)
    assert.ok(size().x * size().y <= s.pixelLimit)
    assert.ok(size().x > 2500)
  } finally {
    Object.assign(globalThis, { innerWidth: 800, innerHeight: 600, devicePixelRatio: 1 })
  }
})

test('the light of the sky comes back when the graphics card does', () => {
  const { assets } = props(),
    { stage: s, fire } = stage(assets),
    textures = [s.environment, s.scene.environment!],
    onCard = () =>
      textures.map(t => !!(s.renderer.properties.get(t) as { __webglTexture?: unknown } | undefined)?.__webglTexture)
  assert.deepEqual(onCard(), [true, true])
  fire('webglcontextlost')
  assert.ok(s.interrupted)
  fire('webglcontextrestored')
  assert.ok(!s.interrupted)
  assert.match(s.detail, /graphics resets: 1/)
  assert.deepEqual(onCard(), [true, true])
  assert.deepEqual([s.environment, s.scene.environment], textures)
})

test('a graphics card that goes again while it comes back leaves the picture interrupted until it stays', () => {
  const { stage: s, fire, state } = stage(props().assets)
  s.setQuality('high')
  const card = s.renderer.capabilities
  state.lost = true
  fire('webglcontextlost')
  // What is chosen while the card answers nothing still holds afterwards.
  s.setQuality('medium')
  state.lost = false
  let asked = 0
  state.asked = what => {
    asked++
    if (what === 'getShaderPrecisionFormat') state.lost = true
  }
  assert.doesNotThrow(() => fire('webglcontextrestored'))
  assert.ok(s.interrupted)
  // Then at one moment after another, until three.js and the light of the sky are both done with it.
  for (let last = 1; last < 4000; last += 7) {
    asked = 0
    state.lost = false
    state.asked = () => {
      if (++asked === last) state.lost = true
    }
    assert.doesNotThrow(() => fire('webglcontextrestored'), `at question ${last}`)
    if (!state.lost) break
    fire('webglcontextlost')
    assert.ok(s.interrupted)
  }
  assert.ok(!state.lost && asked > 100, `it asked ${asked} questions`)
  state.asked = () => {}
  state.lost = true
  fire('webglcontextlost')
  state.lost = false
  fire('webglcontextrestored')
  assert.ok(!s.interrupted)
  assert.notEqual(s.renderer.capabilities, card)
  assert.ok((s as unknown as { ao: { enabled: boolean } }).ao.enabled, 'the shade in creases is gone for good')
})

test('a lighter picture is drawn straight on the canvas at low quality, whatever was chosen', t => {
  const { stage: s } = stage(props().assets, true),
    into: unknown[] = []
  s.setQuality('high')
  assert.deepEqual(
    s.csm.lights.map(l => l.shadow.mapSize.x),
    [1024, 1024, 512],
  )
  assert.ok(s.renderer.getPixelRatio() <= 1)
  t.mock.method(s.renderer, 'render', () => into.push(s.renderer.getRenderTarget()))
  s.render(1 / 60)
  assert.deepEqual(into, [null])
  assert.ok(s.renderer.autoClear)
  assert.equal(s.detail, 'lighter graphics')
})

test('a backup picture that is taken away while it is made is tried again later', t => {
  const { stage: s, fire, state } = stage(props().assets),
    spares: ReturnType<typeof canvas>[] = []
  let now = performance.now(),
    kind = 'getContextAttributes'
  t.mock.method(performance, 'now', () => now)
  t.mock.method(console, 'error', () => {})
  t.mock.method(document, 'createElement', () => {
    const c = canvas()
    if (kind)
      c.state.asked = what => {
        if (what === kind) c.state.lost = true
      }
    spares.push(c)
    return c.element
  })
  const after: unknown[] = []
  Object.assign(s.renderer.domElement, { after: (c: unknown) => after.push(c) })
  state.lost = true
  fire('webglcontextlost')
  for (kind of ['getContextAttributes', 'getShaderPrecisionFormat', 'getParameter', '']) {
    now += 6000
    const before = spares.length
    assert.doesNotThrow(() => s.recover(), kind)
    assert.ok(spares.length > before)
    assert.equal(s.interrupted, !!kind)
    assert.equal(after.length, kind ? 0 : 1)
  }
})

test('the shadows move by whole dots of the coarsest map at every quality', () => {
  const { stage: s } = stage(props().assets)
  for (const q of ['high', 'medium', 'low'] as const) {
    s.setQuality(q)
    assert.equal(s.csm.shadowMapSize, Math.min(...s.csm.lights.map(l => l.shadow.mapSize.x)), q)
  }
})

function pieces(kit = props()) {
  const sim = new Sim(RAPIER, new Terrain('island')),
    scene = new THREE.Scene(),
    parts = new PartsRenderer(sim, kit.assets, scene, kit.set)
  return { ...kit, sim, scene, parts, eye: new THREE.Vector3(0, 5, 0) }
}
const place = (sim: Sim) =>
  sim.build.place('brick-2x4', 0, { pos: new THREE.Vector3(0, 30, 0), quat: new THREE.Quaternion() }, null, 'ground')!

test('every finish is ready before a piece wears it, and nothing is seen of it', () => {
  const { stage: s } = stage(props().assets),
    kit = props(),
    parts = new PartsRenderer(new Sim(RAPIER, new Terrain('island')), kit.assets, s.scene, kit.set)
  s.adopt(Object.values(kit.set))
  const batches = () =>
    s.scene.children.filter((o): o is THREE.BatchedMesh => o instanceof THREE.BatchedMesh && o.material !== null)
  parts.warm()
  s.compile()
  for (const [name, m] of Object.entries(kit.set)) {
    const b = batches().find(o => o.material === m)
    assert.ok(b, `${name} has no batch`)
    assert.equal(b.visible, false, `${name} is seen`)
    assert.ok((s.renderer.properties.get(m) as { currentProgram?: unknown }).currentProgram, `${name} is not compiled`)
  }
})

test('a piece turns smoothly to its new place', () => {
  const { sim, parts, eye } = pieces(),
    part = place(sim),
    link = part.links[0],
    turned = new THREE.Quaternion(),
    from = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 1)
  parts.update(0, eye)
  const goal = new THREE.Quaternion().setFromRotationMatrix(parts.matrixOf(link)!)
  parts.glide(new Map([[part.id, { pos: new THREE.Vector3(0, 30, 0), quat: from.multiply(goal) }]]), 0, 1)
  const away = [0.001, 0.5, 0.999].map(t => {
    parts.update(t, eye)
    return turned.setFromRotationMatrix(parts.matrixOf(link)!).angleTo(goal)
  })
  assert.ok(Math.abs(away[0] - 1) < 0.01, `starts ${away[0]} away`)
  assert.ok(Math.abs(away[1] - 0.5) < 0.01, `is ${away[1]} away halfway`)
  assert.ok(away[2] < 0.01, `ends ${away[2]} away`)
})

test('a piece taken away while it moves leaves nothing behind', () => {
  const { sim, parts, eye } = pieces(),
    part = place(sim),
    { tweens } = parts as unknown as { tweens: Map<number, unknown> }
  parts.update(0, eye)
  parts.pop(part, 0)
  sim.build.remove(part)
  parts.update(0.1, eye)
  assert.equal(tweens.size, 1)
  parts.update(1, eye)
  assert.equal(tweens.size, 0)
})

test('only so many pictures of pieces are kept, and the oldest goes first', () => {
  const { assets } = props(),
    { stage: s } = stage(assets),
    t = new Thumbnails(s.renderer, assets, s.environment),
    { cache } = t as unknown as { cache: Map<string, unknown> },
    brick = def('brick-2x4')
  // The drawing itself is not what is tried here.
  Object.assign(t, { draw() {}, copy() {}, buildMeshes: () => ({ meshes: [], r: 1 }) })
  for (let i = 0; i < 750; i++) t.get(brick, i)
  assert.equal(cache.size, 700)
  assert.ok(!cache.has('brick-2x4|49') && cache.has('brick-2x4|50') && cache.has('brick-2x4|749'))
})

test('an eagle turns its head as fast at any frame rate', () => {
  const heads = [30, 120].map(rate => {
    const { assets } = props(),
      sim = new Sim(RAPIER, new Terrain('island')),
      eagle = { ...sim.eagles.list[0], bank: 1 }
    for (const k of ['body', 'head', 'arm', 'hand', 'tail'])
      assets.scenery.set(`eagle-${k}@0`, [{ geometry: box(), material: 'nature' }])
    sim.eagles.list.splice(0, Infinity, Object.assign(Object.create(Object.getPrototypeOf(sim.eagles.list[0])), eagle))
    const drawn = new EagleRenderer(sim, assets, new THREE.Scene())
    for (let i = 0; i < rate / 4; i++) {
      sim.time += 1 / rate
      drawn.update()
    }
    return (drawn as unknown as { head: number[] }).head[0]
  })
  assert.ok(heads[0] > 0.7 && heads[0] < 0.95, `${heads[0]}`)
  assert.ok(Math.abs(heads[0] - heads[1]) < 0.05, `${heads}`)
})

test('smoke and fire are as thick at any frame rate', () => {
  const { cloud } = BattleRenderer.prototype as unknown as {
    cloud(this: unknown, z: object, a: number, left: number, dt: number, effects: object): void
  }
  for (const kind of ['smoke', 'fire']) {
    const thrown = [30, 60, 144].map(rate => {
      let n = 0
      const count = () => n++
      for (let i = 0; i < rate * 10; i++)
        cloud.call({ ring() {} }, { kind, r: 3, at: new THREE.Vector3() }, 1, 5, 1 / rate, { puff: count, mote: count })
      return n / 10
    })
    for (const n of thrown) assert.ok(Math.abs(n - 120) < 12, `${kind}: ${thrown} a second`)
  }
})
