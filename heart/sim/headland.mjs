// Shell-local position 0 is the paving of Neck Lookout. The dormant
// waterline stays fixed relative to the same rock until the call is answered.
export const water = -26.9,
  stoneTop = 22.5
export const quay = { x: 21.3, z: 61.28, w: 8.7, end: 75.48, y: water + 1.91 }
// Stairs along the open side of the pier, for whoever comes swimming. They begin at a landing level with the boards and
// go down toward the open sea, to below a swimmer's feet. Each tread is given by its middle and its top over the waterline.
export const stairs = {
  x: 15.55,
  w: 2.6,
  landing: { from: 66.62, to: 68.3 },
  foot: -4.2,
  tread: 0.45,
  post: { x: 13.8, z: 74.72 },
}
export const treads = Array.from({ length: 14 }, (_, i) => ({
  z: stairs.landing.to + (i + 0.5) * stairs.tread,
  top: quay.y - water - (i + 1) * 0.24,
}))
// The gate up here, for whoever comes by air: the pier's own doors, a little smaller, in front of the rock east of the great star.
// `x` is the plane of the leaves, which face the star, and `z` their middle.
export const summitGate = { x: 21, y: 0.04, z: 1.6, scale: 0.85 }
export const lantern = { x: -28, z: -12, floor: 28.8 }
export const faces = [-1, 1]
const ranges = [
  [5.6, 11.4, 14.2, 22, 28.8, 20, 14.45, 21.08, 12.45, 13.6, 9],
  [0, 0, 3.4, 11.72, 11.2, 8.25, 17.1, 13.25, 24.4, 17.7, 11.6],
]
export const ridges = faces.flatMap((s, k) =>
  ranges[k].map((h, i) => {
    const end = Math.abs(i - 5)
    const inner = (i < 2 ? 27.7 : i > 8 ? 19.6 : 22.97) + 2.33 * Math.cos(i * 2.67 + k * 3.94)
    const outer = 40.43 - Math.max(0, end - 2) * 0.89 + 0.75 * Math.cos(i * 0.85 + k * 3)
    return { s, z: i * 10 - 50, h, inner, outer, i }
  }),
)
export const shoulders = [
  { x: -15.5, z: 50, w: 9.52, d: 15.8, h: 11.2 },
  { x: 10.5, z: 52.5, w: 9.9, d: 10.8, h: 5.9 },
  { x: -16, z: 24.5, w: 8.6, d: 16.2, h: 6.35 },
  { x: 16.6, z: 27.1, w: 7.9, d: 11.88, h: 7.49 },
  { x: -18.1, z: -11.36, w: 6.8, d: 8.54, h: 8.64 },
  { x: 15.6, z: -29.27, w: 8.62, d: 14.51, h: 4.96 },
  { x: 0, z: 56.6, w: 11.42, d: 4.72, h: 3.25 },
]
export const crests = [
  { x: -7.23, z: 46.6, h: 3.25, r: 2.4 },
  { x: 15.86, z: 11.68, h: 1.17, r: 3.36 },
  { x: -15.7, z: 3.4, h: 1.74, r: 2.66 },
  { x: -16.8, z: -31.2, h: 1.15, r: 3.9 },
  { x: 13.62, z: -8.2, h: 0.94, r: 2.31 },
]
export function crownBlocks(add) {
  for (const { s, z, h, inner, outer } of ridges) {
    if (h > 0) add((s * (inner + outer)) / 2, h / 2, z, outer - inner, h, 10, 'bluff')
  }
  for (const { x, z, h, w, d } of shoulders) add(x, h / 2, z, w, h, d, 'bluff')
  for (const { x, z, h, r } of crests) add(x, h / 2, z, 2 * r, h, 2 * r, 'grove')
}
