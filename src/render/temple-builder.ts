// The temple drives its own stride, steps and saddles in the moving deck's
// frame. Use those joint poses with the very same wardrobe as the pier.
import * as T from 'three'
import { type Look, itemOf } from '../core/look.ts'
import { BODY } from './body.ts'
import { Cape } from './cape.ts'
import { CARRY } from './carry.ts'
import {
  Prints,
  faceGeometry,
  faceShows,
  shirtGeometry,
  shirtShows,
  printMaterial,
  skeleton,
  type Worn,
} from './dress.ts'
import { Clothes } from './figure/clothes.ts'
import { grasp, release, PALM, palmTurn } from './figure/hands.ts'
import { Wing } from './figure/wing.ts'
import { canBlink } from './prints.ts'

type Suit = { look: Look; parts: Worn[] }
type Bones = Record<string, T.Group>

// WebGL resources and typed arrays belong to the window that draws them.
// Make a local copy of just the selected meshes, keeping shared shapes shared.
function localParts(parts: Worn[]) {
  const shapes = new Map<T.BufferGeometry, T.BufferGeometry>()
  function copy(src: T.BufferGeometry) {
    const found = shapes.get(src)
    if (found) return found
    const out = new T.BufferGeometry()
    if (src.index) out.setIndex(new T.BufferAttribute(structuredClone(src.index.array.slice()), 1))
    const streams = new Map<T.InterleavedBuffer, T.InterleavedBuffer>()
    for (const [key, a] of Object.entries(src.attributes)) {
      // Cross-window instanceof fails. Preserve the original GLB stride and
      // offsets, copying only this view of the source model's larger buffer.
      if ('data' in a) {
        let stream = streams.get(a.data)
        if (!stream) {
          stream = new T.InterleavedBuffer(structuredClone(a.data.array.slice()), a.data.stride)
          streams.set(a.data, stream)
        }
        out.setAttribute(key, new T.InterleavedBufferAttribute(stream, a.itemSize, a.offset, a.normalized))
      } else out.setAttribute(key, new T.BufferAttribute(structuredClone(a.array.slice()), a.itemSize, a.normalized))
    }
    shapes.set(src, out)
    return out
  }
  return parts.map(p => ({ ...p, color: new T.Color().copy(p.color), geometry: copy(p.geometry) }))
}

const sides = [
  ['L', -1],
  ['R', 1],
] as const
function pose(target: T.Group, source: T.Group) {
  target.position.copy(source.position)
  target.quaternion.copy(source.quaternion)
}

// The walk solver uses an actor-local pose for every joint. Drive those
// bones directly, leaving the winding key and wing hinges on the chest.
function articulation(root: T.Group, b: Bones) {
  for (const [k] of sides) for (const joint of ['fore', 'hand', 'shin', 'knee', 'shaft', 'boot']) root.add(b[joint + k])
}

function dress(b: Bones, j: Bones, back: number) {
  for (const part of ['hips', 'torso', 'head']) pose(b[part], j[part])
  for (const [k, s] of sides) {
    const thigh = j['thigh' + k],
      shin = j['shin' + k],
      shoe = j['boot' + k]
    const leg = b['leg' + k],
      knee = b['knee' + k],
      lower = b['shin' + k],
      foot = b['boot' + k],
      shaft = b['shaft' + k]
    pose(leg, thigh)
    pose(lower, shin)
    pose(knee, shin)
    knee.quaternion.slerp(thigh.quaternion, 0.5)
    // The solver reports sole center, wardrobe pieces turn at the ankle.
    foot.quaternion.copy(shoe.quaternion)
    foot.position.set(0, BODY.ankle, back).applyQuaternion(foot.quaternion).add(shoe.position)
    shaft.position.copy(foot.position)
    shaft.quaternion.copy(j['gaiter' + k].quaternion)
    leg.scale.y = leg.position.distanceTo(knee.position) / (BODY.hip[1] - BODY.knee)
    lower.scale.y = lower.position.distanceTo(foot.position) / (BODY.knee - BODY.ankle)
    // Arms in the model already splay out. The temple animates a straight bind pose.
    for (const [part, name] of [
      ['arm', 'upper'],
      ['fore', 'lower'],
      ['hand', 'hand'],
    ]) {
      const limb = b[part + k]
      pose(limb, j[name + k])
      limb.rotateZ(-s * BODY.splay)
    }
  }
}

// A long pole travels upright. A shield leaves a small swing on that side.
// The fingers, held object and gauntlets all move with the same wrist.
function carrying(b: Bones, look: Look) {
  const item = itemOf('held', look.held[0])
  const pitch = CARRY[look.held[0]] ?? 0
  const twist = new T.Quaternion()
  return () => {
    for (const [k, s] of sides) {
      const height = s > 0 ? pitch : item?.shield ? 0.35 : item?.both ? 0.42 : 0
      if (!height) continue
      const arm = b['arm' + k],
        fore = b['fore' + k],
        hand = b['hand' + k]
      const sine = Math.sin(BODY.splay) * s,
        cosine = Math.cos(BODY.splay)
      const a = height + Math.sin(arm.rotation.x) * (item?.pole ? 0.09 : 0.23)
      arm.rotation.set(a, 0, 0)
      fore.quaternion.copy(arm.quaternion)
      fore.position.set(sine, -cosine, 0).applyQuaternion(arm.quaternion).multiplyScalar(BODY.elbow).add(arm.position)
      hand.position
        .set(sine, -cosine, 0)
        .applyQuaternion(fore.quaternion)
        .multiplyScalar(BODY.wrist - BODY.elbow)
        .add(fore.position)
      hand.quaternion.copy(fore.quaternion).multiply(palmTurn(s, s > 0 || item?.both ? PALM.carry : PALM.in, twist))
    }
  }
}

function drape(cape: Cape, clothes: Clothes, root: T.Group, b: Bones, look: Look) {
  const lean = new T.Matrix4(),
    into = new T.Matrix4(),
    p = new T.Vector3()
  const tall = !!itemOf('legs', look.legs[0])?.robe
  const corners = [
    [0.121, BODY.heel],
    [-BODY.ankle, BODY.heel],
    [-BODY.ankle, -0.221],
  ]
  const boots = new Float32Array(corners.length * 4 + (clothes.back?.length ?? 0))
  return (time: number, dt: number, sat: boolean, ground: boolean) => {
    lean
      .makeTranslation(b.hips.position.x, b.hips.position.y - BODY.hip[1], b.hips.position.z)
      .premultiply(root.matrixWorld)
    into.copy(lean).invert()
    let i = 0
    const add = (m: T.Matrix4, y: number, z: number) => {
      p.set(0, y, z).applyMatrix4(m).applyMatrix4(into)
      boots[i++] = p.y
      boots[i++] = p.z
    }
    for (const [k] of sides) for (const [y, z] of corners) add(b['boot' + k].matrixWorld, y, z)
    const { back } = clothes
    if (back) for (let n = 0; n < back.length; n += 2) add(b.hips.matrixWorld, back[n], back[n + 1])
    cape.update(
      b.torso.matrixWorld,
      lean,
      root.matrixWorld,
      {
        leg: 0,
        boots: sat ? [] : boots,
        sit: Number(sat),
        ground: !sat && ground,
        tall: tall && !sat,
        foot: Number(!sat),
      },
      dt,
      time,
      true,
    )
  }
}

// A new deck gets a new animated skeleton. Keep the original fitted
// vertex buffers for this visit so doorway transitions don't copy them again.
const ready = new WeakMap<Suit, Worn[]>()
function fitted(suit: Suit) {
  let parts = ready.get(suit)
  if (!parts) {
    const selected = suit.parts.filter(p => p.slot !== 'glider')
    parts = selected.every(p => p.geometry instanceof T.BufferGeometry) ? selected : localParts(selected)
    ready.set(suit, parts)
  }
  return parts
}

export function templeBuilder(deck: T.Group, suit: Suit, names: string[], back: number) {
  const look = structuredClone(suit.look)
  const stage = new T.Scene(),
    obj = new T.Group(),
    joints: Bones = {}
  for (const key of names) {
    joints[key] = new T.Group()
    obj.add(joints[key])
  }
  const { root, bone: b } = skeleton()
  articulation(root, b)
  const carry = carrying(b, look)
  const finish = {
    plastic: new T.MeshPhongMaterial({ name: 'plastic', vertexColors: true, shininess: 40, specular: 0x434655 }),
    metal: new T.MeshPhongMaterial({ name: 'metal', vertexColors: true, shininess: 62, specular: 0xbcbcc4 }),
    glow: new T.MeshBasicMaterial({ name: 'glow' }),
    glass: new T.MeshPhongMaterial({
      name: 'glass',
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  }
  const wing = new Wing(b.glider)
  wing.wear(look.glider[0])
  const clothes = new Clothes(stage, b, finish, wing)
  // The builder rides Pip inside. Green Isle's personal glider stays packed.
  clothes.wear(fitted(suit))
  // The red vertex channel is the artist's baked occlusion, not the fabric
  // dye. Reproduce it on the temple's Phong surfaces without changing the GLB.
  for (const { mesh } of clothes.batches) {
    const ink = mesh.geometry.attributes.color
    if (!ink) continue
    for (let i = 0; i < ink.count; i++) {
      const v = 0.21 + 0.79 * ink.getX(i)
      ink.setXYZ(i, v, v, v)
      if (ink.itemSize === 4) ink.setW(i, 1)
    }
  }
  const cape = new Cape()
  cape.wear(look)
  const updateCape = drape(cape, clothes, root, b, look)
  const prints = new Prints().wear(look)
  const face = new T.Mesh(faceGeometry(), printMaterial('figure-face', prints.faces[0]))
  const shirt = new T.Mesh(shirtGeometry(), printMaterial('figure-shirt', prints.shirt))
  for (const m of [face, shirt]) {
    m.receiveShadow = true
    m.matrixAutoUpdate = false
  }
  face.visible = faceShows(look)
  shirt.visible = shirtShows(look)
  const blinks = canBlink(look)
  stage.add(obj, face, shirt, cape.mesh)
  deck.add(stage)
  let last = 0
  return {
    obj,
    joints,
    look,
    grasp(left: boolean, right: boolean) {
      release(b)
      if (left) grasp(b.handL)
      if (right) grasp(b.handR)
    },
    syncWear(time: number, sat: boolean, speed = 0, jump = 0) {
      const dt = T.MathUtils.clamp(time - last, 0, 0.05)
      last = time
      pose(root, obj)
      dress(b, joints, back)
      if (!sat) carry()
      const tuck = sat ? 0 : T.MathUtils.clamp(speed / 5, 0, 1)
      const beat = Math.sin(time * 1.6) * 0.07 + 0.08 - Number(sat) * 0.3 - tuck * 0.55
      for (const [k, s] of sides) b['wing' + k].rotation.set(0, s * beat, s * tuck * 0.16)
      b.key.rotation.z -= dt * (0.5 + speed * 1.6)
      // The batches and cape are in deck space. Apply the deck transform
      // once, when their parent is drawn, including on the rising island.
      root.updateMatrixWorld(true)
      face.matrix.copy(b.head.matrixWorld)
      shirt.matrix.copy(b.torso.matrixWorld)
      face.matrixWorldNeedsUpdate = shirt.matrixWorldNeedsUpdate = true
      face.material.map = prints.faces[blinks && joints.eyes.scale.y < 0.55 ? 1 : 0]
      clothes.follow(true, {
        sat,
        busy: sat,
        riding: false,
        gliding: false,
        sword: true,
        bow: look.held[0] === 'hunter',
        drawn: false,
      })
      updateCape(time, dt, sat, jump < 0.1)
    },
    detail(near: boolean) {
      for (const { mesh } of clothes.batches)
        mesh.castShadow = near && (mesh.material === finish.plastic || mesh.material === finish.metal)
    },
    dispose() {
      deck.remove(stage)
      clothes.dispose()
      prints.release()
      for (const m of [face, shirt]) {
        m.material.dispose()
        m.geometry.dispose()
      }
      for (const m of [...Object.values(finish), cape.outside, cape.lining]) m.dispose()
      cape.dispose()
    },
  }
}
