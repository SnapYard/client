import { Vector3 } from 'three'
import type { Sim } from '../core/sim.ts'
import { placer } from '../core/starter.ts'

/** A sample build in the optional practice world. Every piece comes out
 * individually. The companion discovers a sheltered space from collisions
 * exactly as it would in a house built by the player. */
export function playDen(sim: Sim) {
  const put = placer(sim, -21, -1.4)
  for (let row = 0; row < 4; row++) {
    const y = row * 3
    const body = row === 0 ? 'Navy' : row % 2 ? 'Teal' : 'Sky'
    put('brick-1x8', body, 0, y, -3.5)
    for (const s of [-1, 1]) {
      put('brick-1x8', body, 4.5 * s, y, 0, 2)
      put('brick-1x1', 'White', 3.5 * s, y, 3.5)
      put('brick-1x1', 'White', 4.5 * s, y, 4.5)
    }
  }
  for (const z of [-4, 0, 4]) put('plate-4x12', 'White', 0, 12, z)
  for (let level = 0; level < 3; level++) {
    const y = 13 + level * 3,
      r = 5 - 2 * level
    for (const s of [-1, 1]) {
      for (const z of [-4, 0, 4]) put('slope45-2x4', level === 1 ? 'Orange' : 'Red', s * r, y, z, -s * 2)
    }
    if (level < 2) {
      // A gold medallion under the eaves.
      for (const x of [-1, 1]) put('brick-2x8', level ? 'White' : 'Tan', x, y, 0, 2)
      if (level === 0) for (const s of [-1, 1]) put('brick-2x8', 'White', s * 3, y, 0, 2)
      for (const s of [-1, 1]) {
        if (!level) put('brick-2x2', 'White', s * 3, y, 5)
        put('brick-2x2', level ? 'Red' : 'Yellow', s, y, 5)
      }
    }
  }
  put('plate-2x12', 'Rust', 0, 22, 0, 2)
  for (const z of [-4, 0, 4]) put('tile-2x4', 'Orange', 0, 23, z, 2)
  for (const s of [-1, 1]) {
    put('round-plate-2x2', 'Rust', s * 6, 0, 5)
    put('round-2x2', 'Orange', s * 6, 1, 5)
    put('round-plate-2x2', 'Yellow', s * 6, 4, 5)
    put('dome-2x2', 'Spring Green', s * 6, 5, 5)
    put('round-1x1', 'Leaf Green', s * 7.5, 0, 4.5)
    put('round-plate-1x1', s > 0 ? 'Red' : 'Yellow', s * 7.5, 3, 4.5)
  }
  const x = -25.9,
    z = 2.8
  return { at: new Vector3(x, sim.terrain.heightAt(x, z) + 0.06, z), yaw: -0.115, pitch: -0.169 }
}
