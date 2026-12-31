import { lookOf } from '../look.ts'
import type { Brief } from '../look/types.ts'
import { FACE } from '../look/outfits.ts'
import { greet } from './layout.ts'
import { kitJobs, type Job } from './sites.ts'

export const workshopDoor = { x: 0, y: 2.72, z: 3 }
export const staff = [
  {
    name: 'Chief Engineer Rivet',
    short: 'Rivet',
    area: 'Rivet Works',
    look: lookOf({
      ...FACE,
      skin: 'plain honey',
      hair: 'braids ginger gold',
      head: 'hardhat yellow',
      gaze: 'lashes',
      brows: 'soft ginger',
      marks: 'freckles',
      eyes: 'round midnight',
      shirt: 'dungarees teal navy',
      trousers: 'plain navy',
      boots: 'plain brown',
      held: 'wrench steel yellow',
    }),
  },
  {
    name: 'Dash the courier',
    short: 'Dash',
    area: 'Red Rock Canyon',
    look: lookOf({
      ...FACE,
      skin: 'plain chestnut',
      hair: 'curls jet',
      head: 'cap red white',
      marks: 'plaster',
      shirt: 'racer red white',
      emblem: 'wheel white',
      trousers: 'plain red white',
      gloves: 'gloves white',
      boots: 'plain black',
      mouth: 'grin',
    }),
  },
  {
    name: 'Ranger Alba',
    short: 'Alba',
    area: 'High Ridge',
    look: lookOf({
      ...FACE,
      skin: 'plain porcelain',
      hair: 'long ginger',
      head: 'beanie sky white',
      gaze: 'lashes',
      marks: 'cheeks',
      shirt: 'quilted sky white',
      trousers: 'plain midnight',
      boots: 'plain white',
      gloves: 'gloves navy',
    }),
  },
  {
    name: 'Foreman Gus',
    short: 'Gus',
    area: 'Shipyard',
    look: lookOf({
      ...FACE,
      skin: 'plain amber',
      hair: 'short tan',
      head: 'hardhat orange',
      beard: 'handlebar brown',
      brows: 'bushy brown',
      shirt: 'check red black',
      trousers: 'plain blue',
      boots: 'plain brown',
      gloves: 'gloves orange',
    }),
  },
  {
    name: 'Captain Finn',
    short: 'Finn',
    area: 'Rescue Bay',
    look: lookOf({
      ...FACE,
      skin: 'plain honey',
      head: 'skipper yellow midnight',
      hair: 'short silver',
      beard: 'full snow',
      brows: 'soft silver',
      marks: 'wrinkles brown',
      shirt: 'sailor midnight white',
      chest: 'lifejacket orange midnight',
      trousers: 'plain midnight navy',
      boots: 'plain black',
    }),
  },
  {
    name: 'Pip',
    short: 'Pip',
    area: 'Lighthouse',
    look: lookOf({
      ...FACE,
      skin: 'plain umber',
      head: 'beanie red',
      shirt: 'sailor white blue',
      chest: 'lifejacket yellow',
      trousers: 'plain navy',
      boots: 'plain orange',
    } satisfies Brief),
  },
]

export const benchSide = (pos: { x: number; z: number }, credit: number): Job => {
  const a = kitJobs[2 * credit - 2],
    b = kitJobs[2 * credit - 1],
    a1 = greet(a),
    b1 = greet(b)
  return Math.hypot(a1.x - pos.x, a1.z - pos.z) < Math.hypot(b1.x - pos.x, b1.z - pos.z) ? a : b
}
