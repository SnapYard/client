// Heights in the sleeping shell. Each pair of doors is only an island level
// apart, even though the physics work areas run in a straight line.
import { doors, stairs } from './trials.mjs'
import { ease } from './parts.mjs'
export const levels = { pier: 12, sky: 35.1, vault: -15.4, upper: 26.9 }
export const cages = {
  2: { gate: 1, from: levels.pier, to: levels.sky, floor: 4.8, z: -56.9, end: 4.54 },
  4: { gate: 2, from: levels.sky, to: levels.vault, floor: 9.6, z: -132.1, end: 5.85 },
}
export function travel(stage, t) {
  const data = cages[stage]
  if (!data) return null
  const { end, from, to } = data
  const y = ease(0.42, end - 1.41, t),
    open = ease(end - 1.374, end - 0.24, t)
  return {
    ...data,
    distance: (to - from) * y,
    height: from + (to - from) * y,
    open,
    progress: y,
    finished: t >= end,
  }
}
export function fixtures(stage) {
  const boxes = []
  const add = (x, y, z, w, h, d, type = 'fixture') => boxes.push({ x, y, z, w, h, d, type })
  // Passage openings change height while the simulation runs in a stable
  // local frame. Nobody can walk backwards out through the lift machinery.
  if (stage < 2) {
    add(0, 7.1, -61.63, 32, 12.8, 0.682)
    for (const s of [-1, 1]) {
      add(11.55 * s, 9.34, -55.44, 8.89, 10.23, 12.59)
      add(15.622 * s, 5, -15, 0.805, 12.4, 66)
      for (let j = 0; j < 4; j++) {
        const h = stairs.slice(0, Math.min(12, 4 * j + 1)).reduce((a, b) => a + b, 0)
        add(13.68 * s, h + 0.57, -25 - j * 4.88, 2.93, 1.44, 2.29)
      }
      for (const i of [0, 1]) {
        const { y, z, w } = doors[i],
          r = w / 2
        add((r + 3.1) * s, y + 1.98, z + 1.99, 4.89, 4.97, 2.98)
        add((r + 0.47) * s, y + 4.1, z + 1.54, 0.94, 9.19, 1.12)
        for (const k of [1, 5.64]) add((r + k) * s, y + 0.819, z + 3.853, 1.15, 1.825, 1.158)
        add((r + 1.42) * s, y + 4.33, z - 1.895, 1.893, 9.74, 2.18)
      }
    }
  } else if (stage < 4) {
    add(0, 10.3, -49.57, 32, 13.2, 0.932)
    add(0, 12, -136.625, 32, 9.6, 0.675)
    for (const s of [-1, 1]) {
      add(11.98 * s, 8.9, -50.15, 8.59, 10.2, 1.97)
      add(12.53 * s, 4.92, -61.03, 4.42, 1.56, 9.39)
      add(15.61 * s, 12.05, -92, 0.819, 28, 88)
      for (let j = 0; j < 3; j++) add(11.3 * s, 7.58, -59 - 3 * j, 1.64, 6.7, 0.985)
      add(7.8 * s, 4, -82, 0.56, 5.3, 0.61)
      add(13.885 * s, 3.12, -78, 1.21, 3.2, 22)
      add(5.12 * s, 3.54, -105.96, 0.74, 4.21, 0.678)
      add(12.493 * s, 9.91, -115, 4.368, 1.35, 10.118)
      add(7.8 * s, 13, -114.2, 0.598, 7.32, 0.657)
      add(10.604 * s, 11.58, -121.014, 4.886, 5.32, 3.028)
      add(12.167 * s, 15.3, -129.612, 9.252, 12.21, 12.855)
    }
  } else if (stage === 4) {
    add(0, 14.3, -123.542, 32, 13.65, 0.71)
    for (const s of [-1, 1]) {
      add(s * 15.536, 16.672, -173, 0.839, 15.956, 102)
      for (const z of [-124.563, -141.831, -157.325]) add(s * 14.933, 16.721, z, 2.612, 15.11, 2.662)
    }
  }
  return boxes
}
