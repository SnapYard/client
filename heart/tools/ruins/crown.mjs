// The same crown is moored at the start, locked to the walking shell at
// the end. All architecture here is above water. No chamber is drawn.
import { SetBuilder, bake, pi, turn, sides, tile, metal, light, stone, leaf, glass } from './workshop.mjs'
import {
  gold,
  deep,
  shell,
  teal,
  sea,
  blue,
  brass,
  jade,
  sand,
  ice,
  honey,
  lozenge,
  seal,
  fan,
  plume,
  brazier,
  keyIcon,
} from './jeweler.mjs'
import { ledge, crag, atEdge, bunch, tree, kettle } from './jungle.mjs'
import { plant, palm, vine } from './botany.mjs'
import { strand } from './strand.mjs'
import { cliffs, beacon, dock, waterStairs } from './coast.mjs'
import { floor } from './path.mjs'
import { ridges, shoulders, crests } from '../../sim/headland.mjs'
import { preserves } from '../../sim/grounds.mjs'
const { sin, cos, round, min, max } = Math

function summit(b) {
  for (const s of sides) {
    b.group(s === 1 ? 'East gardens' : 'West gardens')
    for (const r of ridges) {
      if (s !== r.s) continue
      const { i, z, inner, outer, h } = r,
        w = outer - inner
      if (h < 0.1) {
        for (let j = 0; j < 4; j++) bunch(b, s * (outer - 0.28), 0.21, z + (j - 1.55) * 2.61, 0.913 + j * 0.153)
        continue
      }
      const n = max(1, round(h / 4.18))
      for (let j = 0; j < n; j++) {
        const k = j / n,
          v = (h * (j + 1)) / n
        const cut = i === 4 && s < 0 ? 2.73 : min(w * 0.47, k * 6.16)
        const m = i === 4 && s < 0 ? min(1.83, k * 2.88) : k * 3.44
        const edge = outer - cut
        ledge(b, s * (inner + m + edge) * 0.5, v, z, edge - inner - m, h / n + 0.061, 10.015, true, true)
        if (j !== n - 1) {
          const a = s * (edge - 0.065)
          if (b.random() > 0.35) bunch(b, a, v + 1.19, z + 2.39, 2.24)
          if (j % 2) tree(b, a, v + 0.46, z - 1.65, 4.1 + b.random() * 2.84)
          if (b.random() > 0.4) b.place(a, v + 0.192, z, (s * pi) / 2, () => atEdge(b, 0, 0, 0.18, 7.76, true))
        }
        const x2 = inner + m
        if (j === 0 || j === n - 1) {
          b.place(s * x2, v + 0.17, z, (-s * pi) / 2, () => atEdge(b, 0, 0, 0.326, 8.362, true))
          for (const k of sides)
            bunch(b, s * (x2 - 0.25), v + 0.719, z + k * (0.38 + 3.15 * b.random()), 1.34 + b.random())
        }
      }
      const top = (outer + inner) * 0.5 - 0.49,
        x = s * top
      if (s === -1 && i === 4) continue
      if (s === 1 && i === 8) {
        tree(b, x, h + 0.05, z, 13.52, 2, true)
      } else if (i % 3 !== 1) {
        tree(b, x, h + 0.07, z - 0.62, 5.72 + b.random() * 5)
      } else {
        b.place(x, h + 0.12, z, -s * 0.63, () => palm(b, 0, 0, 0, 6.44, 3.55))
      }
      if (i !== 3) tree(b, x - s * 1.36, h + 0.07, z + 3.07, 3.74 + b.random() * 2.1, i === 2 ? 4 : 0)
      if (i % 3 === 1 || i === 3) {
        const lip = outer - min(w * 0.47, (1 - 1 / n) * 6.16)
        const a = s * (lip - 0.212)
        b.box(a, h + 0.235, z, 4.01, 0.119, 2.81, 0x58daca, glass)
        b.mark('cascade', a + 2.59 * s, h + 0.299, z, 2.39, max(0.015, h - h / n + 0.08), (-s * pi) / 2)
      }
    }
  }
  b.group('Windward trees')
  for (const { x, y = 0, z, w, d, h } of shoulders) {
    crag(b, x, y, z, w, h, d, true)
    if (x !== 0) {
      b.place(x, h, z, 0.4 * x, () => atEdge(b, 0, 0, Math.min(w, d) * 0.5, 6.1, true))
      palm(b, x - 0.93, h + 0.18, z, 7.35, 3.15)
      tree(b, x + 1.53, h + 0.161, z + 1.62, 4.98, z > 20 ? 1 : 3)
    }
  }
  for (const { x, z, h, r } of crests) {
    b.box(x, 0.5 * h, z, 2 * r, h, 2 * r, teal, tile, 0.25, 0.56)
    b.box(x, h - 0.224, z, r * 2 + 0.312, 0.266, 2 * r + 0.312, gold, metal, 0.064)
    b.box(x, h - 0.088, z, r * 2 + 0.326, 0.202, 2 * r + 0.32, 0x5b9c49, leaf, 0.075)
    b.place(x, h, z, x, () => palm(b, 0, 0, 0, 6.886 + r * 0.13, 3.4))
    for (let j = 0; j < 7; j++) {
      const a = (j * turn) / 7
      plant(b, x + 0.738 * r * sin(a), h, z + 0.731 * r * cos(a), 1.41, j % 2 === 1, false, 7)
    }
  }
}
function victoryArch(b, { w, h, z, act }) {
  b.group('Memory arch ' + act)
  b.place(0, 0, z, 0, () => {
    const color = [jade, 0xb75231, 0x126a87][act]
    for (const s of sides) {
      const x = s * (w * 0.5 + 1)
      b.box(x, h * 0.5, 0, 2.52, h, 3.64, shell, stone, 0.149, 1.13)
      b.box(x + s * 2.215, h * 0.456, 0, 2.44, h * 0.903, 3.89, sand, stone, 0.092, 0.91)
      for (const v of [0.541, h - 1.098, h - 0.662]) {
        b.box(x, v, 0, 2.989, 0.481, 4.063, teal, tile, 0.057)
        b.box(x, v + 0.268, 0, 3.112, 0.129, 4.237, gold, metal, 0.036)
      }
      for (const f of sides) {
        b.box(x, h * 0.492, f * 1.81, 1.517, h * 0.777, 0.193, color, tile, 0.05)
        b.box(x, h * 0.457, f * 1.911, 0.137, h * 0.631, 0.111, gold, metal)
        b.place(x, h * 0.419, f * 1.98, f === 1 ? 0 : pi, () => lozenge(b, 0, 0, 0.03, 0.55, 1.227, gold, metal, 0.095))
        b.place(x, h * 0.419, f * 2.017, f === 1 ? 0 : pi, () =>
          lozenge(b, 0, 0, 0.102, 0.381, 0.873, ice, light, 0.092),
        )
        b.mark('flag', x + s * 2.377, h * 0.798, 2.15 * f, 1.645, h * 0.482, color)
      }
      const u = s * (w * 0.5 + 11.3)
      b.box(u, 1.46, 0, 13.6, 2.92, 2.14, teal, tile, 0.14, 0.93)
      b.box(u, 2.645, 0, 13.75, 0.209, 2.25, brass, metal, 0.051)
      b.box(u, 2.941, 0, 13.94, 0.279, 2.41, sand, stone, 0.061)
      for (let j = -2; j <= 2; j++) {
        const a = u + j * 2.546
        b.box(a, 1.426, 0, 1.931, 1.8, 2.214, j % 2 ? jade : blue, tile, 0.065)
        plant(b, a, 3.03, 0, 1.347, j === -1, false, 6)
      }
      for (let j = 0; j < 2; j++) brazier(b, x + s * (5 + j * 8), 3.114, 0, 1.213)
      palm(b, u, 3.131, 0, 6.93, 3.14)
    }
    b.box(0, h + 0.835, 0, w + 6, 2.282, 2.872, deep, tile, 0.154, 0.886)
    for (const [v, t, c, m] of [
      [-0.269, 0.32, gold, metal],
      [0.15, 0.39, teal, tile],
      [1.53, 0.312, honey, metal],
      [1.901, 0.503, blue, stone],
      [2.223, 0.226, 0x83bc41, leaf],
    ]) {
      b.box(0, h + v, 0, w + 6.78, t, 3.41, c, m, 0.045, 0.537)
    }
    for (const s of sides)
      b.place(0, h + 0.691, s * 1.59, s > 0 ? 0 : pi, () => {
        for (const j of sides)
          for (let k = 0; k < 7; k++) {
            plume(b, j * (2.136 + 0.845 * k), -0.257, 0.025, 0.717, 1.126, -j * 0.572, k % 2 ? color : teal, true, true)
          }
        fan(b, 0, 0.488, -0.154, 2.57, 9, 1.396, [jade, color, sea], true)
        seal(b, 0, 0, 0.407, 1.833, color)
        if (act === 0) keyIcon(b, 0, 0, 0.82, 0.78)
        else if (act === 1) lozenge(b, 0, 0, 0.833, 0.931, 1.097, gold, metal, 0.123)
        else for (const j of sides) plume(b, 0.08 * j, -0.461, 0.842, 0.566, 1.212, -j * 0.772, sea)
        for (const j of sides) vine(b, (w * 0.5 + 1.72) * j, 1.73, 0.475, 3.2, 0.336, true)
      })
  })
}
function walkable(b) {
  // The foredeck slides up through a separate shaft. The cut line sits in
  // the groove between the coral landing and the arcade above the garden.
  floor(b, 'Garden paving', -38, 38, -45.017, 59, -0.003, {
    step: 3.255,
    color: 0xe6c890,
    runner: 5.331,
    samples: 4,
    medallion: [-2.25, 1.6, 4.45],
  })
  floor(b, 'Lookout', -23.68, 23.68, -59.02, -45.02, 0, {
    step: 1.88,
    color: 0x629294,
    runner: 0,
    samples: 8,
    medallion: [16.8, -53.34, 3.41],
  })

  b.group('Wing overlooks')
  for (const s of sides) {
    b.box(30.86 * s, -0.082, -52.019, 14.354, 0.148, 14.02, 0x7bab49, leaf, 0.117, 1.18)
    if (s === 1)
      for (const a of [-1, 1]) {
        const z = -52.019 + a * 5.91
        b.box(0, 0.019, z, 47.26, 0.044, 0.347, blue, tile)
        b.box(0, 0.043, z, 47.28, 0.023, 0.108, honey, metal)
      }
  }
  helpers(b)
}
function helpers(b) {
  b.group('Forecastle')
  for (const s of sides) {
    for (let j = 0; j <= 16; j++) {
      const x = 4.543 * (j - 8)
      const v = s * 58.89
      b.box(x, 0.461, v, 4.534, 0.911, 0.295, teal, tile, 0.05)
      b.box(x, 0.922, v, 4.529, 0.152, 0.346, sand, stone, 0.032)
      b.box(x, 1.079, v, 4.556, 0.155, 0.372, gold, metal, 0.031)
      b.box(x + 2.234, 1.097, v, 0.302, 0.327, 0.435, deep, tile, 0.046)
    }
    for (let j = 0; j < 24; j++) {
      const z = (j - 11.5) * 4.912
      b.box(37.81 * s, 0.55, z, 0.462, 1.171, 4.91, shell, stone, 0.043)
      b.box(37.81 * s, 1.219, z, 0.526, 0.173, 4.91, gold, metal)
    }
    for (let i = -1; i <= 1; i++) kettle(b, 24 * s, 0, 32 * i, 1.832)
    for (const x of [-18, -10, -3, 3, 10, 18]) {
      if (s === 1 || (x > 0 && x < 17)) continue
      plant(b, x, 0.23, -58.99, 1.47, x === -3, false, 8)
    }
    for (let k = 0; k < 3; k++) {
      const x = 16.8 + s * (4.761 + k * 1.483)
      b.box(x, 0.303, -58.971, 1.524, 0.66, 1.063, teal, tile, 0.105)
      b.box(x, 0.648, -58.941, 1.545, 0.12, 1.126, gold, metal, 0.04)
      plant(b, x, 0.746, -58.927, 0.82 + 0.227 * k, k === 0, false, 12)
    }
  }
}
export function crown() {
  const b = new SetBuilder('crown', {
    sun: [-0.618, 0.788, 0.443],
    key: [1.659, 1.42, 1.046],
    sky: [0.474, 0.647, 0.894],
    mobile: true,
  })
  b.bank = []
  walkable(b)
  cliffs(b)
  dock(b)
  summit(b)
  for (const arch of preserves) victoryArch(b, arch)
  beacon(b)
  strand(b)
  waterStairs(b)
  return b
}
if (import.meta.url === new URL(process.argv[1], 'file:///').href) bake(crown())
