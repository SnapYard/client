import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Kit } from '../core/kit.ts'
import type { Assets } from './assets.ts'
import { partMaterials, type MaterialSet } from './parts/finishes.ts'
import { applyPatch } from './shaders.ts'
import { finish } from './showroom/finish.ts'
import { Exhibit, ShowroomStage } from './showroom/exhibit.ts'

const target = (w: number, h: number, samples: number) =>
  new THREE.WebGLRenderTarget(w, h, { samples, colorSpace: THREE.SRGBColorSpace })
const up = new THREE.Vector3(0, 1, 0)
const clamp = THREE.MathUtils.clamp

function margins(w: number, h: number, photo: boolean) {
  if (photo) return { x: 0.5, y: 0.5, w: 0.89, h: 0.83 }
  if ((w < 740 && h > w) || w / h < 0.95) return { x: 0.5, y: 0.31, w: 0.93, h: 0.38 }
  return { x: 0.651, y: 0.455, w: 0.611, h: 0.653 }
}

/** A separate scene on the game's existing context. Only render it on a change, even on a high refresh rate screen. */
export class Studio {
  private readonly renderer: THREE.WebGLRenderer
  private readonly stage: ShowroomStage
  private readonly assets: Assets
  private readonly paint: MaterialSet
  private readonly camera = new THREE.PerspectiveCamera(33)
  private readonly image = target(1, 1, 4)
  private readonly flat = finish(this.image)
  private readonly screen = new FullScreenQuad(this.flat)
  private item: Exhibit | null = null
  private yaw = 0
  private elevation = 0
  private zoom = 1
  private focus = new THREE.Vector3()
  private dirty = true
  photo = false
  private previousPhoto = false
  constructor(renderer: THREE.WebGLRenderer, assets: Assets, environment: THREE.Texture) {
    this.renderer = renderer
    this.assets = assets
    this.stage = new ShowroomStage(environment)
    this.paint = partMaterials(assets)
    for (const m of Object.values(this.paint)) applyPatch(m)
  }
  display(kit: Kit) {
    if (this.item?.kit.parts !== kit.parts) {
      const next = new Exhibit(this.assets, this.stage, this.paint, kit)
      this.item?.dispose()
      this.item = next
    }
    this.preset(0)
    return this.item.room
  }
  preset(i: number) {
    const b = this.item
    if (!b) return
    this.yaw = [b.room >= 2 ? -0.51 : -0.69, -0.42, -1.04][i]
    this.elevation = [b.room === 2 ? 0.11 : b.room === 3 ? 0.184 : 0.257, 0.193, 0.151][i]
    this.zoom = [1, 1.57, 2.31][i]
    this.focus.copy([b.pivot, b.body, b.detail][i])
    this.dirty = true
  }
  orbit(dx: number, dy: number, factor = 1) {
    this.yaw += dx
    this.elevation = clamp(this.elevation + dy, 0.025, 1.48)
    this.zoom = clamp(this.zoom * factor, 0.69, 4.8)
    this.dirty = true
  }
  private aim(b: Exhibit, width: number, height: number, photo: boolean) {
    const camera = this.camera,
      yaw = this.yaw,
      ang = this.elevation
    const box = margins(width, height, photo)
    const x = Math.sin(yaw),
      z = Math.cos(yaw),
      s = Math.sin(ang),
      c = Math.cos(ang)
    const slope = Math.tan((camera.fov * Math.PI) / 360),
      maxX = ((slope * width) / height) * box.w,
      maxY = slope * box.h
    let distance = 0
    for (const p of b.points) {
      const side = z * p.x + x * p.z,
        behind = -x * p.x + z * p.z,
        y = p.y - b.pivot.y
      distance = Math.max(
        distance,
        s * y - c * behind + Math.max(Math.abs(side) / maxX, Math.abs(y * c + behind * s) / maxY),
      )
    }
    // Off-center details like a long wing or a tall mast can waste half the frame.
    // Balance the projected extents, then tighten the fit without cropping a single part.
    if (this.focus.equals(b.pivot)) {
      let left = Infinity,
        right = -Infinity,
        top = -Infinity,
        bottom = Infinity
      for (const p of b.points) {
        const side = z * p.x + x * p.z,
          behind = -x * p.x + z * p.z,
          y = p.y - b.pivot.y
        const depth = distance - s * y + c * behind
        const px = side / depth,
          py = (y * c + behind * s) / depth
        left = Math.min(left, px)
        right = Math.max(right, px)
        top = Math.max(top, py)
        bottom = Math.min(bottom, py)
      }
      const cx = (left + right) / 2,
        cy = (top + bottom) / 2
      const kx = ((cx / maxX) * box.w) / 2,
        ky = ((cy / maxY) * box.h) / 2
      box.x += kx
      box.y += ky
      distance = 0
      for (const p of b.points) {
        const side = z * p.x + x * p.z,
          behind = -x * p.x + z * p.z,
          y = p.y - b.pivot.y,
          h = y * c + behind * s
        distance = Math.max(
          distance,
          s * y -
            c * behind +
            Math.max(Math.abs(side) / (maxX + Math.sign(side) * cx), Math.abs(h) / (maxY + Math.sign(h) * cy)),
        )
      }
    }
    b.model.rotation.y = this.yaw
    const look = this.focus.clone().applyAxisAngle(up, this.yaw)
    camera.position
      .set(0, s, -c)
      .multiplyScalar(distance / this.zoom)
      .add(look)
    camera.lookAt(look)
    camera.near = distance * 0.0008
    camera.far = Math.max(100, distance * 36)
    camera.setViewOffset(width, height, (0.5 - box.x) * width, (0.5 - box.y) * height, width, height)
  }
  private render(into: THREE.WebGLRenderTarget | null, photo: boolean) {
    const b = this.item,
      r = this.renderer
    if (!b) return
    this.aim(b, this.image.width, this.image.height, photo)
    this.flat.uniforms.clip.value.set(this.camera.near, this.camera.far)
    const before = r.getRenderTarget()
    try {
      r.setRenderTarget(this.image)
      r.render(b.scene, this.camera)
      r.setRenderTarget(into)
      this.screen.render(r)
    } finally {
      r.setRenderTarget(before)
    }
  }
  draw() {
    const r = this.renderer
    const w = r.domElement.clientWidth,
      h = r.domElement.clientHeight
    if (!w || !h || !this.item) return
    const scale = Math.min(devicePixelRatio, 2, 2160 / Math.max(w, h))
    const width = Math.round(w * scale),
      height = Math.round(h * scale)
    if (!this.dirty && this.previousPhoto === this.photo && width === this.image.width && height === this.image.height)
      return
    this.image.setSize(width, height)
    this.render(null, this.photo)
    this.previousPhoto = this.photo
    this.dirty = false
  }
  /** Render the same crop without changing the player's resolution or drawing a single menu button. */
  capture() {
    const r = this.renderer,
      w = r.domElement.clientWidth,
      h = r.domElement.clientHeight
    const scale = Math.min(2560, r.capabilities.maxTextureSize) / Math.max(w, h)
    const width = Math.round(w * scale),
      height = Math.round(h * scale)
    const print = target(width, height, 0)
    const pixels = new Uint8Array(width * height * 4)
    try {
      this.image.setSize(width, height)
      this.render(print, true)
      r.readRenderTargetPixels(print, 0, 0, width, height, pixels)
    } finally {
      print.dispose()
    }
    const image = new ImageData(width, height)
    const stride = width * 4
    for (let y = 0; y < height; y++)
      image.data.set(pixels.subarray(y * stride, (y + 1) * stride), (height - 1 - y) * stride)
    return image
  }
  dispose() {
    this.item?.dispose()
    this.item = null
    this.stage.dispose()
    this.image.dispose()
    this.flat.dispose()
    this.screen.dispose()
    for (const m of Object.values(this.paint)) m.dispose()
  }
}
