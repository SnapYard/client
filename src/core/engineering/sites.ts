import type { Room } from '../terrain/rooms.ts'

/** Each test runs toward local -Z. Both the static island and the test rig use these dimensions. */
export const kitJobs = ['jump', 'bridge', 'climb', 'egg', 'derby', 'lift', 'rescue', 'flood'] as const
export type KitJob = (typeof kitJobs)[number]
export const jobs = ['delivery', ...kitJobs] as const
export type Job = (typeof jobs)[number]
export const totalStars = jobs.length * 3
// Keep existing station indices. A player who goes straight to Dash can finish the cart last.
export const benches = [...kitJobs, 'delivery'] as const
export interface Site {
  x: number
  y: number
  z: number
  yaw: number
}
export const hall: Site = { x: 0, y: 2.52, z: -9, yaw: 0 }
/** The hall opens south onto the circular yard under the clock. */
export function hallRoom(place: string): Room {
  return {
    key: place + '/casting-floor',
    place,
    sound: 'foundry',
    x: hall.x,
    y: hall.y + 0.14,
    z: hall.z,
    half: [6.32, 7.71],
    high: 12.1,
    out: [0, 1],
    reach: 7.71,
    inner: false,
    // The two hearths built into its north wall.
    sources: [-3.64, 3.64].map(x => ({
      kind: 'works-hearth',
      x: hall.x + x,
      y: hall.y + 0.14 + 2.3,
      z: hall.z - 4.38,
    })),
  }
}
const west = Math.PI / 2
export const sites: Record<Job, Site> = {
  delivery: { x: -35.35, y: 3.22, z: 5.25, yaw: 0 },
  jump: { x: -70, y: 11.2, z: 70, yaw: west },
  bridge: { x: -102.2, y: 11.2, z: 28, yaw: west },
  climb: { x: -67.2, y: 3.36, z: -49, yaw: 0 },
  egg: { x: -130.2, y: 7, z: -70, yaw: 0 },
  derby: { x: 84, y: 3.36, z: -49, yaw: 0 },
  lift: { x: 143.5, y: 3.36, z: -14, yaw: 0 },
  rescue: { x: 77, y: 0, z: 142.1, yaw: Math.PI },
  flood: { x: 0, y: 3.36, z: 106.4, yaw: 0 },
}
export function point(site: Site, x = 0, y = 0, z = 0) {
  const c = Math.cos(site.yaw),
    s = Math.sin(site.yaw)
  return { x: site.x + c * x + s * z, y: site.y + y, z: site.z - s * x + c * z }
}
export const SPAN = 18.2,
  PANEL = 2.1,
  GAP = 6 * PANEL
export type Profile = [meters: number, level: number][]
export const jump: Profile = [
  [-9, 0],
  [38, 0],
  [41, 0.16],
  [44, 0.68],
  [47, 1.67],
  [50.4, 3.19],
]
export const jumpEnd = 118
export const landing: Profile = [
  [63, 0],
  [99, 0],
]
export const climb: Profile = [
  [-9, 0],
  [10, 0],
  [14, 0.54],
  [19, 2.08],
  [25, 4.76],
  [30, 6.42],
  [32, 6.93],
  [34, 7.08],
  [36, 7.21],
  [40, 8.18],
  [46, 10.53],
  [52, 13.49],
  [58, 16.65],
  [62, 18.42],
  [66, 19.15],
  [70, 19.4],
  [88, 19.4],
]
export const ridgeRibs = [24, 26, 35, 38, 45, 48]
export const targets = [16, 32, 48]
export const port = { x: 102, y: 1.54, z: 201 }
export function level(profile: Profile, d: number) {
  for (let i = 1; i < profile.length; i++) {
    const [l, h] = profile[i - 1],
      [r, k] = profile[i]
    if (d <= r) return h + (k - h) * Math.max(0, (d - l) / (r - l))
  }
  return profile[profile.length - 1][1]
}
