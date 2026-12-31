import { landing } from './channel.ts'
import { pave } from './walks.ts'
import { inlet, shelf, shelfTop } from './basin.ts'
import { mix, smooth } from '../noise.ts'
import type { Terrain } from '../terrain.ts'
import { cx, Ground, GRID } from '../terrain/grid.ts'
import { PLATE } from '../units.ts'
import { climb, jumpEnd, level, port, sites } from './sites.ts'

/** Grade just the eight sites. The rim road stays open even when both canyon crossings are down. */
export function grade(t: Terrain, barred: Uint8Array, road: Float32Array) {
  const shoulder = t.level.slice()
  const rock = sites.jump.y,
    ridge = sites.climb,
    west = sites.bridge.x - 18.2
  for (let j = 0; j < GRID; j++) {
    const z = cx(j)
    for (let i = 0; i < GRID; i++) {
      const x = cx(i),
        k = j * GRID + i,
        road = t.ground[k] === Ground.Road
      let y = t.level[k] * PLATE
      function patch(out: number, height: number, color: Ground, edge = 7) {
        if (out > edge || road) return
        y = mix(height, y, smooth(0, edge, out))
        if (out < 1.5) {
          barred[k] = 1
          t.ground[k] = color
        }
      }
      if (x < -40 && z > -10) {
        const side = Math.min(Math.abs(z - 28), Math.abs(z - 70))
        patch(Math.max(-x - 170, x + 63, side - 13), rock, Ground.Dirt, 14)
        // The braking lane continues beyond the original cliff-top straight.
        if (x < -151)
          patch(
            Math.max(sites.jump.x - jumpEnd - 1.5 - x, x + 164, Math.abs(z - sites.jump.z) - 7.1),
            rock,
            Ground.Dirt,
            10,
          )
        if (x < -87 && z < 108 && z > 9) {
          const wiggle = side > 7 ? Math.sin(z * 0.21) * Math.min(4, (side - 7) * 0.36) : 0
          const cut = Math.max(Math.abs(x - west + 6.3 + wiggle) - 6.3, 17 - z, z - 97)
          if (cut < 0) {
            y = -3.5
            barred[k] = 1
            t.ground[k] = Ground.Sand
          } else if (cut < 3 && side > 10 && z < 94) {
            y = Math.max(y, rock)
            t.ground[k] = Ground.Dirt
          }
        }
      }
      if (z < -32 && x < -25) {
        const d = ridge.z - z
        patch(
          Math.max(Math.abs(x - ridge.x - 2) - 14, -d - 10, d - 90),
          ridge.y + level(climb, d),
          d > 53 ? Ground.Snow : Ground.Rock,
          9,
        )
        patch(
          Math.max(Math.abs(x - ridge.x + 12) - 7, Math.abs(d - 76) - 5),
          ridge.y + level(climb, 76),
          Ground.Snow,
          4,
        )
        patch(Math.hypot(x - sites.egg.x, z - sites.egg.z) - 17, sites.egg.y, Ground.Rock, 7)
      }
      if (x > 44 && z < 12) {
        patch(Math.max(Math.abs(x - 84) - 22, Math.abs(z + 79) - 43), sites.derby.y, Ground.Yard)
        patch(Math.max(Math.abs(x - 143.5) - 24, Math.abs(z + 21) - 25), sites.lift.y, Ground.Yard)
        // Cut an inlet right through to the sea. A straight steel quay on
        // the south edge, a gently sloping beach on the opposite shore.
        if (x > 112 && z < -33.6 && !road) {
          patch(shelf(x, z), shelfTop, Ground.Yard, 4.4)
          const bank = inlet(x, z)
          if (bank < 7) {
            const cut = Math.min(y, -4.2)
            y = mix(cut, y, smooth(0, 5.76, bank))
            barred[k] = 1
            if (bank < 6.18) t.ground[k] = Ground.Sand
          }
        }
      }
      if (z > 68) {
        const r = Math.hypot(x, z - sites.flood.z)
        patch(r - 23, sites.flood.y, Ground.Grass)
        if (r < 13.25) {
          y = 0.56
          t.ground[k] = Ground.Rock
        }
        if (x > 23) {
          const shore = 134 + Math.max(0, Math.abs(x - 77) - 12) * 0.29 + 4 * Math.sin(x * 0.09)
          patch(Math.max(Math.abs(x - 88) - 45, Math.abs(z - 176) - 45), -5.6, Ground.Sand, 16)
          patch(Math.max(Math.abs(x - 77) - 13, 114 - z, z - shore), 1.54, Ground.Sand, 6)
          // Dredge the berth under the boarding step. The sand meets the high end of the stairs.
          if (
            Math.abs(sites.rescue.x - x - landing.x) < landing.width / 2 + 0.52 &&
            z > sites.rescue.z - landing.z - 3.3
          )
            y = Math.min(y, mix(-3.4, 1.54, smooth(landing.z, landing.z + 3.3, sites.rescue.z - z)))
          patch(Math.hypot(x - port.x, z - port.z) - 9, port.y, Ground.Rock, 4)
        }
      }
      if (Math.abs(x) < 24 && Math.abs(z) < 23) barred[k] = 1
      t.level[k] = Math.round(y / PLATE)
    }
  }
  pave(t, barred)
  // Preserve the access road's grade and use its existing shoulders as crossings.
  for (let k = 0; k < road.length; k++)
    if (road[k] < 9) t.level[k] = Math.round(mix(shoulder[k], t.level[k], smooth(4.78, 9, road[k])))
}
