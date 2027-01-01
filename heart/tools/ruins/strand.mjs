// The tail of the mountain, seen from the shipping lane. All coordinates
// in this file are local to the same shelf, even on the march out to sea.
import { pi, sides, tile, slate, metal, light, stone, leaf, glass } from './workshop.mjs'
import { shell, gold, ice, sand, blue, teal, sea, jade, brass, coral, red, lozenge, brazier } from './jeweler.mjs'
import { tree, bunch, crag, ledge, atEdge } from './jungle.mjs'
import { palm, vine, plant } from './botany.mjs'
import { fisher } from './gate.mjs'
import { quay, water } from '../../sim/headland.mjs'
const { sin, cos, max } = Math
function tongue(b, x, y, z, width, base) {
  const s = width * 0.5 + 0.42
  b.box(x, y - 0.314, z - 1.571, width + 2.3, 0.597, 3.821, 0x426275, slate, 0.092)
  b.box(x, y - 0.133, z - 1.92, width, 0.44, 4.613, 0x30c4d4, glass, 0.024)
  for (const i of sides) {
    const m = x + i * s
    b.box(m, y, z - 1.635, 0.926, 0.966, 4.19, 0x526756, slate, 0.061)
    b.box(m, y + 0.53, z - 0.984, 1.124, 0.206, 3.16, 0xa1bd45, leaf, 0.045)
    vine(b, m, y + 0.62, z + 0.51, 0.68 + width * 0.33, 0.122)
  }
  b.mark('cascade', x, y + 0.105, z + 1.001, width, base + water, pi)
}
// A ledge breaks each fall before the next rock shelf. Layered margins
// make the spouts readable even looking straight down from the lighthouse.
function spring(b) {
  b.group('The split falls')
  for (const [x, y, z, w, d] of [
    [-18.21, 27.1, 59.84, 9.61, 8.41],
    [-17.731, 15.14, 63.198, 10.232, 4.81],
    [-18.017, 6.2, 66.991, 15.938, 5.028],
  ]) {
    ledge(b, x, y, z - d * 0.5, w, y + 2.36, d, false)
    tongue(b, x, y, z, w * 0.59, y > 20 ? 15.22 : y > 10 ? 6.27 : -0.1)
  }
  for (const [x, y, z, w, d] of [
    [4.614, 14.282, 62.277, 6.716, 7.239],
    [4.546, 4.398, 65.82, 9.184, 6.162],
  ]) {
    ledge(b, x, y, z - d * 0.5, w, y + 2.61, d, false)
    tongue(b, x, y, z, w * 0.53, y > 10 ? 4.43 : -0.16)
  }
  // The springs are high up, below the great tree.
  ledge(b, -17.961, 30.2, 55.19, 7.826, 3.459, 5.39, true)
  tree(b, -18.42, 30.39, 54.9, 6.15, 0)
  for (const x of [-13.3, -21.79]) bunch(b, x, 28.42, 56.429, 2.274)
}
function apron(b) {
  b.group('Garden entrance')
  const { x, z } = quay
  const y = 1.91
  for (const s of sides) {
    const u = x + 7.738 * s,
      v = z + 1.664
    ledge(b, u, 1.198, v - 1.866, 5.842, 4.91, 9.24, true, true)
    b.box(u, 1.474, v, 3.218, 0.891, 3.192, teal, tile, 0.076)
    b.box(u, 1.871, v, 3.418, 0.17, 3.374, brass, metal, 0.042)
    b.box(u, 2.031, v, 3.607, 0.231, 3.571, shell, stone, 0.071)
    fisher(b, u, 2.14, v, 1.368, -s * 0.726, s < 0 ? [teal, sea, jade] : [0x9c331e, coral, red])
    b.bank.push([u, water + 4.22, v, 3.38, 6.39, 3.39])
    b.place(u, 1.38, v + 2.59, 0, () => atEdge(b, 0, 0, 0.16, 5.75, true))
    b.box(u, 3.868, z - 1.615, 3.713, 8.762, 1.551, blue, stone, 0.171)
    for (let j = 0; j < 4; j++) {
      const p = u + s * (1.661 + 0.47 * j)
      plant(b, p, 1.42, v - 0.711 + 0.86 * j, 1.26 + j * 0.386, j === 1)
    }
    for (const h of [0, 1, 2]) {
      const lx = x + s * (6.14 + h * 1.648),
        ly = 11.052 + ((h + 1) % 3) * 0.53
      bunch(b, lx, ly + 0.954, z + 0.832, 1.118 + h * 0.659)
      plant(b, lx, 11.133, z + 0.91, 1.411 + h * 0.24, h === 0)
      if (h !== 0) vine(b, lx, ly + 0.41, z + 1.65, 2.302 + h * 1.276, 0.214, h === 1)
    }
    // A sloping lintel and rounded side shells keep the silhouettes of
    // the two birds clear of the outer edge of the jambs.
    for (let k = 0; k < 5; k++) {
      const m = x + (5.4 + k * 0.58) * s
      b.box(m, 10.242 - k * 0.25, z + 0.978, 1.312, 0.716, 1.826, k % 2 ? 0xce9341 : teal, k % 2 ? metal : tile, 0.082)
    }
    b.mark('flag', x + s * 6.384, y + 7.138, z + 1.467, 1.381, 5.186, s < 0 ? 0x1db2aa : 0xe66429)
    b.box(x + s * 6.381, y + 7.18, z + 1.417, 1.839, 0.118, 0.143, gold, metal)
    // Pair of lamps low on the walkway. Tints of the two birds continue
    // to the outer moorings.
    const p = x + 3.256 * s
    b.box(p, y + 0.624, z + 2.719, 0.691, 1.26, 0.699, blue, tile, 0.067)
    b.box(p, y + 1.227, z + 2.719, 0.764, 0.135, 0.746, brass, metal, 0.032)
    b.box(p, y + 0.273, z + 2.719, 0.772, 0.083, 0.785, gold, metal, 0.029)
    lozenge(b, p, y + 0.712, z + 3.087, 0.204, 0.291, ice, light)
    brazier(b, p, y + 1.245, z + 2.719, 0.518)
    b.bank.push([p, water + y + 0.816, z + 2.719, 0.729, 1.622, 0.729])
  }
  for (let j = -4; j <= 4; j++) plant(b, x + j * 1.23, 11.176, z + 1.041, 1.429 + j * j * 0.03, j % 3 === 1, false, 7)
}
function mountains(b) {
  // In profile the shore breaks into six different heights. The two
  // detached stacks meet their neighbors at water level.
  const cliffs = [
    [-53, 51.2, 10.36, 7.93, 12.42, 1],
    [-45.7, 56.43, 16.81, 12.82, 13.15, 1],
    [-41, 52.38, 23.19, 10.37, 9.772, 0],
    [-35.72, 59.42, 18.89, 13.16, 12.39, 1],
    [-28.62, 61.31, 12.03, 9.88, 12.54, 1],
    [-30.88, 56.98, 24.712, 9.76, 8.13, 3],
    [-24.72, 59.282, 21.127, 6.638, 8.54, 2],
    [-23.257, 61.88, 12.811, 5.728, 6.01, 1],
    [-11.945, 59.11, 19.236, 5.194, 9.761, 2],
    [-8.015, 62.22, 11.29, 7.73, 10.524, 1],
    [-2.894, 61.978, 6.718, 8.414, 9.188, 3],
    [0.02, 59.8, 15.23, 4.617, 4.716, 0],
    [9.238, 60.258, 12.672, 4.82, 7.052, 1],
    [13.11, 58.56, 13.995, 4.713, 4.536, 0],
    [27.21, 58.24, 14.241, 6.371, 4.832, 1],
    [33.362, 59.62, 9.961, 6.87, 8.44, 2],
    [36.678, 55.411, 15.31, 9.51, 10.944, 0],
    [44.72, 48.21, 15.201, 9.011, 11.348, 1],
    [45.77, 58.422, 5.807, 11.919, 10.31, 1],
    [50.23, 50.401, 7.127, 8.382, 10.351, 1],
  ]
  for (const [x, z, y, w, d, n] of cliffs) {
    const h = crag(b, x, -2.98, z, w, y + 2.98, d)
    if (n === 0 || n === 3) tree(b, x, h + 0.182, z, 4.338 + b.random() * 3.49, n)
    else palm(b, x, h + 0.179, z, 4.412 + b.random() * 3.358, 2.711 + b.random() * 1.81)
    if (w >= 6) {
      bunch(b, x + w * 0.27, h + 1.272, z + d * 0.28, 1.804)
      bunch(b, x - w * 0.23, h + 1.256, z + d * 0.338, 1.699)
      b.place(x, h + 0.139, z + d * 0.5, 0, () => atEdge(b, 0, 0, 0.219, w, true))
    }
  }
  for (const s of sides) {
    // a broken belt of basalt around the far headland
    for (let i = 0; i < 10; i++) {
      const x = s * (41.147 + b.random() * 2.719),
        z = -53 + 9.01 * i
      const k = 2 + b.random() * 11 + 3.11 * sin(i * 0.981)
      const w = max(4.1, 9.365 - 2.62 * cos(i)),
        d = 6.9 + b.random() * 5.38
      if (i === 2 || i === 6 || i === 9) continue
      crag(b, x, -2.613, z, w, k + 2.612, d)
      if (i % 2) tree(b, x, k + 0.128, z, 5.178, i % 4)
      else bunch(b, x, k + 1.18, z, 2.029)
    }
  }
}
function beach(b) {
  const touches = [
    [-58.21, 55.21, 9.12, 7.493, 2.461],
    [-51.632, 59.447, 10.328, 9.119, 3.02],
    [-44.698, 65.091, 9.194, 8.826, 4.119],
    [-37.738, 65.651, 10.417, 8.82, 6.118],
    [-30.936, 68.546, 7.113, 6.62, 2.62],
    [-25.261, 66.927, 6.297, 4.61, 4.112],
    [-9.444, 68.171, 6.187, 4.117, 3.418],
    [-3.131, 68.187, 7.13, 6.21, 1.241],
    [1.63, 66.77, 4.526, 4.29, 1.121],
    [9.084, 65.13, 6.111, 5.369, 1.874],
    [36.83, 63.243, 6.041, 6.7, 2.891],
    [42.776, 62.822, 7.891, 6.132, 2.26],
    [49.624, 61.84, 6.926, 9.183, 2.519],
    [54.112, 55.478, 9.13, 10.13, 1.673],
  ]
  for (const [x, z, w, d, h] of touches) {
    const a = x + (x < 0 ? -1 : 1) * 0.614
    b.box(a, -0.842, z + 0.717, w + 2.31, 2.963, d + 3.524, sand, stone, 0.131, 0.37)
    b.box(a, 0.547, z + 0.716, w + 2.22, 0.591, d + 3.37, 0xf9dfa0, stone, 0.104, 0.39)
    b.bank.push([a, water - 1.096, z + 0.717, w + 2.194, 3.87, d + 3.349])
    ledge(b, x, h, z, w, h + 0.134, d, true, true)
    if (h > 1.61) palm(b, x, h + 0.143, z, 3.88 + b.random() * 3.114, 2.724)
    for (const s of sides) {
      plant(b, x + s * w * 0.245, h + 0.133, z + d * 0.462, 1.31 + b.random() * 0.54, s === -1)
      if (s === -1) plant(b, x + s * w * 0.249, 0.81, z + d * 0.5 + 1.734, 1.343, true, false, 9)
    }
  }
}
export function strand(b) {
  b.place(0, water, 0, 0, () => {
    b.group('Cascade gardens')
    mountains(b)
    beach(b)
    spring(b)
    apron(b)
  })
}
