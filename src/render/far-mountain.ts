import { BoxGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three'
import { crests, lantern, quay, ridges, shoulders, stairs, treads, water } from '../../heart/facade.mjs'

// The mountain of The Lost Heart as it is seen from Green Isle, made here from the same measures as the real one, so that nobody has to
// fetch that to look at the horizon. It is right in its outline and its colors, and only from far away: `sanctuary.ts` says when it goes.
// Everything is in the mountain's own frame, as in heart/tools/ruins: up from its paving, the pier toward +z.

const GREENS = [
    [0x0c654e, 0x168358, 0x429c4b, 0x7ab744],
    [0x285943, 0x3b7b39, 0x608f34, 0x92bb37],
    [0x10585a, 0x047963, 0x279869, 0x45ba65],
    [0x203f43, 0x266d49, 0x409945, 0x7dba38],
  ],
  ROCKS = [0x516974, 0x547275, 0x46616f, 0x577c7b, 0x50707a, 0x426770, 0x3b5a64, 0x40626b],
  MOSS = [0x6cac44, 0x83b347, 0x71b149, 0x5e9e43, 0x508f4d, 0x92bd43],
  BARK = 0x6e422d,
  FALLS = 0xb9e8ee,
  /** The shelves of the cliff, from the sea bed up to the paving. */
  SHELVES = [-29.12, -22.83, -17.81, -11.43, -5.64, -0.219],
  /** How much light each side of a block has: right, left, top, bottom, front, back. */
  LIGHT = [0.5, 0.78, 1.25, 0.2, 0.72, 0.5],
  /** Leaves take more of the light than rock does, and water most. */
  shine = (color: number) =>
    color === FALLS
      ? 1.5
      : MOSS.includes(color) || GREENS.some(g => g.includes(color))
        ? 1.2
        : ROCKS.includes(color)
          ? 0.8
          : 1

/** Every block: its middle, its size and its color. */
type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: number]

/** Puts blocks together, always the same ones: everybody sees the same mountain. */
function mason() {
  const all: Block[] = []
  let seed = 713
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    pick = <T>(a: readonly T[]) => a[Math.floor(random() * a.length)],
    box = (...b: Block) => void all.push(b)
  function bunch(x: number, y: number, z: number, w: number, g = pick(GREENS)) {
    box(x, y - 0.15 * w, z, 1.38 * w, 0.56 * w, 1.23 * w, g[0])
    box(x, y + 0.1 * w, z, 1.54 * w, 0.44 * w, 1.2 * w, g[1])
    box(x + 0.04 * w, y + 0.25 * w, z, 1.16 * w, 0.5 * w, 1.36 * w, g[2])
    box(x - 0.12 * w, y + 0.48 * w, z + 0.09 * w, 0.98 * w, 0.34 * w, 0.92 * w, g[3])
  }
  function tree(x: number, y: number, z: number, r: number, old = false) {
    const g = pick(GREENS),
      thick = (old ? 0.14 : 0.1) * r,
      n = old ? 8 : 4
    box(x, y + 0.29 * r, z, thick, 0.62 * r, thick, BARK)
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + random(),
        w = (old ? 0.34 : 0.25) * r
      bunch(x + Math.sin(a) * r * 0.27, y + r * (0.64 + (0.14 * j) / n), z + Math.cos(a) * r * 0.24, w, g)
    }
    bunch(x, y + 0.88 * r, z, 0.34 * r, g)
  }
  function palm(x: number, y: number, z: number, h: number) {
    box(x, y + h / 2, z, 0.34, h, 0.34, BARK)
    for (const [a, b] of [[1, 0.25], [0.25, 1]]) box(x, y + h, z, 5 * a, 0.35, 5 * b, 0x429c4b) // prettier-ignore
    box(x, y + h - 0.6, z, 3.6, 0.6, 3.6, 0x168358)
  }
  /** A shelf of rock with moss on it. `y` is its top. */
  function ledge(x: number, y: number, z: number, w: number, h: number, d: number, green = true) {
    box(x, y - h / 2, z, w, h, d, pick(ROCKS))
    if (!green) return
    box(x, y + 0.02, z, w + 0.45, Math.min(0.5, h * 0.17), d + 0.44, pick(MOSS))
    // What hangs over the edge.
    for (let k = 0; k < 3; k++) {
      const l = (0.2 + 0.5 * random()) * h
      box(x + (random() - 0.5) * w, y - l / 2, z + (random() > 0.5 ? 1 : -1) * d * 0.51, 0.5, l, 0.4, pick(MOSS))
    }
  }
  /** A rock in steps, `y` being its foot. */
  function crag(x: number, y: number, z: number, w: number, h: number, d: number) {
    const n = Math.max(1, Math.round(h / 3.41))
    for (let i = 1; i <= n; i++)
      ledge(x, y + (h * i) / n, z, w - random() * 0.2, h / n, d - random() * 0.2, i === n || random() > 0.7)
  }
  return { all, random, box, bunch, tree, palm, ledge, crag }
}
type Mason = ReturnType<typeof mason>

function cliffs({ random, box, bunch, tree, ledge }: Mason) {
  box(0, -14.69, 0, 72.5, 28.7, 113.9, 0x344f61)
  for (const { s, i, z, outer } of ridges)
    for (let j = 0; j < 5; j++) {
      const y = SHELVES[j + 1],
        h = y - SHELVES[j],
        face = outer + 0.66 + 1.12 * (4 - j) + random() * 0.3,
        start = 33.26 - Math.max(0, Math.abs(i - 5) - 3),
        falls = (i === 2 || i === 6 || i === 8) && (s > 0 || i !== 8)
      ledge((s * (start + face)) / 2, y, z, face - start, h + 0.12, 10.03, j > 0)
      if (falls) {
        box(s * (face + 0.6), y - h / 2, z, 0.5, h, 2.6, FALLS)
        continue
      }
      for (let k = -1; k <= 1; k++) if (j && random() > 0.25) bunch(s * face, y + 0.9, z + k * 3.1, 1.3 + random())
      if (j > 1 && random() > 0.25) tree(s * face, y, z + 2.3, 3.2 + 3.5 * random())
    }
  for (const s of [-1, 1])
    for (let j = 0; j < 5; j++)
      for (let i = -4; i <= 4; i++) {
        const y = SHELVES[j + 1],
          h = y - SHELVES[j],
          z = 59 + (4 - j) * 0.36 - Math.max(0, Math.abs(i) - 2) * 0.83 + random() * 0.3,
          // Nothing hangs over the pier and its doors.
          clear = s > 0 && i > 1 && i < 4 && j < 3
        ledge(s * i * 8.1, y, s * (z - 3.46), 8.12, h + 0.1, 6.92, j > 0 && !clear)
        if (j && !clear && random() > 0.39)
          bunch(s * i * 8.1 + 3 * random() - 1.5, y + 1, s * (z + 0.2), 1.8 + 1.1 * random())
      }
  // The falls on either side of the way in, each over its own shelves.
  for (const [x, y, z, w, d, low] of [
    [-18.2, 0.2, 59.8, 9.6, 8.4, -11.7],
    [-17.7, -11.8, 63.2, 10.2, 4.8, -20.6],
    [-18, -20.7, 67, 15.9, 5, -27],
    [4.6, -12.6, 62.3, 6.7, 7.2, -22.5],
    [4.5, -22.5, 65.8, 9.2, 6.2, -27],
  ]) {
    ledge(x, y, z - d / 2, w, y + 29.3, d, false)
    box(x, (y + low) / 2, z + 1.2, w * 0.58, y - low, 0.7, FALLS)
    for (const s of [-1, 1]) bunch(x + s * w * 0.42, y + 0.4, z - 0.6, 1.2)
  }
  // The doors, with the pier in front of them.
  box(21.3, -20.5, 61, 13.5, 9, 2.2, 0x164654)
  box(21.3, -21.7, 62.2, 6.4, 6.7, 0.5, 0x227a78)
  box(21.3, -16.9, 62, 14.5, 1.3, 2.7, 0x8b8a6a)
  for (const s of [-1, 1]) {
    box(21.3 + s * 4.4, -21.4, 62.1, 1.9, 7, 1.6, 0x9aa088)
    box(21.3 + s * 7.7, -22.6, 63, 3.2, 5, 3, s > 0 ? 0xb75231 : 0x126a87)
  }
  box(21.3, -25.2, 68.4, 8.7, 0.5, 14.2, 0xb46938)
  // And the stairs beside that, each step a block that goes down under the water.
  const { x, w, landing, foot, tread } = stairs,
    step = (top: number, z: number, d: number) => box(x, water + (top + foot) / 2, z, w, top - foot, d, 0xdcb988)
  step(quay.y - water, (landing.from + landing.to) / 2, landing.to - landing.from)
  for (const { z, top } of treads) step(top, z, tread)
}
function summit({ random, bunch, tree, palm, ledge, box }: Mason) {
  box(0, -0.05, 0, 76, 0.4, 117.8, 0x9b9a68)
  for (const { s, i, z, h, inner, outer } of ridges) {
    const w = outer - inner,
      n = Math.max(1, Math.round(h / 4.18)),
      light = s < 0 && i === 4
    if (h < 0.1) {
      for (let j = 0; j < 4; j++) bunch(s * (outer - 0.3), 0.2, z + (j - 1.55) * 2.6, 0.9 + j * 0.15)
      continue
    }
    for (let j = 0; j < n; j++) {
      const k = j / n,
        y = (h * (j + 1)) / n,
        far = outer - (light ? 2.73 : Math.min(w * 0.47, k * 6.16)),
        near = inner + (light ? Math.min(1.83, k * 2.88) : k * 3.44)
      ledge((s * (near + far)) / 2, y, z, far - near, h / n, 10.01)
      if (j === n - 1) continue
      if (random() > 0.35) bunch(s * far, y + 1.2, z + 2.4, 2.24)
      if (j % 2) tree(s * far, y + 0.4, z - 1.65, 4.1 + random() * 2.8)
    }
    if (light) continue
    const x = s * ((outer + inner) / 2 - 0.49)
    if (s > 0 && i === 8) tree(x, h, z, 13.5, true)
    else if (i % 3 !== 1) tree(x, h, z - 0.6, 5.7 + random() * 5)
    else palm(x, h, z, 6.4)
    if (i !== 3) tree(x - s * 1.36, h, z + 3, 3.7 + random() * 2.1)
  }
  for (const { x, z, w, d, h } of shoulders) {
    ledge(x, h, z, w, h, d)
    if (!x) continue
    palm(x - 0.9, h, z, 7.3)
    tree(x + 1.5, h, z + 1.6, 5)
  }
  for (const { x, z, h, r } of crests) {
    ledge(x, h, z, 2 * r, h, 2 * r)
    palm(x, h, z, 6.9 + r * 0.13)
  }
  ledge(-18, 3.3, 55.2, 7.8, 3.5, 5.4)
  tree(-18.4, 3.5, 54.9, 6.15)
}
/** The three arches over the way through the garden. */
function halls({ box, palm }: Mason) {
  for (const [z, w, h] of [
    [36, 12, 9],
    [-18, 14, 11],
    [-42, 15, 12],
  ]) {
    // prettier-ignore
    for (const s of [-1, 1]) {
      box(s * (w / 2 + 1), h / 2, z, 2.5, h, 3.6, 0xf5dfb3)
      box(s * (w / 2 + 3.2), h * 0.45, z, 2.4, h * 0.9, 3.9, 0xdcb988)
      box(s * (w / 2 + 11.3), 1.5, z, 13.6, 3, 2.2, 0x164654)
      palm(s * (w / 2 + 11.3), 3.1, z, 6.9)
    }
    box(0, h + 0.8, z, w + 6, 2.2, 2.9, 0x123644)
    box(0, h - 0.27, z, w + 6.8, 0.35, 3.4, 0xf8b742)
    box(0, h + 1.8, z, w + 6.8, 1, 3.4, 0x83bc41)
  }
}
/** Two boxes across each other for each band of the tower, which is round enough from here. */
function beacon({ box }: Mason) {
  const band = (low: number, high: number, r: number, color: number) => {
    for (const [a, b] of [
      [1.84, 0.77],
      [0.77, 1.84],
      [1.42, 1.42],
    ])
      // prettier-ignore
      box(lantern.x, lantern.floor + (low + high) / 2, lantern.z, r * a, high - low, r * b, color)
  }
  band(-0.5, 0.86, 5, 0x51686a)
  band(0.86, 2.48, 4.3, 0xf5dfb3)
  band(2.48, 5.81, 4, 0xe24830)
  band(5.81, 9.54, 3.7, 0xfff3d5)
  band(9.54, 13.02, 3.4, 0xe24830)
  band(13.02, 16.69, 3.1, 0xfff3d5)
  band(16.69, 18.5, 4.1, 0x18364a)
  band(18.5, 22.5, 2.6, 0xffc350)
  band(22.5, 23.3, 3.7, 0xe24830)
  band(23.3, 24.7, 2.4, 0x18364a)
  band(24.7, 26.2, 1, 0x18364a)
  band(26.2, 28, 0.25, 0xf8b742)
}

/** The rocks around the foot, on the side of the pier: middle, height over the water, size, and whether a tree stands on it or a palm. */
const CLIFFS: [x: number, z: number, h: number, w: number, d: number, tree?: 1][] = [
    [-53, 51.2, 10.36, 7.93, 12.42],
    [-45.7, 56.43, 16.81, 12.82, 13.15],
    [-41, 52.38, 23.19, 10.37, 9.77, 1],
    [-35.72, 59.42, 18.89, 13.16, 12.39],
    [-28.62, 61.31, 12.03, 9.88, 12.54],
    [-30.88, 56.98, 24.71, 9.76, 8.13, 1],
    [-24.72, 59.28, 21.13, 6.64, 8.54],
    [-23.26, 61.88, 12.81, 5.73, 6.01],
    [-11.95, 59.11, 19.24, 5.19, 9.76],
    [-8.02, 62.22, 11.29, 7.73, 10.52],
    [-2.89, 61.98, 6.72, 8.41, 9.19, 1],
    [0.02, 59.8, 15.23, 4.62, 4.72, 1],
    [9.24, 60.26, 12.67, 4.82, 7.05],
    [13.11, 58.56, 14, 4.71, 4.54, 1],
    [27.21, 58.24, 14.24, 6.37, 4.83],
    [33.36, 59.62, 9.96, 6.87, 8.44],
    [36.68, 55.41, 15.31, 9.51, 10.94, 1],
    [44.72, 48.21, 15.2, 9.01, 11.35],
    [45.77, 58.42, 5.81, 11.92, 10.31],
    [50.23, 50.4, 7.13, 8.38, 10.35],
  ],
  /** Those with sand around them: middle, size, height over the water. */
  SANDS = [
    [-58.21, 55.21, 9.12, 7.49, 2.46],
    [-51.63, 59.45, 10.33, 9.12, 3.02],
    [-44.7, 65.09, 9.19, 8.83, 4.12],
    [-37.74, 65.65, 10.42, 8.82, 6.12],
    [-30.94, 68.55, 7.11, 6.62, 2.62],
    [-25.26, 66.93, 6.3, 4.61, 4.11],
    [-9.44, 68.17, 6.19, 4.12, 3.42],
    [-3.13, 68.19, 7.13, 6.21, 1.24],
    [1.63, 66.77, 4.53, 4.29, 1.12],
    [9.08, 65.13, 6.11, 5.37, 1.87],
    [36.83, 63.24, 6.04, 6.7, 2.89],
    [42.78, 62.82, 7.89, 6.13, 2.26],
    [49.62, 61.84, 6.93, 9.18, 2.52],
    [54.11, 55.48, 9.13, 10.13, 1.67],
  ],
  /** Those along both sides. */
  FLANKS = [
    [-43.2, -44, 4.8, 7.8, 9.2],
    [-43.3, -26, 8.8, 11.8, 7.6],
    [-42.2, -17, 7.2, 10.9, 9.8],
    [-42.9, -7.9, 8.7, 8.5, 11.3],
    [-43.1, 19, 13.3, 9.6, 10.4],
    [43.1, -44.2, 4.4, 7.9, 6.9],
    [42.5, -25.8, 10.7, 11.8, 6.8],
    [41.5, -17.1, 7.4, 11, 9.8],
    [42.7, 19, 9.4, 9.6, 10.6],
  ]
function shore({ random, box, bunch, tree, palm, crag, ledge }: Mason) {
  for (const [x, z, h, w, d, tall] of CLIFFS) {
    const y = water + h
    crag(x, water - 3, z, w, h + 3, d)
    if (tall) tree(x, y, z, 4.3 + random() * 3.5)
    else palm(x, y, z, 4.4 + random() * 3.4)
    if (w < 6) continue
    bunch(x + w * 0.27, y + 1.27, z + d * 0.28, 1.8)
    bunch(x - w * 0.23, y + 1.26, z + d * 0.34, 1.7)
  }
  for (const [x, z, w, d, h] of SANDS) {
    box(x + Math.sign(x) * 0.6, water - 0.6, z + 0.7, w + 2.3, 3, d + 3.4, 0xf9dfa0)
    ledge(x, water + h, z, w, h, d)
    if (h > 1.61) palm(x, water + h, z, 3.9 + random() * 3.1)
  }
  for (const [x, z, h, w, d] of FLANKS) {
    crag(x, water - 2.6, z, w, h + 2.6, d)
    tree(x, water + h, z, 5.2)
  }
}

export function blocks() {
  const m = mason()
  for (const part of [cliffs, summit, halls, beacon, shore]) part(m)
  return m.all
}

export function farMountain() {
  const list = blocks(),
    shape = new BoxGeometry()
  shape.deleteAttribute('uv')
  shape.setAttribute('color', new Float32BufferAttribute(LIGHT.flatMap(v => Array(12).fill(v) as number[]), 3)) // prettier-ignore
  const mesh = new InstancedMesh(shape, new MeshBasicMaterial({ vertexColors: true, alphaHash: true }), list.length),
    at = new Matrix4(),
    color = new Color()
  list.forEach(([x, y, z, w, h, d, c], i) => {
    mesh.setMatrixAt(i, at.makeScale(w, h, d).setPosition(x, y, z))
    mesh.setColorAt(i, color.set(c).multiplyScalar(shine(c)))
  })
  mesh.name = 'The mountain from afar'
  return mesh
}
