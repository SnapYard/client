import * as THREE from 'three'
import { COLORS } from '../../../core/catalog.ts'
import { lightOf } from '../pairs/look.ts'

const { max, min } = Math

const own = new THREE.Color()
/** The light on poured metal: that of the walls, but as near to the color of the plates as to its own, so that orange stays orange. */
export const lightOfMetal = (color: number) => {
  own.set(COLORS[color].hex)
  own.multiplyScalar(1 / max(own.r, own.g, own.b, 0.01)).lerp(lightOf(color), 0.4)
  // What is pale already needs little more to shine.
  return own.multiplyScalar(1 - 0.78 * min(own.r, own.g, own.b))
}

/** A metal while it is liquid: what it looks like where it has begun to cool, all over, and where it is hottest. */
export interface Melt {
  cool: THREE.Color
  body: THREE.Color
  hot: THREE.Color
  /** How much hotter it is than the others all over. */
  more: number
}
const melts = new Map<number, Melt>()
/** What everything that is hot enough comes near to. */
const WHITE_HOT = [1, 0.78, 0.22]
/**
 * The metal of a color of plates. As it cools its hue deepens, and as it gets hotter it pales, as that of real metal does:
 * orange goes from red to a clear orange, yellow from amber to straw. Pale metal is hotter than any of the others: a glare,
 * then gold, and an ember where it cools, so that it is never the flat white of its plates.
 */
export function meltOf(color: number): Melt {
  let m = melts.get(color)
  if (!m) {
    const { r, g, b } = own.set(COLORS[color].hex),
      most = max(r, g, b, 0.01),
      pale = min(r, g, b) > 0.6 * most,
      c = pale ? [1, 0.8, 0.54] : [r / most, g / most, b / most],
      shade = (much: number, deep: number, white: number) => {
        const [x, y, z] = c.map((v, i) => much * (v ** deep * (1 - white) + WHITE_HOT[i] * white))
        return new THREE.Color().setRGB(x, y, z, THREE.LinearSRGBColorSpace)
      }
    m = pale
      ? { cool: shade(0.42, 5, 0), body: shade(1.9, 2.7, 0), hot: shade(3.6, 0.35, 0), more: 0.08 }
      : { cool: shade(0.22, 1.6, 0), body: shade(1.55, 1.05, 0), hot: shade(2.3, 0.95, 0.06), more: 0 }
    melts.set(color, m)
  }
  return m
}
