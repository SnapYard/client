import * as THREE from 'three'
import type { BakedLight } from '../core/models.ts'
import type { Site } from '../core/terrain/sites.ts'
import { fetchKept, forgetKept } from '../kept-store.ts'
import {
  decodeAir,
  decodeSurface,
  isLight,
  openAt,
  type AirDecoded,
  type AirHead,
  type SurfaceDecoded,
} from './baked/decode.ts'
import type { DecodeAsk, DecodeReply } from './baked/worker.ts'
import { time } from './fire.ts'
import type { Some } from './loading.ts'
import { weather } from './rock.ts'
import { patch, plastic } from './shaders.ts'

/**
 * Light that was worked out beforehand for a landmark (blender/bake.py): on its surfaces, and in the air around it for
 * everything that moves or is built there. Direct sun is not in it, and is drawn live as everywhere.
 */
export interface BakedFiles {
  light: BakedLight
  /** For each model the landmark is made of, the light on its big faces and at the points of its ornament. */
  of: Map<string, { map: Lit; points: Lit }>
  air: THREE.Data3DTexture
  /** How much of the air's light is the fires'. */
  fire: THREE.Data3DTexture
  head: AirHead
  /** How much sky each cell of the air sees. */
  sky: Float32Array
}
/** Light, and beside it where the sun can fall and how much of the light is the fires'. */
interface Lit {
  light: THREE.DataTexture
  extra: THREE.DataTexture
}

function brightness(data: Uint32Array, w: number, h: number) {
  const t = new THREE.DataTexture(data as unknown as Uint8Array, w, h, THREE.RGBFormat, THREE.UnsignedInt5999Type)
  t.needsUpdate = true
  return t
}
function pairs(data: Uint8Array, w: number, h: number) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGFormat)
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/**
 * Runs a single decode task on a short-lived worker when available, falling back to inline decoding otherwise. The files
 * are copied to the worker and not handed over, so that when it cannot start, or dies, the work can still be done here.
 */
function runInWorker<T>(ask: DecodeAsk, fallback: () => Promise<T>): Promise<T> {
  if (typeof Worker === 'undefined') return fallback()
  return new Promise<T>((resolve, reject) => {
    let w: Worker
    try {
      w = new Worker(new URL('./baked/worker.ts', import.meta.url), { type: 'module' })
    } catch {
      void fallback().then(resolve, reject)
      return
    }
    const finish = () => {
      w.onmessage = w.onerror = null
      w.terminate()
    }
    w.onmessage = ({ data }: MessageEvent<DecodeReply>) => {
      finish()
      if ('error' in data) reject(new Error(data.error))
      else if ('surface' in data) resolve(data.surface as T)
      else resolve(data.air as T)
    }
    w.onerror = () => {
      finish()
      void fallback().then(resolve, reject)
    }
    w.postMessage(ask)
  })
}

/** The bytes of a file of light. Anything else is not kept. */
const lightFile = (file: ArrayBuffer) => {
  if (!isLight(file)) throw new Error('Not a file of light')
  return file
}

/** Fetches the light of a landmark. With `half` its pictures are half the size each way: for phones and low quality. Each file goes `through` whoever counts the loading and asks again for what did not come. */
export async function loadBaked(
  light: BakedLight,
  half: boolean,
  through: <T>(get: (some?: (e: Some) => void) => Promise<T>) => Promise<T> = get => get(),
): Promise<BakedFiles> {
  const get = (name: string) => through(some => fetchKept(`${name}.light`, lightFile, some))
  /** Fetches files and decodes them together. If they cannot be decoded, what the store has of them is deleted, and they are fetched once more. */
  const decoded = async <T>(names: string[], decode: (...files: ArrayBuffer[]) => Promise<T>) => {
    const files = await Promise.all(names.map(get))
    try {
      return await decode(...files)
    } catch (e) {
      const had = await Promise.all(names.map(n => forgetKept(`${n}.light`)))
      if (!had.some(Boolean)) throw e
      return decode(...(await Promise.all(names.map(get))))
    }
  }
  let seq = 0
  const air_ = decoded([light.air], file =>
      runInWorker<AirDecoded>({ id: ++seq, kind: 'air', file }, () => decodeAir(file)),
    ),
    models = light.of.map(async ({ site, map, points: dots }) => {
      const surface = await decoded([map[half ? 1 : 0], dots], (mBuf, pBuf) =>
          runInWorker<SurfaceDecoded>({ id: ++seq, kind: 'surface', map: mBuf, points: pBuf }, () =>
            decodeSurface(mBuf, pBuf),
          ),
        ),
        { light: all, extra, pointsLight, pointsExtra, pointsSize } = surface,
        big = brightness(all[0].data, all[0].width, all[0].height),
        more = pairs(extra, all[1].width, all[1].height)
      big.mipmaps = all as unknown as ImageData[]
      big.generateMipmaps = false
      big.minFilter = THREE.LinearMipmapLinearFilter
      big.magFilter = more.minFilter = more.magFilter = THREE.LinearFilter
      big.anisotropy = 4
      return [
        site,
        {
          map: { light: big, extra: more },
          points: { light: brightness(pointsLight, ...pointsSize), extra: pairs(pointsExtra, ...pointsSize) },
        },
      ] as const
    }),
    [of, a] = await Promise.all([Promise.all(models), air_]),
    [nx, ny, nz] = a.head.size,
    block = new THREE.Data3DTexture(a.half, nx, ny, nz * 6),
    warm = new THREE.Data3DTexture(a.fire, nx, ny, nz)
  block.format = THREE.RGBAFormat
  block.type = THREE.HalfFloatType
  block.unpackAlignment = 8
  warm.format = THREE.RedFormat
  warm.unpackAlignment = 1
  for (const t of [block, warm]) {
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
  }
  return { light, of: new Map(of), air: block, fire: warm, head: a.head, sky: a.sky }
}

/**
 * The stone of a landmark that has light of its own: its points give only its color. Its big faces take their light from a
 * picture, and `ornament` from its points, which costs a drawn dot nothing. `rock` is ornament with the surface of weathered stone.
 */
export function bakedStone(detail: THREE.Texture, { light, extra }: Lit, ornament: boolean, rock = false) {
  const m = plastic({
      name: 'stone',
      detail,
      bakedColor: true,
      castFinish: true,
      gilt: true,
      roughness: rock ? 0.86 : 0.52,
      specular: rock ? 0.25 : 0.45,
    }),
    edit = m.userData.edit as (s: THREE.WebGLProgramParametersWithUniforms) => void
  m.defines = { ...m.defines, BAKED: '', ...(ornament ? { ORNAMENT: '' } : {}) }
  return patch(m, rock ? 'baked-rock' : ornament ? 'baked-ornament' : 'baked-stone', s => {
    edit(s)
    s.uniforms.uLight = { value: light }
    s.uniforms.uLightMore = { value: extra }
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${ornament ? 'uniform highp sampler2D uLight, uLightMore; varying vec3 vFallen; varying vec2 vMore;' : 'varying vec2 vLightUv; varying vec3 vWall;'}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${
          ornament
            ? 'ivec2 mine = ivec2(uv * vec2(textureSize(uLight, 0))); vFallen = texelFetch(uLight, mine, 0).rgb; vMore = texelFetch(uLightMore, mine, 0).rg;'
            : 'vLightUv = uv; vWall = normal;'
        }`,
      )
    if (!ornament)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
      // The grain of cut stone, broad and fine, so that a wall is not one flat color.
      float cloud = texture2D(uDetail, duv * 0.043).z + texture2D(uDetail, duv.yx * 0.171).z - 1.0;
      diffuseColor.rgb *= 1.0 + 0.07 * cloud + 0.06 * gDetail.z;`,
      )
    if (rock) weather(s)
  })
}

const _p = new THREE.Vector3()
/** Meters within which the air of a landmark is used at all, and beyond which it is not. */
const NEAR = 150,
  FAR = 190

/** Stands in for a landmark's air until that has come. Nothing reads it: no landmark is near enough. */
function noAir() {
  const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1)
  t.needsUpdate = true
  return t
}

/** The baked air of whichever landmark is nearest, for every material, and how used to the dark the eye is. */
export class BakedAir {
  /** How dark it is round the camera, from 0 in the open to 1 deep inside. It follows over about a second. */
  dim = 0
  private readonly all: Site[]
  private readonly files: (site: Site) => BakedFiles | undefined
  private readonly uniforms
  /** `places` are the landmarks that have light, and `files` gives the light of one: nothing, while that is still on its way. */
  constructor(places: Site[], files: (site: Site) => BakedFiles | undefined) {
    this.all = places
    this.files = files
    this.uniforms = {
      uAir: { value: noAir() },
      uAirFire: { value: noAir() },
      uAirTime: time,
      uAirOn: { value: 0 },
      uAirAt: { value: new THREE.Vector3() },
      uAirLow: { value: new THREE.Vector3() },
      uAirHigh: { value: new THREE.Vector3(1, 1, 1) },
      uAirCells: { value: new THREE.Vector3(1, 1, 1) },
      uAirTurn: { value: new THREE.Vector2(1, 0) },
    }
  }
  /** Lets a material be lit by it. Call after `applyPatch`. */
  join(m: THREE.Material) {
    if (!(m instanceof THREE.MeshStandardMaterial)) return
    m.defines = { ...m.defines, AIR: '' }
    const before = m.onBeforeCompile
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      Object.assign(s.uniforms, this.uniforms)
    }
  }
  update(eye: THREE.Vector3, dt: number) {
    const u = this.uniforms
    let site: Site | undefined,
      files: BakedFiles | undefined,
      far = Infinity
    for (const p of this.all) {
      const d = Math.hypot(p.x - eye.x, p.z - eye.z)
      if (d >= far) continue
      const here = this.files(p)
      if (!here) continue
      far = d
      site = p
      files = here
    }
    u.uAirOn.value = THREE.MathUtils.clamp((FAR - far) / (FAR - NEAR), 0, 1)
    let dark = 0
    if (u.uAirOn.value && site && files) {
      const { head } = files
      u.uAir.value = files.air
      u.uAirFire.value = files.fire
      u.uAirAt.value.set(site.x, site.y, site.z)
      u.uAirLow.value.fromArray(head.low)
      u.uAirHigh.value.fromArray(head.high)
      u.uAirCells.value.fromArray(head.size)
      u.uAirTurn.value.set(Math.cos(site.yaw), Math.sin(site.yaw))
      const { x: c, y: s } = u.uAirTurn.value
      _p.copy(eye).sub(u.uAirAt.value)
      dark =
        1 -
        THREE.MathUtils.smoothstep(openAt(head, files.sky, _p.x * c - _p.z * s, _p.y, _p.x * s + _p.z * c), 0.03, 0.3)
    }
    this.dim += (dark - this.dim) * (1 - Math.exp(-dt * 2.4))
    if (Math.abs(dark - this.dim) < 1e-4) this.dim = dark
  }
}
