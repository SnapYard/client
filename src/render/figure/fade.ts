import type { Material } from 'three'

/** Shows solid things this much, from 0 to 1. What is see-through already stays that kind of material. */
export function seeThrough(materials: Material[], k: number) {
  for (const m of materials) {
    m.userData.solid ??= !m.transparent
    if (m.userData.solid) {
      const want = k < 1
      if (m.transparent !== want) {
        m.transparent = want
        m.needsUpdate = true
      }
    }
    m.opacity = k
  }
}
