import { STEP } from '../units.ts'

/** Rescue Bay coordinates are relative to the slipway. The launch heads out
 * along the channel and turns to port, away from Pip's raft. */
export const bearing = Math.atan(0.375)
export const sin = Math.sin(bearing),
  cos = Math.cos(bearing)
export const crossing = 43
export const buoyRadius = 0.7
export const landing = { x: 1, y: 1.08, z: 4, width: 7.8, depth: 5.32 }
export const quayX = 7.06

export function channel(distance: number, across: number) {
  return { x: across * cos - distance * sin, z: -distance * cos - across * sin }
}

export const pickup = channel(crossing, 0)
export const buoys = Array.from({ length: 7 }, (_, i) => 14 + 4.7 * i).flatMap(d => [
  channel(d, -9.6),
  channel(d, 7.35),
])

export const boardingTime = 1.24
export const feetOnPier = 1.29
export const ashoreTime = 1.7
export const late = (seconds: number) => Math.round(seconds / STEP) > 16 / STEP
export function raftAt(since: number) {
  const t = Math.min(1, Math.max(0, (since - 0.1) / 1.5))
  return channel(crossing + 0.48, 4.12 + 1.11 * t * t * (3 - 2 * t))
}
