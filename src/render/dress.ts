import * as THREE from 'three'
import { dyeOf, itemOf, type Dye, type Look, type SlotId } from '../core/look.ts'
import type { Assets, Piece } from './assets.ts'
import { BODY, BONES, JOINTS, onChest, onFace, printed } from './body.ts'
import { fills, handShows, type Shape } from './figure/hands.ts'
import { drawFace, drawShirt, sheet, shirtOf } from './prints.ts'
import { plastic } from './shaders.ts'

export function skeleton() {
  const root = new THREE.Group(),
    bone: Record<string, THREE.Group> = {}
  for (const [name, { at, on }] of [...Object.entries(BONES), ...Object.entries(JOINTS)]) {
    const g = (bone[name] = new THREE.Group())
    g.position.fromArray(at)
    if (on) {
      g.position.sub(_v.fromArray((BONES[on] ?? JOINTS[on]).at))
      bone[on].add(g)
    } else root.add(g)
  }
  return { root, bone }
}
const _v = new THREE.Vector3()

export type Finish = 'plastic' | 'metal' | 'glow' | 'glass'
export interface Worn {
  slot: SlotId | 'body' | 'gear'
  bone: string
  geometry: THREE.BufferGeometry
  finish: Finish
  color: THREE.Color
  stow: boolean
  cord?: boolean
  /** Hangs from the hips and is pushed out by the legs: see figure/skirt.ts. */
  cloth?: 'whole' | 'strips'
  /** For a hand: which of its two shapes this is. */
  hand?: Shape
  /** What stands in the collar under the head. */
  neck?: boolean
}
export function finishes(a: Assets): Record<Finish, THREE.Material> {
  return {
    plastic: plastic({ name: 'figure', detail: a.plastic }),
    metal: plastic({ name: 'figure-metal', detail: a.plastic, metalness: 0.83, roughness: 0.275, wear: 0.94 }),
    glass: plastic({ name: 'figure-glass', detail: a.plastic, clear: true }),
    glow: new THREE.MeshBasicMaterial({ name: 'figure-glow' }),
  }
}
const fixed = (hex: number, finish: Finish = 'plastic', gain = 1): [Finish, THREE.Color] => [
  finish,
  new THREE.Color(hex).multiplyScalar(gain),
]
/** The materials of a model that are not the player's to choose. */
export const FIXED: Record<string, [Finish, THREE.Color]> = {
  dark: fixed(0x1b1c1f),
  steel: fixed(0xc3c9d0, 'metal'),
  iron: fixed(0x596069, 'metal'),
  gold: fixed(0xf0b23c, 'metal'),
  white: fixed(0xf2f1ec),
  cord: fixed(0xffdfac),
  red: fixed(0xc22837),
  leather: fixed(0x57301a),
  wood: fixed(0x7c4a24),
  straw: fixed(0xefb862),
  reed: fixed(0xcb8237),
  cane: fixed(0x6a3f1e),
  lens: fixed(0x232b38, 'metal'),
  glass: fixed(0xcfe8f0, 'glass'),
  glow: fixed(0x4fd8ff, 'glow', 1.7),
  amber: fixed(0xff670b, 'glow', 1.5),
}
export const paint = (d: Dye): [Finish, THREE.Color] =>
  fixed(d.hex, d.finish ?? 'plastic', d.finish === 'glow' ? 1.7 : 1)
export const shirtShows = (l: Look) => l.chest[0] === 'none' || l.chest[0] === 'harness'
/** What hangs around the legs as cloth does. */
const HANGS: Record<string, Worn['cloth']> = {
  'legs/robe': 'whole',
  'legs/kilt': 'strips',
  'chest/apron': 'whole',
}
/** Hair too wide or too long to go inside a closed helmet. */
const BIG = ['curls', 'afro', 'ponytail', 'braids']
/** What of somebody's hair is worn under what is on their head: a helmet that closes around it leaves room for short hair only. */
export const hairUnder = (l: Look) => {
  const id = l.hair[0],
    head = l.head[0],
    closed = itemOf('head', head)?.cover === 2 || head === 'viking'
  return (closed && BIG.includes(id)) || (head === 'space' && itemOf('hair', id)?.tall) ? 'short' : id
}
export const faceShows = (l: Look) => (itemOf('head', l.head[0])?.cover ?? 0) < 4

/** Everything to draw for a look, once hats have flattened hair and armor has covered shirts. Each hand comes in the shape that suits
 * what it holds, or in both for a figure that goes on to change them. */
export function worn(
  a: { figure: Assets['figure']; wardrobe: Pick<Assets['wardrobe'], 'get'> },
  l: Look,
  bothHands = false,
): Worn[] {
  const out: Worn[] = [],
    cover = itemOf('head', l.head[0])?.cover ?? 0,
    shirt = shirtOf(l)
  const skin = paint(dyeOf('skin', l.skin)),
    cloth = paint(dyeOf('shirt', l.shirt)),
    detail = paint(dyeOf('shirt', l.shirt, true))
  const shade = ([kind, c]: [Finish, THREE.Color], k: number): [Finish, THREE.Color] => [
    kind,
    c.clone().multiplyScalar(k),
  ]
  const hand = l.gloves[0] === 'bare' ? skin : paint(dyeOf('gloves', l.gloves)),
    trousers = paint(dyeOf('trousers', l.trousers)),
    boots = paint(dyeOf('boots', l.boots))
  const body: Record<string, [Finish, THREE.Color]> = {
    skin,
    shirt: cloth,
    sleeve: shirt.sleeve === 'skin' ? skin : cloth,
    'sleeve-cuff': shirt.cuff === 'b' ? detail : cloth,
    hand,
    'hand-seam': shade(hand, 0.53),
    trousers,
    cuffs: paint(dyeOf('trousers', l.trousers, true)),
    boots,
    'boot-edge': shade(boots, 0.54),
    'boot-welt': shade(boots, 1.53),
  }
  const put = (
    pieces: Piece[] | undefined,
    slot: Worn['slot'],
    bone: string,
    zones: Record<string, [Finish, THREE.Color]>,
    stow = false,
    cloth?: Worn['cloth'],
  ) => {
    for (const p of pieces ?? []) {
      const [finish, color] = zones[p.material] ?? FIXED[p.material] ?? FIXED.white
      out.push({ slot, bone, geometry: p.geometry, finish, color, stow, cord: p.material === 'cord', cloth })
    }
  }
  for (const [name, pieces] of a.figure) {
    if (name === 'ears' && cover >= 2) continue
    const [bone, hand] = name.split('~') as [string, Shape?],
      from = out.length
    put(pieces, 'body', bone === 'ears' ? 'head' : bone === 'neck' ? 'torso' : bone, body)
    if (bone === 'neck') for (const p of out.slice(from)) p.neck = true
    if (hand) for (const p of out.slice(from)) p.hand = hand
  }

  const add = (slot: SlotId, id: string, over: Record<string, [Finish, THREE.Color]> = {}) => {
    const main = paint(dyeOf(slot, l[slot])),
      trim = paint(dyeOf(slot, l[slot], true)),
      light = itemOf(slot, id)?.light,
      stow = slot === 'held' || !!itemOf(slot, l[slot][0])?.stow
    const zones = {
      main,
      trim,
      ...(light !== undefined
        ? { glow: fixed(light, 'glow', 1.9) }
        : slot === 'held'
          ? { glow: id === 'staff' ? main : fixed(0x4fd8ff, 'glow', 2) }
          : {}),
      ...(slot === 'chest' && id === 'plate' && l.shoulders[0] === 'round'
        ? { red: paint(dyeOf('shoulders', l.shoulders)) }
        : {}),
      ...over,
    }
    // Over a robe, what armor has for the thighs lies on the cloth.
    const hangs = HANGS[`${slot}/${id}`] ?? (slot === 'chest' && l.legs[0] === 'robe' ? 'whole' : undefined)
    for (const bone in BONES)
      put(
        a.wardrobe.get(`${slot}/${id}@${bone}`),
        slot,
        bone,
        zones,
        stow,
        /^(hips|leg)/.test(bone) ? hangs : undefined,
      )
  }
  const plain = (slot: SlotId) => {
    if (l[slot][0] !== 'none') add(slot, l[slot][0])
  }
  for (const s of ['head', 'chest', 'shoulders', 'arms', 'legs', 'held', 'glider'] as const) plain(s)
  if (l.held[0] === 'broad') {
    const crest = a.wardrobe.get(`crest/${l.emblem[0]}@armL`) ?? a.wardrobe.get('crest/star@armL')
    const team = paint(dyeOf('held', l.held, true))
    put(
      crest,
      'held',
      'armL',
      { trim: shade(team, 0.38), ...(l.held[2] === 'yellow' ? { gold: fixed(0x592d16) } : {}) },
      true,
    )
  }
  if (cover < 3) {
    plain('beard')
    plain('eyes')
  }
  const hair = hairUnder(l)
  if (hair !== 'none' && cover < 3) {
    add('hair', cover ? `${hair}~under` : hair)
    add('hair', `${hair}~low`)
  }
  if (l.shirt[0] === 'dungarees') {
    for (const bone of ['torso', 'hips'])
      if (bone === 'hips' || shirtShows(l))
        put(a.wardrobe.get(`shirt/dungarees@${bone}`), 'shirt', bone, { trim: detail, main: cloth })
  } else if (l.chest[0] === 'none') add('shirt', l.shirt[0])
  const back = l.back[0],
    a1 = paint(dyeOf('back', l.back)),
    b1 = paint(dyeOf('back', l.back, true))
  if (!itemOf('back', back)?.cape) plain('back')
  else if (back === 'royal') add('back', 'ruff', { main: FIXED.white })
  else if (back === 'vampire') add('back', 'collar', { main: a1, trim: b1 })
  else add('back', 'clasp', { main: b1 })
  if (bothHands) return out
  const closed = new Set(out.map(fills))
  return out.filter(p => handShows(p, closed))
}

/** The winches that a worm rider holds. */
export function gear(a: Assets): Worn[] {
  const zones: Record<string, [Finish, THREE.Color]> = {
    main: fixed(0x1c3f78),
    trim: fixed(0xf9bd04),
    rope: fixed(0xf0693c),
  }
  return ['handL', 'handR'].flatMap(bone =>
    (a.wardrobe.get(`gear/winch@${bone}`) ?? []).map(p => {
      const [finish, color] = zones[p.material] ?? FIXED[p.material] ?? FIXED.white
      return { slot: 'gear' as const, bone, geometry: p.geometry, finish, color, stow: false }
    }),
  )
}

// ---------------------------------------------------------------- printed patches
const patch = (rows: { p: THREE.Vector3; u: number; v: number }[][]) => {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    w = rows[0].length
  for (const r of rows)
    for (const { p, u, v } of r) {
      pos.push(p.x, p.y, p.z)
      uv.push(u, v)
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** The sheets that prints are drawn on, how many meters one unit of them is, how high the middle of the face is, and how far they lie
 * off the body. The rounded edges of the chest must not come through a shirt. */
const FACE = { w: 480, h: 276, scale: 0.00114, y: 1.3175, off: 0.0014 },
  SHIRT = { w: 480, h: 440, scale: 0.001, off: 0.0026 },
  SHARP = 2
/** A point of a print, a little off the body. */
const laid = ([x, z]: [number, number], y: number, bone: string, off: number) => {
  const r = 1 + off / Math.hypot(x, z)
  return new THREE.Vector3(x * r, y - BONES[bone].at[1], z * r)
}
const steps = (from: number, to: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
/** The front of the head, following its curve. */
export function faceGeometry() {
  const half = (FACE.w / 2) * FACE.scale,
    tall = (FACE.h / 2) * FACE.scale
  return patch(
    steps(FACE.y - tall + 0.002, FACE.y + tall - 0.002, 16).map(y =>
      steps(half, -half, 48).map(along => ({
        p: laid(onFace(along, y), y, 'head', FACE.off),
        u: 0.5 - along / FACE.scale / FACE.w,
        v: (y - FACE.y) / FACE.scale / FACE.h + 0.5,
      })),
    ),
  )
}
/** The front of the chest, around its cut corners. What is drawn on it goes where the raised details of shirts have it. */
export function shirtGeometry() {
  const { low, high, wide, middle } = BODY.dummy,
    [first, last] = [BODY.width[0][0], BODY.width.at(-1)![0]],
    // The chest bends at these heights.
    bends = BODY.width.slice(1, -1).map(([y]) => low + ((y - first) / (last - first)) * (high - low) - middle),
    // Between the welt at the waist and the foot of the collar.
    rows = [...steps(-0.193, 0.2055, 8), ...bends].sort((a, b) => a - b)
  return patch(
    rows.map(y => {
      const k = (y + middle - low) / (high - low),
        half = wide[0] + (wide[1] - wide[0]) * k - 0.026
      return steps(half, -half, 24).map(x => {
        const [across, up] = printed(x, y)
        return {
          p: laid(onChest(across, up), up, 'torso', SHIRT.off),
          u: 0.5 - x / SHIRT.scale / SHIRT.w,
          v: y / SHIRT.scale / SHIRT.h + 0.5,
        }
      })
    }),
  )
}
export const drawFaceSheet = (l: Look, blink = false, into?: HTMLCanvasElement) =>
  sheet(FACE.w, FACE.h, SHARP, g => drawFace(g, l, blink), true, into)
export const drawShirtSheet = (l: Look, into?: HTMLCanvasElement) =>
  sheet(SHIRT.w, SHIRT.h, SHARP, g => drawShirt(g, l), true, into)
export function canvasTexture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** One copy of each drawing for a group of figures. Sharing ends when the last wearer changes. */
export class Prints {
  private sheets = new Map<string, { map: THREE.CanvasTexture; users: number }>()
  private take(key: string, draw: () => HTMLCanvasElement) {
    let item = this.sheets.get(key)
    if (!item) {
      item = { map: canvasTexture(draw()), users: 0 }
      this.sheets.set(key, item)
    }
    item.users++
    return item.map
  }
  private drop(key: string) {
    const item = this.sheets.get(key)!
    if (--item.users) return
    this.sheets.delete(key)
    item.map.dispose()
  }
  wear(l: Look) {
    const eyes = JSON.stringify([l.skin, l.gaze, l.brows, l.mouth, l.marks]),
      blink = 'blink' + eyes,
      top = JSON.stringify([l.shirt, l.emblem])
    return {
      faces: [this.take(eyes, () => drawFaceSheet(l)), this.take(blink, () => drawFaceSheet(l, true))],
      shirt: this.take(top, () => drawShirtSheet(l)),
      release: () => {
        this.drop(eyes)
        this.drop(blink)
        this.drop(top)
      },
    }
  }
}
export const printMaterial = (name: string, map: THREE.Texture | null = null) =>
  new THREE.MeshPhysicalMaterial({
    name,
    map,
    transparent: true,
    roughness: 0.42,
    ior: 1.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    depthWrite: false,
  })
