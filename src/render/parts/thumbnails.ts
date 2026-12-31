import * as THREE from 'three'
import { COLORS, extras, type PartDef } from '../../core/catalog.ts'
import type { Kit } from '../../core/kit.ts'
import { PLATE } from '../../core/units.ts'
import type { Assets } from '../assets.ts'
import { glowOf, hasField, isTinted, partMaterials, TINTS, WHITE, type MaterialSet } from './finishes.ts'
import { gather } from './ghosts.ts'

const _thumbBox = new THREE.Box3(),
  _thumbCenter = new THREE.Vector3(),
  _thumbSize = new THREE.Vector3(),
  _thumbDir = new THREE.Vector3(),
  _thumbPose = new THREE.Matrix4(),
  _thumbPart = new THREE.Box3()

/** The studio that catalog pictures are taken in. */
export function pictureLights(scene: THREE.Scene, environment: THREE.Texture) {
  scene.environment = environment
  scene.environmentIntensity = 0.48
  for (const [color, power, ...at] of [
    [0xfff6e8, 2.5, 1.5, 6, -3],
    [0xffffff, 1.5, 5, 1.5, 0],
    [0xdcebff, 0.9, -4, 1, -5],
  ]) {
    const l = new THREE.DirectionalLight(color, power)
    l.position.fromArray(at)
    scene.add(l)
  }
}

const nameOf = (d: PartDef | Kit, color: number) => ('edges' in d ? `${d.id}@${d.at}` : `${d.id}|${color}`)
/** Renders catalog pictures in the current color, and saved builds in their own. */
export class Thumbnails {
  private readonly cache = new Map<string, HTMLCanvasElement>()
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60)
  private readonly target: THREE.WebGLRenderTarget
  private readonly pixels: Uint8Array
  private readonly image: ImageData
  private readonly set: MaterialSet
  private readonly renderer: THREE.WebGLRenderer
  private readonly assets: Assets
  static readonly SIZE = 160
  /** How many pictures are kept. The oldest goes first. */
  static readonly MOST = 700
  static readonly SPIN_SIZE = 256
  private spinTarget: THREE.WebGLRenderTarget | null = null
  private readonly spinPixels = new Uint8Array(Thumbnails.SPIN_SIZE * Thumbnails.SPIN_SIZE * 4)
  private readonly spinImage = new ImageData(Thumbnails.SPIN_SIZE, Thumbnails.SPIN_SIZE)
  private spinScene = new THREE.Scene()
  private spinKey = ''
  private spinAngle = NaN
  private lastSpinTime = 0
  private spinCenter = new THREE.Vector3()
  private spinDist = 1
  private spinMeshes: THREE.InstancedMesh[] = []
  private busy = false

  constructor(renderer: THREE.WebGLRenderer, assets: Assets, environment: THREE.Texture) {
    this.renderer = renderer
    this.assets = assets
    const n = Thumbnails.SIZE
    // 160x160 downscaled to 78x78 CSS cards is already 2x supersampled; skip costly 4x MSAA resolve.
    this.target = new THREE.WebGLRenderTarget(n, n, { samples: 0, colorSpace: THREE.SRGBColorSpace })
    this.pixels = new Uint8Array(n * n * 4)
    this.image = new ImageData(n, n)
    this.set = partMaterials(assets)
    for (const m of Object.values(this.set))
      m.onBeforeCompile = (s, r) => (m.userData.edit as (s: unknown, r: unknown) => void)(s, r)
    pictureLights(this.scene, environment)
    pictureLights(this.spinScene, environment)
  }

  private buildMeshes(d: PartDef | Kit, color: number, into: THREE.Scene) {
    _thumbBox.makeEmpty()
    const meshes: THREE.InstancedMesh[] = []
    if ('edges' in d) {
      for (const g of gather(this.assets, { ...d, parts: d.parts.filter(p => p.def !== 'jack') }, 0)) {
        const mesh = new THREE.InstancedMesh(
          g.geometry,
          this.set[g.material as keyof MaterialSet] ?? this.set.plastic,
          g.at.length,
        )
        if (!g.geometry.boundingBox) g.geometry.computeBoundingBox()
        g.at.forEach((m, i) => {
          mesh.setMatrixAt(i, m)
          mesh.setColorAt(
            i,
            isTinted(g.material)
              ? TINTS[g.colors[i]]
              : g.material === 'glow' || g.material === 'field'
                ? g.light
                : WHITE,
          )
          _thumbBox.union(_thumbPart.copy(g.geometry.boundingBox!).applyMatrix4(m))
        })
        meshes.push(mesh)
        into.add(mesh)
      }
      _thumbBox.getCenter(_thumbCenter)
      const size = _thumbBox.getSize(_thumbSize)
      return { meshes, r: Math.max(size.length() * 0.44, Math.max(size.x, size.y, size.z) * 0.53) }
    }
    for (let l = 0; l < d.links + extras(d); l++)
      for (const p of this.assets.parts.get(`${d.id}#${l}@0`) ?? []) {
        // Balloons are pictured up, on a short rope.
        _thumbPose.makeTranslation(0, l ? d.h * PLATE + (l === 1 && d.lift ? 0.4 : 0) : 0, 0)
        if (l === 2 && d.lift) _thumbPose.scale(_thumbSize.set(1, 0.4, 1))
        if (!d.lift || d.gravity) _thumbPose.identity()
        const name =
            p.material === 'plastic' && COLORS[color].clear
              ? 'clear'
              : hasField(d) && p.material === 'glow'
                ? 'field'
                : p.material,
          m = this.set[name] ?? this.set.plastic
        const mesh = new THREE.InstancedMesh(p.geometry, m, 1)
        mesh.setMatrixAt(0, _thumbPose)
        mesh.setColorAt(0, isTinted(name) ? TINTS[color] : name === 'glow' || name === 'field' ? glowOf(d) : WHITE)
        if (!p.geometry.boundingBox) p.geometry.computeBoundingBox()
        _thumbBox.union(_thumbPart.copy(p.geometry.boundingBox!).applyMatrix4(_thumbPose))
        meshes.push(mesh)
        into.add(mesh)
      }
    _thumbBox.getCenter(_thumbCenter)
    const r = _thumbBox.getSize(_thumbSize).length() * 0.5
    return { meshes, r }
  }

  /** A long wing or bridge can put the camera beyond the normal far plane. */
  private aim(center: THREE.Vector3, distance: number) {
    this.camera.position.copy(center).addScaledVector(_thumbDir, distance)
    this.camera.lookAt(center)
    const far = Math.max(60, distance * 1.4)
    if (far === this.camera.far) return
    this.camera.far = far
    this.camera.updateProjectionMatrix()
  }

  private draw(scene: THREE.Scene, target: THREE.WebGLRenderTarget) {
    const g = this.renderer,
      before = g.getRenderTarget(),
      alpha = g.getClearAlpha(),
      tone = g.toneMapping,
      exposure = g.toneMappingExposure
    g.setRenderTarget(target)
    g.setClearAlpha(0)
    g.toneMapping = THREE.NoToneMapping
    g.clear()
    g.render(scene, this.camera)
    g.setRenderTarget(before)
    g.setClearAlpha(alpha)
    g.toneMapping = tone
    g.toneMappingExposure = exposure
  }

  private copy(pixels: Uint8Array, n: number, image: ImageData, canvas: HTMLCanvasElement) {
    const stride = n * 4,
      dst = image.data
    for (let y = 0; y < n; y++) dst.set(pixels.subarray((n - 1 - y) * stride, (n - y) * stride), y * stride)
    canvas.getContext('2d')!.putImageData(image, 0, 0)
  }

  /** Draws the piece turned to `angle`, reusing posed meshes and pixel buffers at 30 Hz. */
  spin(d: PartDef | Kit, color: number, angle: number, canvas: HTMLCanvasElement) {
    const key = nameOf(d, color),
      now = performance.now()
    const changed = key !== this.spinKey
    if (!changed && (Math.abs(angle - this.spinAngle) < 0.004 || now - this.lastSpinTime < 32)) return
    if (this.busy) return
    if (changed) {
      for (const m of this.spinMeshes) {
        this.spinScene.remove(m)
        m.dispose()
      }
      const { meshes, r } = this.buildMeshes(d, color, this.spinScene)
      this.spinMeshes = meshes
      this.spinCenter.copy(_thumbCenter)
      this.spinDist = r / Math.sin(0.19)
      this.spinKey = key
    }
    this.spinAngle = angle
    this.lastSpinTime = now
    const n = Thumbnails.SPIN_SIZE
    // Open on the pin side for single mounts, looking up at the spring and steering gear.
    if ('axle' in d && d.axle?.springs === 1) _thumbDir.set(Math.sin(angle), -0.62, Math.cos(angle))
    else if ('axle' in d && d.axle?.springs) _thumbDir.set(-Math.sin(angle), -0.44, Math.cos(angle))
    else _thumbDir.set(Math.sin(angle), 0.62, -Math.cos(angle))
    _thumbDir.normalize()
    this.aim(this.spinCenter, this.spinDist)
    // 256x256 downscaled into a 184x184 CSS box is already 1.4x supersampled; skip costly 4x MSAA resolve.
    this.spinTarget ??= new THREE.WebGLRenderTarget(n, n, { samples: 0, colorSpace: THREE.SRGBColorSpace })
    this.draw(this.spinScene, this.spinTarget)
    this.busy = true
    this.renderer
      .readRenderTargetPixelsAsync(this.spinTarget, 0, 0, n, n, this.spinPixels)
      .then(
        () => {
          if (canvas.width !== n) canvas.width = canvas.height = n
          this.copy(this.spinPixels, n, this.spinImage, canvas)
        },
        () => {},
      )
      .finally(() => {
        this.busy = false
      })
  }

  /** Standalone assemblies can share the studio, its lights and its cache with catalog parts. */
  assembly(
    name: string,
    build: (assets: Assets, paint: MaterialSet) => THREE.Group,
    direction: [number, number, number],
  ) {
    const id = 'assembly:' + name,
      hit = this.cache.get(id)
    if (hit) return hit
    const group = build(this.assets, this.set)
    const box = new THREE.Box3().setFromObject(group, true)
    box.getCenter(_thumbCenter)
    _thumbDir.set(...direction).normalize()
    this.aim(_thumbCenter, (box.getSize(_thumbSize).length() * 0.5) / Math.sin(0.223))
    this.scene.add(group)
    try {
      this.draw(this.scene, this.target)
      return this.read(id)
    } finally {
      this.scene.remove(group)
      group.traverse(child => {
        if (child instanceof THREE.InstancedMesh) child.dispose()
        else if (child instanceof THREE.Mesh) child.material.dispose()
      })
    }
  }

  get(d: PartDef | Kit, color: number) {
    const id = nameOf(d, color),
      hit = this.cache.get(id)
    if (hit) return hit
    const { meshes, r } = this.buildMeshes(d, color, this.scene)
    if ('wheel' in d && d.wheel) _thumbDir.set(1, 0.35, -0.55)
    else if ('axle' in d && d.axle?.springs === 1) _thumbDir.set(0.65, -0.78, 1)
    else if ('axle' in d && d.axle?.springs) _thumbDir.set(0.62, -0.47, 1)
    else _thumbDir.set(0.75, 0.72, -1)
    _thumbDir.normalize()
    this.aim(_thumbCenter, r / Math.sin(0.215))
    this.draw(this.scene, this.target)
    for (const m of meshes) {
      this.scene.remove(m)
      m.dispose()
    }
    return this.read(id)
  }

  private read(id: string) {
    const n = Thumbnails.SIZE
    this.renderer.readRenderTargetPixels(this.target, 0, 0, n, n, this.pixels)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = n
    this.copy(this.pixels, n, this.image, canvas)
    if (this.cache.size >= Thumbnails.MOST) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(id, canvas)
    return canvas
  }
}
