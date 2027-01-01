import { BufferAttribute, BufferGeometry, Group, Mesh, PlaneGeometry, type ShaderMaterial, type Vector3 } from 'three'
import { beams, candles, quay, standards, summitGate, type Scenery } from '../../heart/facade.mjs'

/** Where the gate at the pier is in the mountain's own frame, which everything here is copied from: its boards, its leaves and how far it reaches. */
const WIDE = 10,
  FRONT = 3.6,
  BACK = -3,
  LEAVES = [-1, 1]
/** What of the pier itself is in front of it: the ropes and the posts, and everything from the boards down. */
const ROPES = 1.7,
  BOARDS = 0.05
/** From how near it is drawn, in meters: from further away the trees and the ridges hide all but a glint of it. */
const SEEN = 450
/** The light that stands over it, for whoever is still in the air or comes down where rocks and trees hide it: how high, how wide, and how bright. */
const LIGHT = { from: 9, high: 52, wide: 2.1, color: 0xffd98a, bright: 0.85 }

/** The way from the gate at the pier to the one on top: smaller, and turned to the great star. */
function place() {
  const at = new Group(),
    from = new Group()
  at.position.set(summitGate.x, summitGate.y, summitGate.z)
  at.rotation.y = -Math.PI / 2
  at.scale.setScalar(summitGate.scale)
  from.position.set(-quay.x, -quay.y, -quay.z)
  at.add(from)
  at.name = 'The gate on top'
  return { at, from }
}
/** The triangles of a piece of the mountain that are the gate's. They share its corners, so the graphics card keeps nothing twice. */
function gateOf({ geometry: g, material }: Mesh, pier: boolean) {
  const p = g.getAttribute('position'),
    index = g.getIndex()!,
    kept: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    let top = -Infinity,
      out = -Infinity,
      back = Infinity,
      side = 0
    for (let k = 0; k < 3; k++) {
      const n = index.getX(i + k),
        z = p.getZ(n) - quay.z
      top = Math.max(top, p.getY(n) - quay.y)
      out = Math.max(out, z)
      back = Math.min(back, z)
      side = Math.max(side, Math.abs(p.getX(n) - quay.x))
    }
    if (top < BOARDS || out > FRONT || back < BACK || side > WIDE || (pier && out > ROPES && top < 2.4)) continue
    for (let k = 0; k < 3; k++) kept.push(index.getX(i + k))
  }
  const own = new BufferGeometry()
  for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a)
  own.setIndex(new BufferAttribute(p.count > 65535 ? new Uint32Array(kept) : new Uint16Array(kept), 1))
  own.boundingSphere = g.boundingSphere!.clone()
  const mesh = new Mesh(own, material)
  mesh.receiveShadow = true
  return mesh
}

/** The way in for whoever comes by air: the gate of the pier once more, made from the mountain's own pieces, with nothing to download. */
export class SummitGate {
  private readonly root: Group
  private readonly leaves: [side: number, leaf: Mesh][] = []
  private readonly veil: Mesh
  constructor(shell: Group, set: Scenery, veil: ShaderMaterial) {
    const { at, from } = place(),
      piece = (name: string) => set.groups.get(name)!
    this.root = at
    from.add(gateOf(piece('The landing'), true), gateOf(piece('Garden entrance'), false))
    for (const s of LEAVES) {
      const leaf = piece('Copper leaf ' + s),
        post = piece('Harbor post ' + s),
        own = new Mesh(leaf.geometry, leaf.material)
      own.receiveShadow = true
      this.leaves.push([s, own])
      from.add(own, new Mesh(post.geometry, post.material))
    }
    this.veil = new Mesh(new PlaneGeometry(6.32, 6.6), veil)
    this.veil.position.set(quay.x, quay.y + 3.32, quay.z + 0.182)
    this.veil.visible = false
    from.add(this.veil)
    const lit = set.marks.filter(
      ([, x, y, z]) =>
        Math.abs(x - quay.x) < WIDE && y > quay.y && z > quay.z + BACK && z < quay.z + FRONT && !post(x, y, z),
    )
    candles(from, lit, set.time)
    standards(from, lit, set.time)
    const { from: foot, high, wide, color, bright } = LIGHT
    beams(from, [['shaft', quay.x, quay.y + foot, quay.z - 0.6, 0, high, 0, wide, color, bright]], set.time)
    shell.add(at)
  }
  update(open: number, eye: Vector3) {
    this.root.visible = this.root.getWorldPosition(eye.clone()).distanceTo(eye) < SEEN
    for (const [s, leaf] of this.leaves) leaf.position.x = s * 3.08 * open
    this.veil.visible = open > 0
  }
}
/** The lanterns on the posts of the pier stay there. */
const post = (x: number, y: number, z: number) =>
  Math.abs(Math.abs(x - quay.x) - 4.017) < 0.1 && y < quay.y + 2.2 && z > quay.z
