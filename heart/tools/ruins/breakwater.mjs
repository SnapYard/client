// Compile the solid outer shell from the cliff courses in the same order
// as the light bake. Only these faces ship with the open sea. No hidden
// objective, progress data or interior collider is present offshore.
import { writeFileSync } from 'node:fs'
import { crown } from './crown.mjs'
import { lantern, quay, stairs, summitGate, treads, water } from '../../sim/headland.mjs'
import { preserves } from '../../sim/grounds.mjs'
const { x, z, w, y, end } = quay
const b = crown(),
  boxes = []
const add = (x, y, z, w, h, d) => boxes.push([x, y - water, z, w, h, d].map(a => Math.round(a * 100) / 100))
for (const b of [
  [0, -16.63, 0, 72.5, 33.2, 113.98],
  [0, -0.53, 0, 76, 1.06, 118],
])
  add(...b)
for (const q of b.bank) add(...q)
add(x, y - 0.37, (z + end) * 0.5, w, 0.74, end - z + 0.04)
add(x, y - 0.592, z - 1.6, 13.245, 1.17, 5)
add(x, y + 4.47, z - 1.25, 13.54, 8.98, 2.21)
add(x, y + 3.27, z + 0.166, 7.41, 6.555, 0.618)
add(x, y + 8.04, z + 0.53, 14.43, 2.398, 2.74)
for (const s of [-1, 1]) {
  add(x + s * 4.43, y + 3.53, z + 0.52, 1.938, 7.06, 1.773)
  for (let j = 0; j < 4; j++) {
    const v = z + 0.42 + (j * (end - z - 0.85)) / 3
    add(x + 4.017 * s, y - 2.46, v, 0.766, 7.63, 0.766)
    if (j < 3 && (s > 0 || j === 0))
      add(x + s * 4.017, y + 0.395, v + (end - z - 0.85) / 6, 0.192, 0.79, (end - z - 0.85) / 3)
  }
  add(37.81 * s, 0.596, 0, 0.47, 1.21, 118)
  add(0, 0.561, s * 58.89, 76, 1.141, 0.329)
}
{
  const { landing, foot, tread, post } = stairs,
    inner = stairs.x + stairs.w / 2,
    edge = x - w / 2
  const step = (from, top, z, d) => add((from + edge) / 2, water + (top + foot) / 2, z, edge - from, top - foot, d)
  // The landing goes up to the boards, and the flight passes the posts of the pier.
  step(inner - stairs.w, y - water, (landing.from + landing.to) / 2, landing.to - landing.from)
  for (const t of treads) add(stairs.x, water + (t.top + foot) / 2, t.z, stairs.w, t.top - foot, tread)
  add(post.x, y - 2.46, post.z, 0.766, 7.63, 0.766)
}
for (const { z, w, h } of preserves) {
  add(0, h + 0.9, z, w + 6, 2.3, 2.85)
  for (const s of [-1, 1]) {
    add(s * (w * 0.5 + 1), h * 0.5, z, 2.52, h, 3.64)
    add(s * (w * 0.5 + 3.27), h * 0.45, z, 2.44, h * 0.9, 3.88)
    add(s * (w * 0.5 + 11.3), 1.46, z, 13.6, 2.92, 2.14)
  }
}
add(lantern.x, lantern.floor + 9, lantern.z, 6.5, 18, 6.5)
add(lantern.x, lantern.floor + 20.78, lantern.z, 7.116, 5.634, 7.116)
const own = boxes.length
{
  // The gate on top, by the measures of the one at the pier: across, up from its boards, and out from its leaves.
  const { x, y, z, scale: k } = summitGate,
    part = (u, v, out, w, h, d) => add(x - out * k, y + v * k, z + u * k, d * k, h * k, w * k)
  part(0, 4.47, -1.25, 13.54, 8.98, 2.21)
  part(0, 3.27, 0.166, 7.41, 6.555, 0.618)
  part(0, 8.04, 0.53, 14.43, 2.398, 2.74)
  for (const s of [-1, 1]) {
    part(4.43 * s, 3.53, 0.52, 1.938, 7.06, 1.773)
    part(7.738 * s, 2.31, 1.664, 3.38, 6.39, 3.39)
    part(7.738 * s, 1.958, -1.615, 3.713, 8.762, 1.551)
    part(3.256 * s, 0.816, 2.719, 0.729, 1.622, 0.729)
  }
}
const dst = process.argv[2] || '..'
writeFileSync(
  dst + '/src/core/cliff-faces.ts',
  `// Made from the mountain and the thresholds by heart/tools/ruins/breakwater.mjs.
// Each row gives a center and sizes, relative to the waterline.
// prettier-ignore
export const faces: [number, number, number, number, number, number][] = [
${boxes.map(x => '  [' + x.join(', ') + '],').join('\n')}
]
export const landing = { x: ${x}, from: ${z}, to: ${end}, height: ${(y - water).toFixed(2)}, width: ${w} }
// The gate on top: how far its leaves are toward the pier and across, how high it stands, how wide the way in is, and from which row on it is made.
export const summit = { out: ${summitGate.z}, x: ${summitGate.x}, height: ${(summitGate.y - water).toFixed(2)}, width: ${+(6.4 * summitGate.scale).toFixed(2)}, row: ${own} }
`,
)
console.log(boxes.length + ' anchored shapes')
