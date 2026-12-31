import { N8AOPostPass } from 'n8ao'
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing'
import * as THREE from 'three'
import { CSM } from 'three/addons/csm/CSM.js'
import { dazzle } from './alive.ts'
import { grain } from './rock.ts'
import type { Assets } from './assets.ts'
import type { BakedAir } from './baked.ts'
import { installAir } from './baked/shader.ts'
import { applyPatch, installHaze } from './shaders.ts'
import { SKY, SUN, SUN_TINT } from './sunlight.ts'
import { holds, steady, type Surface } from './surface.ts'

/** Keep the backdrop, the diffuse sky and the reflections independent. Texture.clone shares its image. */
function skyCopy(sky: THREE.DataTexture, data: Uint16Array) {
  const t = new THREE.DataTexture(data, sky.image.width, sky.image.height, THREE.RGBAFormat, THREE.HalfFloatType)
  t.mapping = sky.mapping
  t.minFilter = sky.minFilter
  t.magFilter = sky.magFilter
  t.flipY = sky.flipY
  t.colorSpace = sky.colorSpace
  t.needsUpdate = true
  return t
}

/** Broken strips of soft light catch bevels and chrome as they turn, without drawing lamps in the sky. */
function reflections(pmrem: THREE.PMREMGenerator, sky: THREE.DataTexture, into: THREE.WebGLCubeRenderTarget | null) {
  const { width: w, height: h } = sky.image,
    data = (sky.image.data as Uint16Array).slice()
  const { toHalfFloat, fromHalfFloat } = THREE.DataUtils
  for (let x = 0; x < w; x++) {
    const a = (2 * Math.PI * x) / w,
      curve = 0.08 * Math.cos(a),
      bank = Math.cos(4 * a - 0.9) > -0.3,
      high = Math.cos(3 * a + 1) > 0.69,
      low = Math.cos(5 * a + 0.9) > 0.76
    for (let y = 0; y < h; y++) {
      const v = y / h,
        band = v + curve
      let fill = 0
      if (bank && Math.abs(band - 0.62) < 0.022) fill = 7.2
      if (bank && Math.abs(band - 0.57) < 0.008) fill = 3.6
      if (high && v > 0.71 && v < 0.84) fill = 3.75
      if (low && v > 0.39 && v < 0.48) fill = 0.8
      const bounce = v < 0.48 ? 0.88 : v < 0.545 ? 0.34 : 0.83
      for (let i = (y * w + x) * 4, j = i + 3; i < j; i++) data[i] = toHalfFloat(bounce * fromHalfFloat(data[i]) + fill)
    }
  }
  const image = skyCopy(sky, data),
    result = pmrem.fromEquirectangular(image, into)
  image.dispose()
  return result
}

interface SkyLight {
  diffuse: THREE.WebGLCubeRenderTarget
  shine: THREE.WebGLCubeRenderTarget
}
/** The light of the sky and what shines in things, drawn `into` the same textures if there are some already. */
function skyLight(r: THREE.WebGLRenderer, sky: THREE.DataTexture, into?: SkyLight): SkyLight {
  const pmrem = new THREE.PMREMGenerator(r),
    diffuse = pmrem.fromEquirectangular(sky, into?.diffuse ?? null),
    shine = reflections(pmrem, sky, into?.shine ?? null)
  pmrem.dispose()
  sky.dispose()
  return { diffuse, shine }
}

/** The rendered sky includes bounce ground below the horizon. That is right for lighting, but what you see there is haze. */
function seaLevelSky(sky: THREE.DataTexture) {
  const { width: w, height: h } = sky.image,
    src = sky.image.data as Uint16Array,
    data = src.slice(),
    n = src.length / (w * h)
  const up = src[(w >> 1) * n + 1],
    down = src[((h - 1) * w + (w >> 1)) * n + 1],
    flip = down > up // which end of the data is the zenith
  const row = (j: number) => (flip ? h - 1 - j : j),
    line = row((h >> 1) - 3)
  for (let j = (h >> 1) - 2; j < h; j++) data.copyWithin(row(j) * w * n, line * w * n, (line + 1) * w * n)
  return skyCopy(sky, data)
}

export type Quality = 'high' | 'medium' | 'low'

/** As near as the camera sees, in meters, unless a view cuts away what is in front of it. */
const NEAR = 0.08

/** The exposure in the open. Deep in a baked landmark the eye opens to `DEEP` times that. */
const OPEN = 0.92,
  DEEP = 1.3
/** How strong the shade in creases is that is found from the picture. Baked light has the broad part of it already. */
const CREASE = 2.95,
  CREASE_DEEP = 1.5
/** How bright something must be to glow. */
const GLOW = 1.5

/** Renderer, sun, shadows and the post-processing chain. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(58, 1, NEAR, 4200)
  readonly environment: THREE.Texture
  readonly csm: CSM
  private readonly composer: EffectComposer
  private readonly ao: N8AOPostPass
  private readonly fxHigh: EffectPass
  private readonly bloom: BloomEffect
  /** Light baked beforehand round some landmark, in a world that has any. Set it before `adopt`. */
  air?: BakedAir
  private readonly fxLow: EffectPass
  /** The stadium keeps a live room even if the original drawing surface never comes back. */
  private spare?: THREE.WebGLRenderer
  pixelLimit = Infinity
  private retryAt = 0
  private losses = 0
  private readonly relight: (r: THREE.WebGLRenderer) => void
  get canvas() {
    return (this.spare ?? this.renderer).domElement
  }
  get interrupted() {
    return this.retryAt > 0 && !this.spare
  }
  /** What draws the world by itself, without the chain of effects after it. */
  private get direct() {
    return this.spare ?? (this.light ? this.renderer : undefined)
  }
  private scale = 1
  private slow = 0
  private fast = 0
  private quality: Quality = 'high'
  /** How finely it is drawn, for bug reports. */
  get detail() {
    if (this.spare) return 'backup graphics'
    if (this.interrupted) return 'graphics interrupted'
    if (this.light) return 'lighter graphics'
    const resets = this.losses ? `, graphics resets: ${this.losses}` : ''
    return `${this.quality}, ${Math.round(this.scale * 100)}%${resets}`
  }
  /** Seconds a frame lately, the same before resolution was first given up, and whether giving it up was no use. */
  private pace = 1 / 60
  private before = 1 / 60
  private held = false
  /** Draws nothing nearer to the camera than this. */
  cut(near = NEAR) {
    const c = this.camera
    if (Math.abs(c.near - near) < 0.05) return
    c.near = near
    c.updateProjectionMatrix()
    this.csm.updateFrustums()
  }
  /** Whether the device gave only the lighter kind of surface. The world is then drawn straight on it, as on the spare one. */
  private readonly light: boolean
  constructor({ renderer, light: lighter }: Surface, assets: Assets) {
    installHaze(assets.sun)
    installAir()
    const r = (this.renderer = renderer),
      canvas = r.domElement
    this.light = lighter
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.toneMapping = THREE.NoToneMapping
    r.info.autoReset = false
    const light = skyLight(r, assets.sky),
      diffuse = light.diffuse.texture
    this.environment = light.shine.texture
    // These two textures were drawn only on the graphics card. Keep their identities for existing materials.
    this.relight = renderer => skyLight(renderer, assets.sky, light)
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault()
      this.losses++
      this.retryAt = performance.now() + 1500
    })
    canvas.addEventListener('webglcontextrestored', () => {
      const back = holds(r.getContext(), () => {
        this.releaseSpare()
        this.retryAt = 0
        this.relight(r)
        this.shadeCreases()
        this.resize()
      })
      // Lost again meanwhile: it stays interrupted, until the next time or `recover`.
      if (!back) this.retryAt = performance.now() + 1500
    })
    const s = this.scene
    s.background = seaLevelSky(assets.sky)
    s.backgroundIntensity = 0.53
    s.environment = diffuse
    s.environmentIntensity = SKY
    s.fog = new THREE.FogExp2(assets.horizon.clone().multiplyScalar(0.47), assets.haze * 1.48)
    this.csm = new CSM({
      camera: this.camera,
      parent: s,
      cascades: 3,
      maxFar: 150,
      mode: 'custom',
      shadowMapSize: 2048,
      lightDirection: assets.sun.clone().negate(),
      lightIntensity: SUN,
      lightMargin: 120,
      lightFar: 700,
      shadowBias: -0.00006,
      customSplitsCallback: (_n: number, _near: number, _far: number, out: number[]) => {
        out.push(0.1, 0.34, 1)
      },
    })
    this.csm.fade = true
    this.camera.layers.enable(4)
    for (const [i, l] of this.csm.lights.entries()) {
      l.color.set(assets.light).multiply(new THREE.Color(SUN_TINT))
      l.shadow.normalBias = [0.012, 0.03, 0.09][i]
      l.shadow.radius = 1.6
      // Layer 0: parts/figure; layers 1..3: distance-banded LOD1 scenery shadow batches;
      // layer 4: detailed terrain chunks (Cascades 0-1); layer 5: coarse terrain shadow proxy (Cascade 2).
      for (let band = 1; band <= i + 1; band++) l.shadow.camera.layers.enable(band)
      l.shadow.camera.layers.enable(i < 2 ? 4 : 5)
    }
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 })
    this.composer.addPass(new RenderPass(s, this.camera))
    this.ao = new N8AOPostPass(s, this.camera, 1, 1)
    Object.assign(this.ao.configuration, {
      aoRadius: 0.62,
      distanceFalloff: 0.6,
      intensity: CREASE,
      gammaCorrection: false,
      halfRes: true,
      depthAwareUpsampling: true,
    })
    this.ao.configuration.color = new THREE.Color(0.02, 0.025, 0.05)
    this.ao.setQualityMode('Medium')
    this.composer.addPass(this.ao)
    const bloom = (this.bloom = new BloomEffect({
      intensity: 0.37,
      luminanceThreshold: GLOW,
      luminanceSmoothing: 0.6,
      mipmapBlur: true,
      radius: 0.72,
    }))
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    const hue = new HueSaturationEffect({ saturation: 0.04 })
    const vig = new VignetteEffect({ offset: 0.32, darkness: 0.42 })
    this.fxHigh = new EffectPass(this.camera, bloom, tone, hue, vig)
    this.fxLow = new EffectPass(
      this.camera,
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      new HueSaturationEffect({ saturation: 0.04 }),
      new VignetteEffect({ offset: 0.32, darkness: 0.42 }),
    )
    this.fxLow.enabled = false
    this.composer.addPass(this.fxHigh)
    this.composer.addPass(this.fxLow)
    this.composer.addPass(new EffectPass(this.camera, new SMAAEffect()))
    r.toneMappingExposure = OPEN
    if (lighter) {
      r.toneMapping = THREE.ACESFilmicToneMapping
      // The composer has turned this off, for it clears its own.
      r.autoClear = true
    }
    addEventListener('resize', () => this.resize())
    this.resize()
  }
  /** Most losses are brief. If the browser leaves the canvas lost, draw the same scene
   * directly on a lighter surface until it returns. Keep the clock and connection alive. */
  recover() {
    if (!this.interrupted || performance.now() < this.retryAt || document.hidden || innerWidth < 2 || innerHeight < 2)
      return
    this.retryAt = performance.now() + 5000
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { alpha: false, antialias: false })
    if (!context || context.isContextLost()) return
    const reversedDepthBuffer =
      this.renderer.capabilities.reversedDepthBuffer && !!context.getExtension('EXT_clip_control')
    let made: THREE.WebGLRenderer | undefined
    const there = holds(context, () => {
      made = steady(canvas, context, { context, reversedDepthBuffer })
      made.toneMapping = THREE.ACESFilmicToneMapping
      made.toneMappingExposure = OPEN
      this.relight(made)
    })
    // It may be taken away as well, meanwhile. The next try is in a few seconds.
    if (!there || !made) return
    const r = (this.spare = made)
    this.resize()
    canvas.className = 'backup-view'
    this.renderer.domElement.after(canvas)
    canvas.addEventListener('webglcontextlost', () => {
      if (this.spare !== r) return
      this.releaseSpare()
      this.retryAt = performance.now() + 5000
    })
  }
  private releaseSpare() {
    if (!this.spare) return
    this.spare.domElement.remove()
    this.spare.dispose()
    this.spare = undefined
  }
  adopt(materials: Iterable<THREE.Material>) {
    for (const m of materials) {
      if (m instanceof THREE.MeshStandardMaterial) this.csm.setupMaterial(m)
      if (m instanceof THREE.MeshPhysicalMaterial && !['nature', 'stone', 'cloth', 'water'].includes(m.name)) {
        m.envMap = this.environment
        m.envMapIntensity = 0.71
      }
      applyPatch(m)
      this.air?.join(m)
    }
  }
  /** Forgets the materials of somebody who has left. The shadows would otherwise hold on to them for good. */
  release(materials: Iterable<THREE.Material>) {
    for (const m of materials) this.csm.shaders.delete(m)
  }
  /** `touch` says that it is a phone or a tablet, which goes without the finest things whatever its quality. */
  setQuality(wanted: Quality, touch = false) {
    const q = (this.quality = this.light ? 'low' : wanted)
    grain(q !== 'low' && !touch)
    this.scale = 1
    this.held = false
    this.shadeCreases()
    if (q === 'high') this.ao.setQualityMode('Medium')
    else if (q === 'medium') this.ao.setQualityMode('Performance')
    this.fxHigh.enabled = q !== 'low'
    this.fxLow.enabled = q === 'low'
    // The shadows move by whole dots of the coarsest map, or their edges crawl as you walk.
    this.csm.shadowMapSize = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512
    for (const [i, l] of this.csm.lights.entries()) {
      const size = q === 'high' ? 2048 : q === 'medium' ? 1024 : i === 2 ? 512 : 1024
      if (i === 2) {
        if (q === 'low') l.shadow.camera.layers.disable(3)
        else l.shadow.camera.layers.enable(3)
      }
      l.shadow.mapSize.setScalar(size)
      l.shadow.map?.dispose()
      l.shadow.map = null
    }
    this.resize()
  }
  /** It works in pictures of a kind that a few phones cannot draw into. A lost graphics card says that it cannot either. */
  private shadeCreases() {
    this.ao.enabled = this.quality !== 'low' && this.renderer.extensions.has('EXT_color_buffer_float')
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    // A hidden or minimized viewport can briefly have no drawable area.
    // Keep the last complete set of targets and a usable camera projection.
    if (w < 2 || h < 2) return
    if (this.interrupted) return
    const direct = this.direct
    if (direct) {
      direct.setPixelRatio(Math.min(1, Math.sqrt((1600 * 900) / (w * h))))
      direct.setSize(w, h, false)
    } else {
      const density = this.quality === 'high' ? 1.6 : this.quality === 'medium' ? 1.2 : 0.85
      this.renderer.setPixelRatio(
        Math.min(devicePixelRatio, density, Math.sqrt(this.pixelLimit / (w * h))) * this.scale,
      )
      this.composer.setSize(w, h)
    }
    // A replacement device may provide a different depth convention.
    const reversed = (this.spare ?? this.renderer).capabilities.reversedDepthBuffer
    if (this.camera.reversedDepth !== reversed) {
      Object.assign(this.camera, { _reversedDepth: reversed })
      Object.assign(this.csm.mainFrustum, { zNear: reversed ? 1 : -1, zFar: reversed ? 0 : 1 })
    }
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.csm.updateFrustums()
  }
  /** Compiles any newly visible or transparent materials against the composer's real render target. */
  compile() {
    const r = this.renderer,
      before = r.getRenderTarget()
    r.setRenderTarget(this.light ? null : this.composer.inputBuffer)
    r.compile(this.scene, this.camera)
    r.setRenderTarget(before)
  }
  /** Diffuse work lights soften the sun while inspecting the studs up close. */
  workLight(on: boolean) {
    this.scene.environmentIntensity = on ? 0.92 : SKY
    for (const light of this.csm.lights) {
      light.shadow.intensity = on ? 0.29 : 1
      light.shadow.radius = on ? 3.1 : 1.6
    }
  }
  /** Lets the eye get used to the dark inside, and to the light again outside. */
  private see(air: BakedAir, dt: number) {
    air.update(this.camera.position, dt)
    const { lerp } = THREE.MathUtils,
      opened = lerp(1, DEEP, air.dim)
    this.renderer.toneMappingExposure = OPEN * opened
    this.ao.configuration.intensity = lerp(CREASE, CREASE_DEEP, air.dim)
    this.bloom.luminanceMaterial.threshold = GLOW / opened
    dazzle(opened)
  }
  render(dt: number) {
    if (this.interrupted) return
    const direct = this.direct
    if (direct) {
      direct.info.reset()
      this.camera.updateMatrixWorld()
      if (this.light && this.air) this.see(this.air, dt)
      this.csm.update()
      direct.render(this.scene, this.camera)
      return
    }
    // Trade resolution for smoothness when the machine is struggling, and win it back when it is not.
    if (dt > 1 / 45) {
      this.slow++
      this.fast = 0
    } else if (dt < 1 / 57) {
      this.fast++
      this.slow = Math.max(0, this.slow - 1)
    }
    this.pace += (Math.min(dt, 0.1) - this.pace) * 0.05
    if (this.slow > 50 && this.scale === 1) this.before = this.pace
    if (this.slow > 50 && this.scale <= 0.61 && !this.held && this.pace > this.before * 0.9) {
      // Fewer pixels made no odds, so something else sets the pace: a phone saving its battery stops at 30 a second. Be sharp instead.
      this.held = true
      this.scale = 1
      this.slow = this.fast = 0
      this.resize()
    } else if (this.slow > 50 && this.scale > 0.61 && !this.held) {
      this.scale -= 0.1
      this.slow = this.fast = 0
      this.resize()
    } else if (this.fast > 900 && this.scale < 1) {
      this.scale += 0.1
      this.fast = 0
      this.resize()
    }
    this.renderer.info.reset()
    this.camera.updateMatrixWorld()
    if (this.air) this.see(this.air, dt)
    this.csm.update()
    this.composer.render(dt)
  }
}
