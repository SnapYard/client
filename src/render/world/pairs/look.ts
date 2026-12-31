import * as THREE from 'three'
import { COLORS } from '../../../core/catalog.ts'

/** What the light of the walls is multiplied with, so that it looks the same to an eye that has opened in the dark. The renderer says how far it has. */
export const eye = { value: 1 }
/** The exposure in the open, which is what the brightness of the light is chosen for. */
const OPEN = 0.92
export const watchEye = (r: THREE.WebGLRenderer) => {
  eye.value = OPEN / r.toneMappingExposure
}

const lights = new Map<number, THREE.Color>()
/** White light on white tiles is no light at all. Pale colors shine like a pearl by a fire. */
const PEARL = new THREE.Color().setRGB(1, 0.79, 0.47, THREE.LinearSRGBColorSpace)
/** The light that belongs to a color of brick: the same hue, clear and strong. */
export function lightOf(color: number) {
  let c = lights.get(color)
  if (!c) {
    c = new THREE.Color(COLORS[color].hex)
    const most = Math.max(c.r, c.g, c.b, 0.01),
      pure = (v: number) => (v / most) ** 1.35
    if (Math.min(c.r, c.g, c.b) > 0.7 * most) c.copy(PEARL)
    else c.setRGB(pure(c.r), pure(c.g), pure(c.b), THREE.LinearSRGBColorSpace)
    lights.set(color, c)
  }
  return c
}

/**
 * Light that falls on what is behind it: the first three numbers are added, and what is there is multiplied by the
 * fourth. So a tile that is lit stays the color it is.
 */
export const falling = (o: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    ...o,
  })
