import { Group } from 'three'
import { colorIndex, def } from '../../core/catalog.ts'
import { contracts, blank } from '../../core/engineering/contracts.ts'
import { bodywork, engineAt, rolling, wheelsAt } from '../../core/engineering/rig.ts'
import type { Job } from '../../core/engineering/sites.ts'
import type { Thumbnails } from '../parts/thumbnails.ts'
import { Foundry } from './foundry.ts'
import { Linkages } from './moving.ts'

/** The tray pictures the fitted assembly. A seven-piece truss should actually look like the bridge it builds. */
export function inTray(thumbs: Thumbnails, j: Job, slot: number, i: number) {
  const item = contracts[j].tray[slot].picks[i - 1]
  const d = def(item.icon)
  const ordinary = () => thumbs.get(d, colorIndex(d.tint ?? 'Orange'))
  let special = ''
  if (j === 'bridge') special = 'Bay' + i
  else if (j === 'egg') special = (slot === 4 ? 'Sail' : 'Foot') + i
  else if (rolling(j)) {
    if (slot >= 5) special = 'fitting' + slot + '-' + i
    else if (slot === 0) special = 'engine' + i
    else if (slot === 1 || slot === 3) special = 'axle' + slot + '-' + i
  } else if (j === 'rescue' && (slot === 2 || slot === 3)) special = 'stern' + slot + '-' + i
  else if (j === 'lift' && i === 3) special = 'Twin'
  else if (j === 'lift' && slot === 4) special = 'Generator'
  else if (j === 'flood' && slot === 4) special = 'Radio'
  if (!special) return ordinary()
  return thumbs.assembly(
    special,
    (assets, paint) => {
      const k = new Foundry(assets, paint)
      const g = new Group()
      const rig = new Linkages()
      if (special.startsWith('fitting')) {
        const design = blank(j)
        design[slot] = i
        for (const part of bodywork(design)) k.part(g, part)
      } else if (special === 'Twin') {
        for (const height of [0, 3]) k.part(g, ['antigravity-small', 'Teal', 0, height, 0])
      } else if (special.startsWith('engine')) {
        k.part(g, ['plate-4x12', 'Dark Gray', 0, 0, 0, 2])
        k.part(g, ['seat', 'Black', 0, 1, 1])
        k.part(g, ['engine-small', 'Red', 0, 1, engineAt[i]])
      } else if (special.startsWith('axle')) {
        k.part(g, ['plate-4x12', 'Dark Gray', 0, 0, 0, 2])
        rig.fit(k, g, [d.id, 'Red', 0, -1, wheelsAt(slot === 1, [0, i, 0, i])])
      } else if (special.startsWith('stern')) {
        for (const x of i === 2 ? [-1.2, 1.2] : [0]) rig.fit(k, g, [d.id, 'Orange', x, 0, 0])
      } else k.place(g, special)
      return g
    },
    special.startsWith('axle') ? [1, -0.72, -0.48] : special.startsWith('engine') ? [1, 0.79, -0.51] : [0.63, 0.52, 1],
  )
}
