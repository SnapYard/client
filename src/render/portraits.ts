import * as THREE from 'three'
import { fresh, itemOf, type Choice, type Look, type SlotId } from '../core/look.ts'
import { EMOTES, type Emote } from '../core/emotes.ts'
import { voiceOf } from '../core/voices.ts'
import { SNAP, expression, poseEmote, restEmote } from './emotes.ts'
import type { Assets } from './assets.ts'
import { BODY, BONES } from './body.ts'
import { Cape } from './cape.ts'
import {
  canvasTexture,
  drawFaceSheet,
  drawShirtSheet,
  faceGeometry,
  faceShows,
  finishes,
  printMaterial,
  shirtGeometry,
  shirtShows,
  skeleton,
  worn,
  type Worn,
} from './dress.ts'
import { PALM, palmTurn } from './figure/hands.ts'
import { drawEmblem, sheet } from './prints.ts'
import { pictureLights } from './parts.ts'

type View = {
  from: [number, number, number]
  /** Seen from behind, but still in the light. */ turned?: boolean
  /** How tightly to fit. */ fill?: number
  /** Middle and radius, in the figure's space. Left out, it fits what is shown. */ on?: [
    number,
    number,
    number,
    number,
  ]
}
// Use the same framing throughout a gesture. Leave space for the headdress, wings and both hops.
function emoteView(items: Worn[], side: number, move: Emote): View {
  let top = 1.79,
    radius = 0
  for (const { geometry, bone, slot } of items) {
    if (bone !== 'head' && slot !== 'back') continue
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox!,
      [x, y] = BONES[bone].at
    top = Math.max(top, y + max.y)
    if (slot === 'back') radius = Math.max(radius, Math.abs(x + min.x), Math.abs(x + max.x))
  }
  if (move === 'cheer') top += 0.35
  if (move === 'dance') top += 0.2
  const center = top * 0.5
  // The turn swings the trailing foot toward the camera and sweeps the wings past the support foot.
  const dancing = move === 'dance'
  const across = dancing && radius > 0.8 ? 0.14 : 0
  const size = Math.max(center + (dancing ? 0.16 : 0.13), radius + (dancing ? 0.48 : 0.21))
  return { from: [side, 0.17, -1], on: [across, center + (dancing ? -0.018 : 0.012), 0, size] }
}

const HEAD: View = { from: [-0.42, 0.16, -1], on: [0, 1.46, 0, 0.36] },
  FACE: View = { from: [0, 0.02, -1], on: [0, 1.3175, 0, 0.245] },
  FRONT: View = { from: [-0.45, 0.25, -1] },
  BACK: View = { from: [-0.35, 0.18, -1], turned: true }
const VIEWS: Partial<Record<SlotId, View>> = {
  head: { from: HEAD.from, on: [0, 1.48, 0, 0.45] },
  hair: { from: [-0.6, 0.2, -1], on: [0, 1.33, 0.02, 0.5] },
  beard: { from: [-0.4, 0, -1], on: [0, 1.22, -0.05, 0.36] },
  eyes: { from: [-0.4, 0.08, -1], on: [0, 1.34, 0, 0.29] },
  gaze: FACE,
  brows: FACE,
  mouth: FACE,
  marks: FACE,
  shirt: { from: [-0.25, 0.1, -1], on: [0, 0.9, 0, 0.42] },
  back: BACK,
  glider: { from: [-0.75, 0.62, -1], fill: 0.41 },
  held: { from: [-1, 0.45, -0.55], fill: 0.37 },
  arms: { from: [-0.8, 0.3, -1] },
  gloves: { from: [-1, 0.2, -0.8], on: [BODY.shoulder[0] + 0.07, BODY.shoulder[1] - 0.42, 0, 0.18] },
}
const BUST = new Set<SlotId>(['head', 'hair', 'beard', 'eyes', 'gaze', 'brows', 'mouth', 'marks'])
const _box = new THREE.Box3(),
  _part = new THREE.Box3(),
  _mid = new THREE.Vector3(),
  _size = new THREE.Vector3(),
  _dir = new THREE.Vector3()

/** Photographs clothes and whole outfits for the wardrobe. */
export class Portraits {
  private readonly cache = new Map<string, HTMLCanvasElement>()
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(22, 1, 0.1, 40)
  private readonly targets = new Map<
    string,
    { target: THREE.WebGLRenderTarget; pixels: Uint8Array; image: ImageData }
  >()
  private readonly finish: ReturnType<typeof finishes>
  private readonly face: THREE.Mesh
  private readonly shirt: THREE.Mesh
  private readonly faceMap = canvasTexture(document.createElement('canvas'))
  private readonly shirtMap = canvasTexture(document.createElement('canvas'))
  private readonly cape = new Cape()
  private readonly rig = skeleton()
  private printed = ''
  private readonly renderer: THREE.WebGLRenderer
  private readonly assets: Assets
  constructor(renderer: THREE.WebGLRenderer, assets: Assets, environment: THREE.Texture) {
    this.renderer = renderer
    this.assets = assets
    pictureLights(this.scene, environment)
    this.finish = finishes(assets)
    for (const m of Object.values(this.finish)) {
      const edit = m.userData.edit as ((s: unknown, r: unknown) => void) | undefined
      if (edit) m.onBeforeCompile = edit
    }
    this.face = new THREE.Mesh(faceGeometry(), printMaterial('portrait-face', this.faceMap))
    this.shirt = new THREE.Mesh(shirtGeometry(), printMaterial('portrait-shirt', this.shirtMap))
    this.rig.bone.head.add(this.face)
    this.rig.bone.torso.add(this.shirt)
    this.scene.add(this.rig.root, this.cape.mesh)
  }
  /** One item in the given colors, worn by the current head where that helps. */
  item(l: Look, slot: SlotId, c: Choice, size = 176) {
    const skin = l.skin[1],
      key = `${slot}|${c.join('|')}|${BUST.has(slot) || slot === 'shirt' || slot === 'gloves' ? skin : ''}|${BUST.has(slot) ? [l.gaze, l.mouth, l.brows].join() : ''}|${slot === 'back' || slot === 'shirt' ? l.emblem.join() : ''}|${size}`
    return this.keep(key, () => {
      if (slot === 'emblem')
        return sheet(140, 140, size / 140, g => {
          g.fillStyle = '#14509f'
          g.beginPath()
          g.roundRect(-58, -58, 116, 116, 18)
          g.fill()
          drawEmblem(g, { ...l, emblem: c }, 0, 0, 92)
        })
      const bare = Object.fromEntries((Object.keys(l) as SlotId[]).map(s => [s, fresh(s, 'none')])) as Look
      const look: Look = {
        ...bare,
        skin: l.skin,
        ...(BUST.has(slot) ? { gaze: l.gaze, brows: l.brows, mouth: l.mouth } : {}),
        ...(slot === 'back' || slot === 'shirt' ? { emblem: l.emblem } : {}),
        [slot]: c,
      }
      const shows = (w: Worn) =>
        BUST.has(slot)
          ? w.slot === slot || (w.slot === 'body' && w.bone === 'head')
          : slot === 'shirt'
            ? w.slot === 'shirt' || (w.slot === 'body' && !w.neck && (w.bone === 'torso' || w.bone.startsWith('arm')))
            : slot === 'gloves'
              ? w.bone === 'handR' || w.bone === 'armR'
              : w.slot === slot && !((slot === 'arms' || slot === 'shoulders') && w.bone.endsWith('L'))
      return this.shoot(look, shows, VIEWS[slot] ?? FRONT, size, size, BUST.has(slot), slot === 'shirt')
    })
  }
  /** The whole figure. */
  outfit(l: Look, w = 176, h = 224) {
    return this.keep(`all|${JSON.stringify(l)}|${w}`, () =>
      this.shoot(l, w => w.slot !== 'glider', { from: [-0.42, 0.16, -1], on: [0, 0.93, 0, 1.02] }, w, h, true, true),
    )
  }

  /** A posed, empty-handed portrait of the player, in their own clothes. */
  emote(l: Look, move: Emote, elapsed?: number) {
    const key = `gesture|${move}|${JSON.stringify(l)}`
    const make = () => {
      const { root, bone } = this.rig
      const side = move === 'point' ? -1.2 : move === 'clap' || move === 'bow' ? -0.8 : -0.32
      const view = this.gestureView(l, move, side)
      const time = (SNAP[move] + (elapsed ?? 0)) % EMOTES[move].seconds
      try {
        return this.shoot(
          { ...expression(l, move), held: fresh('held', 'none') },
          w => w.slot !== 'glider',
          view,
          192,
          192,
          true,
          true,
          { move, time, key },
        )
      } finally {
        restEmote(bone, root)
        root.position.set(0, 0, 0)
        for (const group of Object.values(bone)) group.quaternion.identity()
      }
    }
    return elapsed === undefined ? this.keep(key, make) : make()
  }
  private readonly views = new Map<string, View>()
  private gestureView(l: Look, move: Emote, side: number) {
    const key = [move, l.head[0], l.hair[0], l.back[0]].join('|')
    const cached = this.views.get(key)
    if (cached) return cached
    const view = emoteView(worn(this.assets, l), side, move)
    this.views.set(key, view)
    return view
  }
  private keep(key: string, make: () => HTMLCanvasElement) {
    let hit = this.cache.get(key)
    if (hit) return hit
    if (this.cache.size > 700) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(key, (hit = make()))
    return hit
  }
  private shoot(
    l: Look,
    shows: (w: Worn) => boolean,
    view: View,
    w: number,
    h: number,
    face: boolean,
    shirt: boolean,
    frame?: { move: Emote; time: number; key: string },
  ) {
    const { bone, root } = this.rig,
      full = face && shirt,
      made: THREE.InstancedMesh[] = []
    bone.armR.rotation.x = full && l.held[0] !== 'none' ? (itemOf('held', l.held[0])?.pole ? 1.35 : 0.6) : 0
    const held = itemOf('held', l.held[0])
    palmTurn(1, full ? (l.held[0] === 'none' ? PALM.in : PALM.carry) : 0, bone.handR.quaternion)
    palmTurn(-1, full ? (held?.both ? PALM.carry : PALM.in) : 0, bone.handL.quaternion)
    if (frame) {
      const { move, time } = frame
      const k = move === 'dance' ? 1 : Math.min(1, time / 0.27, (EMOTES[move].seconds - time) / 0.27)
      poseEmote(bone, root, move, time, time, k * k * (3 - 2 * k), 0, {
        voice: move === 'laugh' ? voiceOf(l) : undefined,
        robe: itemOf('legs', l.legs[0])?.robe,
      })
    }
    for (const p of worn(this.assets, l))
      if (shows(p)) {
        const m = new THREE.InstancedMesh(p.geometry, this.finish[p.finish], 1)
        m.setMatrixAt(0, _identity)
        m.setColorAt(0, p.color)
        m.frustumCulled = false
        bone[p.bone].add(m)
        made.push(m)
      }
    this.face.visible = face && faceShows(l)
    this.shirt.visible = shirt && shirtShows(l)
    // Consecutive preview frames change only the pose. Reuse the paint and cloth.
    if (!frame || frame.key !== this.printed) {
      this.printed = frame?.key ?? ''
      if (this.face.visible) {
        drawFaceSheet(l, false, this.faceMap.image as HTMLCanvasElement)
        this.faceMap.needsUpdate = true
      }
      if (this.shirt.visible) {
        drawShirtSheet(l, this.shirtMap.image as HTMLCanvasElement)
        this.shirtMap.needsUpdate = true
      }
      this.cape.wear(l)
    }
    if (itemOf('back', l.back[0])?.cape && (full || !face)) this.cape.pose()
    else this.cape.mesh.visible = false
    if (!frame) root.rotation.y = view.turned ? Math.PI : 0
    root.updateMatrixWorld(true)
    const cloak = this.cape.mesh
    if (frame && cloak.visible) {
      cloak.quaternion.multiplyQuaternions(root.quaternion, bone.torso.quaternion)
      cloak.position
        .fromArray(BONES.torso.at)
        .applyQuaternion(bone.torso.quaternion)
        .negate()
        .add(bone.torso.position)
        .applyQuaternion(root.quaternion)
        .add(root.position)
    } else {
      cloak.position.set(0, 0, 0)
      cloak.rotation.set(0, view.turned ? Math.PI : 0, 0)
    }
    cloak.updateMatrixWorld(true)
    if (view.on) {
      _mid.fromArray(view.on)
      _size.set(view.on[3], 0, 0)
    } else {
      _box.makeEmpty()
      for (const m of made) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
        _box.union(_part.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld))
      }
      if (this.cape.mesh.visible) _box.union(_part.setFromObject(this.cape.mesh, true))
      _box.getCenter(_mid)
      _box.getSize(_size)
      _size.set(_size.length() * (view.fill ?? 0.45), 0, 0)
    }
    const g = this.renderer,
      c = this.camera,
      { target, pixels, image } = this.target(w, h)
    c.aspect = w / h
    c.updateProjectionMatrix()
    c.position
      .copy(_mid)
      .addScaledVector(_dir.fromArray(view.from).normalize(), _size.x / Math.sin(THREE.MathUtils.degToRad(11)))
    c.lookAt(_mid)
    const before = g.getRenderTarget(),
      alpha = g.getClearAlpha(),
      tone = g.toneMapping
    g.setRenderTarget(target)
    g.setClearAlpha(0)
    g.toneMapping = THREE.NoToneMapping
    g.clear()
    g.render(this.scene, c)
    g.readRenderTargetPixels(target, 0, 0, w, h, pixels)
    g.setRenderTarget(before)
    g.setClearAlpha(alpha)
    g.toneMapping = tone
    for (const m of made) {
      m.removeFromParent()
      m.dispose()
    }
    const canvas = document.createElement('canvas'),
      dst = image.data
    canvas.width = w
    canvas.height = h
    // Colors come back already multiplied by coverage at soft edges; undo that, as canvases expect.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = ((h - 1 - y) * w + x) * 4,
          d = (y * w + x) * 4,
          a = pixels[s + 3],
          k = a ? 255 / a : 0
        dst[d] = pixels[s] * k
        dst[d + 1] = pixels[s + 1] * k
        dst[d + 2] = pixels[s + 2] * k
        dst[d + 3] = a
      }
    canvas.getContext('2d')!.putImageData(image, 0, 0)
    return canvas
  }
  private target(w: number, h: number) {
    const k = `${w}x${h}`
    let t = this.targets.get(k)
    if (!t)
      this.targets.set(
        k,
        (t = {
          target: new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace }),
          pixels: new Uint8Array(w * h * 4),
          image: new ImageData(w, h),
        }),
      )
    return t
  }
}
const _identity = new THREE.Matrix4()
