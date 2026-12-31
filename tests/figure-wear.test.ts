import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fresh, slotOf, startLook } from '../src/core/look.ts'
import type { Assets, Piece } from '../src/render/assets.ts'
import { BODY, printed } from '../src/render/body.ts'
import { behind, COLS, CUT, ROWS, type Body } from '../src/render/cape.ts'
import { hairUnder, Prints, worn } from '../src/render/dress.ts'
import { Figure, NOZZLES } from '../src/render/figure.ts'
import { limbs } from '../src/render/figure/joints.ts'
import { shares } from '../src/render/figure/wing.ts'

// Where the code puts things on what a figure wears, on the real models: flames under the nozzles, ropes at the winches, prints under
// the raised details of shirts; and what it wears keeps clear of how it moves.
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
    (
      await Promise.all(
        ['back', 'gliders', 'hats', 'helmets', 'crests', 'masks', 'hair'].map(f => read(`wardrobe/${f}`)),
      )
    ).flat(),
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
const points = (pieces: Piece[]) =>
    pieces.flatMap(({ geometry: { attributes } }) =>
      Array.from({ length: attributes.position.count }, (_, i) =>
        new THREE.Vector3().fromBufferAttribute(attributes.position, i),
      ),
    ),
  glowing = (name: string) => points(wardrobe.get(name)!.filter(p => p.material === 'glow')),
  middle = (at: THREE.Vector3[]) => new THREE.Box3().setFromPoints(at).getCenter(new THREE.Vector3()),
  somebody = (over: object, seat?: object) => {
    const none = new THREE.Vector3(),
      f = new Figure(
        { figure, wardrobe, plastic: new THREE.Texture() } as unknown as Assets,
        new THREE.Scene(),
        new Prints(),
      ),
      person = {
        seat: null,
        perch: null,
        roost: null,
        pos: none,
        prev: none,
        vel: none,
        normal: new THREE.Vector3(0, 1, 0),
      },
      state = { yaw: 0, bank: 0, nose: 0, landed: 0, grounded: true, gliding: false, swimming: false, flying: false },
      sim = {
        alpha: 1,
        time: 0,
        emotes: { playing: new Map() },
        build: {
          parts: { get: () => seat },
          figures: new Set(),
          rapier: {
            Ray: class {
              origin = {}
            },
          },
        },
        physics: { castRay: () => null },
        bodyPose() {},
      }
    f.wear(startLook())
    return {
      f,
      frame: (dt = 1 / 60) => f.update({ ...person, ...state, ...over } as never, sim as never, dt, 0, false, 0),
    }
  }

test('flames come out of the nozzles of packs', () => {
  for (const [id, nozzles] of Object.entries(NOZZLES))
    for (const at of nozzles) {
      const all = glowing(`back/${id}@torso`),
        low = Math.min(...all.map(p => p.y)),
        end = middle(all.filter(p => p.y < low + 0.01 && (nozzles.length < 2 || p.x * at.x > 0)))
      assert.ok(at.distanceTo(end) < 0.02, `${id}: ${at.toArray().join()} and ${end.toArray().join()}`)
    }
})
test("a winch's rope leaves it at its tip", () => {
  const { f } = somebody({})
  for (const [side, hand] of [
    [-1, 'handL'],
    [1, 'handR'],
  ] as const) {
    const ring = f.bone[hand].localToWorld(middle(glowing(`gear/winch@${hand}`))),
      from = f.muzzle(side, new THREE.Vector3())
    assert.ok(from.distanceTo(ring) < 0.02, `${hand}: ${from.distanceTo(ring)} from it`)
  }
  f.dispose()
})
test('shirts are printed for the dummy that their raised details are drawn on', () => {
  const [, low, high] = /^CHEST = \((\S+), (\S+)\)/m.exec(
      readFileSync(new URL('../blender/fitting.py', import.meta.url), 'utf8'),
    )!,
    { dummy, width } = BODY
  assert.deepEqual([+low, +high], [dummy.low, dummy.high])
  for (const [end, y, [up, half]] of [
    [0, dummy.low, width[0]],
    [1, dummy.high, width.at(-1)!],
  ] as const) {
    const [x, h] = printed(dummy.wide[end], y - dummy.middle)
    assert.ok(Math.abs(x - half) < 1e-6 && Math.abs(h - up) < 1e-6, `${x}, ${h} and ${half}, ${up}`)
  }
})
const ATTITUDES = [
  [0, -7, -2],
  [1, -22, -18],
  [-1, 0, 6],
] as const
const pitch = (bone: THREE.Object3D) =>
  THREE.MathUtils.radToDeg(Math.asin(new THREE.Vector3(0, 0, -1).transformDirection(bone.matrixWorld).y))
test('both hands hold the bar of a glider from above, palms ahead, whichever way its nose points', () => {
  for (const [nose] of ATTITUDES) {
    const { f, frame } = somebody({ gliding: true, grounded: false, nose })
    for (let i = 0; i < 90; i++) frame()
    for (const [side, hand] of [
      [-1, 'handL'],
      [1, 'handR'],
    ] as const) {
      const down = BODY.reach - BODY.wrist,
        grip = new THREE.Vector3(side * Math.sin(BODY.splay) * down, -Math.cos(BODY.splay) * down, -0.01),
        // In the glider's own frame, where the bar runs through the middle.
        at = f.bone.glider.worldToLocal(f.bone[hand].localToWorld(grip)),
        off = Math.hypot(at.y, at.z)
      assert.ok(off < 0.006, `${hand} is ${off} from the bar at ${nose}`)
      const body = f.bone.armL.parent!.matrixWorld.clone().invert(),
        palm = new THREE.Vector3(0, 0, -1).transformDirection(f.bone[hand].matrixWorld).transformDirection(body),
        fingers = new THREE.Vector3(0, -1, 0).transformDirection(f.bone[hand].matrixWorld).transformDirection(body)
      assert.ok(palm.z < -0.6 && fingers.y > 0.6, `${hand}: palm ${palm.toArray().join()}`)
    }
    f.dispose()
  }
})
test('a glider sinks with its nose a little down, lowers it to dive and lifts it to slow down', () => {
  for (const [nose, low, high] of ATTITUDES) {
    const { f, frame } = somebody({ gliding: true, grounded: false, nose })
    for (let i = 0; i < 90; i++) frame()
    const at = pitch(f.bone.glider)
    assert.ok(at > low && at < high, `${at} degrees at ${nose}`)
    f.dispose()
  }
  const { f, frame } = somebody({})
  f.showing = true
  for (let i = 0; i < 90; i++) frame()
  assert.ok(Math.abs(pitch(f.bone.glider)) < 0.01, 'level to look at in the wardrobe')
  f.dispose()
})
test('the struts of a glider pass outside of whatever is on the head', () => {
  const worn = [...wardrobe].filter(([name]) => name.includes('@head')),
    line = new THREE.Line3(),
    near = new THREE.Vector3(),
    p = new THREE.Vector3(),
    into = new THREE.Matrix4()
  assert.ok(worn.length > 40)
  for (const [nose] of ATTITUDES) {
    const { f, frame } = somebody({ gliding: true, grounded: false, nose })
    for (let i = 0; i < 90; i++) frame()
    into.copy(f.bone.glider.matrixWorld).invert().multiply(f.bone.head.matrixWorld)
    const heads = worn.map(([name, pieces]) => ({
      name,
      at: points(pieces)
        .map(q => q.applyMatrix4(into))
        .filter(q => Math.abs(q.x) > 0.3),
    }))
    for (const [id, pieces] of wardrobe) {
      if (!id.endsWith('@glider')) continue
      const struts = new Map<string, [THREE.Vector3, THREE.Vector3]>()
      for (const { geometry } of pieces)
        for (const [share, g] of shares(geometry)) {
          if (share !== 'frame') continue
          const at = g.attributes.position,
            corner = (i: number) => new THREE.Vector3().fromBufferAttribute(at, g.index!.getX(i))
          for (let i = 0; i < g.index!.count; i++) {
            const a = corner(i),
              b = corner(i - (i % 3) + ((i + 1) % 3))
            if (Math.abs(a.y - b.y) > 0.5) struts.set([...a.toArray(), ...b.toArray()].join(), [a, b])
          }
        }
      assert.ok(struts.size, `${id} hangs from something`)
      for (const [a, b] of struts.values()) {
        line.set(a, b)
        for (const { name, at } of heads)
          for (const q of at) {
            const off = line.closestPointToPoint(p.copy(q), true, near).distanceTo(q)
            assert.ok(off > 0.008, `${id} runs into ${name} at ${nose}: ${off}`)
          }
      }
    }
    f.dispose()
  }
})
test('somebody in a seat is as tall as machines are built for, and rests on it', () => {
  // The figure's first body, by which all machines were built: its crown over the seat, and how far its boots reached.
  const CROWN = 1.235,
    AHEAD = 0.572,
    FLOOR = 0.039,
    CUSHION = 0.124
  assert.equal(BODY.sat.crown, CROWN)
  const seat = { links: [{ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), group: null }] },
    { f, frame } = somebody({ seat: { id: 1 } }, seat)
  // It rocks a little as it breathes.
  for (let i = 0; i < 120; i++) frame()
  f.root.updateMatrixWorld(true)
  const at = (bone: string, name = bone) =>
      points(figure.get(name)!).map(p => p.applyMatrix4(f.bone[bone].matrixWorld)),
    top = Math.max(...at('head').map(p => p.y))
  assert.ok(Math.abs(top - CROWN) < 0.012, `the crown is ${top} over the seat`)
  const hem = Math.min(...at('hips').map(p => p.y))
  for (const leg of ['legL', 'legR']) {
    const all = at(leg),
      low = Math.min(...all.map(p => p.y)),
      far = -Math.min(...all.map(p => p.z)),
      thigh = all.filter(p => p.z > -0.12)
    assert.ok(far <= AHEAD, `${leg} reaches ${far} ahead`)
    assert.ok(low >= FLOOR, `${leg} hangs down to ${low}`)
    assert.ok(Math.abs(Math.min(...thigh.map(p => p.y)) - CUSHION) < 0.015, `${leg} rests on the seat`)
    assert.ok(Math.max(...thigh.map(p => p.y)) > hem + 0.02, `no daylight between ${leg} and the body`)
  }
  for (const arm of ['armL', 'armR']) assert.ok(Math.abs(f.bone[arm].scale.y - 1) < 0.03, `${arm} stretches`)
  f.dispose()
})
test('arms that swing at a run keep clear of wings', () => {
  const { f, frame } = somebody({ vel: new THREE.Vector3(0, 0, -7) }),
    down = new THREE.Vector3(Math.sin(BODY.splay), -Math.cos(BODY.splay), 0),
    into = new THREE.Matrix4(),
    q = new THREE.Vector3()
  for (const id of ['angel', 'dragon', 'fairy']) {
    f.wear({ ...startLook(), back: fresh('back', id) })
    const wing = points(wardrobe.get(`back/${id}@wingR`)!)
    let near = 9
    for (let i = 0; i < 150; i++) {
      frame()
      if (i < 60) continue
      into.copy(f.bone.armR.matrixWorld).invert().multiply(f.bone.wingR.matrixWorld)
      for (const p of wing) {
        q.copy(p).applyMatrix4(into)
        const along = Math.max(0, Math.min(0.55, q.dot(down)))
        near = Math.min(near, q.addScaledVector(down, -along).length())
      }
    }
    assert.ok(near > 0.1, `${id} comes within ${near} of the middle of the arm`)
  }
  f.dispose()
})
test('hair that does not fit in a closed helmet is short under it, and as it was everywhere else', () => {
  const closed = ['viking', 'spartan', 'samurai', 'dragon', 'space', 'hood', 'wrap', 'sunhelm', 'ramhelm'],
    under = (head: string, hair: string) =>
      hairUnder({ ...startLook(), head: fresh('head', head), hair: fresh('hair', hair) })
  assert.deepEqual(
    slotOf
      .get('head')!
      .items.filter(i => i.cover === 2)
      .map(i => i.id)
      .filter(id => !closed.includes(id)),
    [],
    'a new closed helmet: look at each kind of hair under it, from behind too',
  )
  for (const head of closed) {
    for (const hair of ['curls', 'afro', 'ponytail', 'braids'])
      assert.equal(under(head, hair), 'short', `${hair} under ${head}`)
    for (const hair of ['none', 'short', 'long', 'bob']) assert.equal(under(head, hair), hair, `${hair} under ${head}`)
  }
  assert.equal(under('space', 'mohawk'), 'short')
  for (const head of ['none', 'cowboy', 'crown', 'phones'])
    for (const hair of ['curls', 'afro', 'ponytail', 'braids'])
      assert.equal(under(head, hair), hair, `${hair} under ${head}`)
})
test('nothing on the back of armor or shirts comes through a cape', async () => {
  const files = readdirSync(new URL('../public/assets/wardrobe/', import.meta.url)).filter(f => f.endsWith('.glb'))
  const worn = (await Promise.all(files.map(f => read(`wardrobe/${f.slice(0, -4)}`)))).flat(),
    backs = worn.filter(([name]) => /^(chest|shoulders|shirt)\/.*@torso$/.test(name))
  for (const id of ['chest/lifejacket', 'chest/furnace', 'chest/plate', 'shoulders/mantle', 'shirt/robe'])
    assert.ok(
      backs.some(([name]) => name === `${id}@torso`),
      `${id} was not looked at`,
    )
  // The funnels stand clear of a cape, behind it.
  for (const [name, pieces] of backs)
    if (name !== 'shoulders/funnels@torso')
      assert.ok(Math.max(...points(pieces).map(p => p.z)) < BODY.back, `${name} reaches behind ${BODY.back}`)
})
/** How sharply the middle of a cape bends at most from one row to the next, in radians, which way it leaves the shoulders, and how
 * far any of it is inside the body. */
const hangs = (f: Figure, body: Body) => {
  const cloth = f.cape as unknown as { now: Float32Array },
    lean = f.bone.torso.parent!.matrixWorld.clone().invert(),
    at = (row: number, column: number) => new THREE.Vector3().fromArray(cloth.now, (row * COLS + column) * 3),
    rows = Array.from({ length: ROWS }, (_, row) => at(row, (COLS - 1) / 2)),
    lines = rows.slice(1).map((p, i) => p.clone().sub(rows[i])),
    bend = Math.max(...lines.slice(1).map((l, i) => l.angleTo(lines[i])))
  let inside = 0
  for (let row = 1; row < ROWS; row++)
    for (let column = 0; column < COLS; column++) {
      const p = at(row, column).applyMatrix4(lean)
      inside = Math.max(inside, behind(p.y, body) - p.z)
    }
  const across = (row: number) => at(row, COLS - 1).sub(at(row, 0))
  return { bend, inside, first: lines[0], roll: across(ROWS - 1).angleTo(across(0)) }
}
test('on a glider and at a run every cape streams back from the shoulders without a fold, still at the collar and clear of the legs', () => {
  const gliding = { gliding: true, grounded: false }
  // A flap at the hem bends it by about 0.5. A fold over an edge is a right angle.
  for (const [how, speed, rate, over] of [
    ['gliding', 8.5, 60, gliding],
    ['gliding at 30 frames a second', 8.5, 30, gliding],
    ['gliding at 144 frames a second', 8.5, 144, gliding],
    ['gliding slowly', 5, 60, gliding],
    ['diving', 13, 60, { ...gliding, nose: 1 }],
    ['running', 7, 60, {}],
  ] as const)
    for (const id of Object.keys(CUT)) {
      const pos = new THREE.Vector3(),
        { f, frame } = somebody({ pos, prev: pos, vel: new THREE.Vector3(0, 0, -speed), ...over }),
        told = `${id}, ${how}`
      f.wear({ ...startLook(), back: fresh('back', id) })
      let last: THREE.Vector3 | undefined
      for (let i = 0; i < rate * 3.3; i++) {
        pos.z -= speed / rate
        frame(1 / rate)
        if (i < rate * 2) continue
        // On foot it goes by the boots: tests/figure-cape.test.ts has them.
        const leg = how === 'running' ? 0 : Math.max(0, -f.bone.legL.rotation.x, -f.bone.legR.rotation.x),
          { bend, inside, first, roll } = hangs(f, { leg, boots: [], sit: 0, ground: false, tall: false, foot: 0 })
        assert.ok(bend < 0.9, `${told}: bends by ${bend}`)
        assert.ok(inside < 0.08, `${told}: ${inside} inside the body`)
        assert.ok(roll < 0.4, `${told}: rolls by ${roll}`)
        if (last) assert.ok(first.angleTo(last) < 0.45, `${told}: shakes at the collar by ${first.angleTo(last)}`)
        last = first
      }
      f.dispose()
    }
})
test('the cape goes around the legs as they are modeled, however far back they reach', () => {
  const hip = BODY.hip[1]
  for (const leg of [0, 0.2, 0.4, 0.7, 1])
    for (const bone of ['legL', 'legR'])
      for (const p of points(figure.get(bone)!)) {
        const at = p.applyMatrix4(new THREE.Matrix4().makeRotationX(-leg))
        at.y += hip
        assert.ok(
          at.z < behind(at.y, { leg, boots: [], sit: 0, ground: false, tall: false, foot: 0 }),
          `${bone} at ${leg}: ${at.toArray().join()}`,
        )
      }
})

test('Sand Runner keeps cloth over each knee as the bands above and below swing apart', async () => {
  const outfits = new Map(await read('wardrobe/outfits')),
    look = { ...startLook(), legs: fresh('legs', 'wraps') },
    parts = worn({ figure, wardrobe: outfits } as unknown as Assets, look)
  for (const side of ['L', 'R']) {
    // The knee joint turns halfway between the thigh and shin. Probe across its
    // exposed arc, including above and below the narrow band over its middle.
    const cloth = parts
      .filter(w => w.slot === 'legs')
      .flatMap(w => limbs(w))
      .filter(([joint]) => joint === 'knee' + side)
      .map(([, g]) => new THREE.Mesh(g))
    for (const x of [-0.05, 0, 0.05])
      for (const a of [-1.25, -0.85, -0.45, 0, 0.45, 0.85, 1.25]) {
        const out = new THREE.Vector3(0, Math.sin(a), -Math.cos(a)),
          from = out.clone().multiplyScalar(0.25)
        from.x = x + (side === 'L' ? -0.01 : 0.01)
        const hit = new THREE.Raycaster(from, out.negate()).intersectObjects(cloth)[0]
        assert.ok(hit && hit.distance < 0.15, `gap in ${side} knee wrap at ${x}, ${a}`)
      }
  }
})

test('no cloth that a bent knee brings into sight is as dark as it was under the bands', async () => {
  const outfits = new Map(await read('wardrobe/outfits')),
    parts = worn({ figure, wardrobe: outfits } as unknown as Assets, { ...startLook(), legs: fresh('legs', 'wraps') }),
    p = new THREE.Vector3()
  for (const side of ['L', 'R']) {
    const cloth = parts
      .filter(w => w.slot === 'legs')
      .flatMap(w => limbs(w))
      .filter(([joint]) => joint === 'knee' + side)
      .map(([, g]) => new THREE.Mesh(g))
    let least = 1
    // Over all of the front that shows from a straight leg to a deep bend.
    for (const x of [-0.05, 0, 0.05])
      for (let a = -1.2; a <= 1.2; a += 0.1) {
        const out = new THREE.Vector3(0, Math.sin(a), -Math.cos(a)),
          from = out.clone().multiplyScalar(0.25)
        from.x = x + (side === 'L' ? -0.01 : 0.01)
        const hit = new THREE.Raycaster(from, out.negate()).intersectObjects<THREE.Mesh>(cloth)[0],
          { color, position } = hit.object.geometry.attributes,
          { a: i, b: j, c: k } = hit.face!,
          at = (n: number) => new THREE.Vector3().fromBufferAttribute(position, n)
        THREE.Triangle.getBarycoord(hit.point, at(i), at(j), at(k), p)
        least = Math.min(least, color.getX(i) * p.x + color.getX(j) * p.y + color.getX(k) * p.z)
      }
    assert.ok(least > 0.4, `the shade on the ${side} knee is ${least}`)
  }
})
