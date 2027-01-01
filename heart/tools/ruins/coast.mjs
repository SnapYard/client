import { pi, turn, sides, slate, tile, wood, metal, light, stone, leaf, glass, tint } from './workshop.mjs'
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
  pearl,
  ice,
  honey,
  bronze,
  lozenge,
  seal,
  fan,
  plume,
} from './jeweler.mjs'
import { ledge, choose, atEdge, bunch, tree, kettle } from './jungle.mjs'
import { vine } from './botany.mjs'
import { water, quay, stairs, treads, ridges, lantern } from '../../sim/headland.mjs'
const { sin, cos, max, min, abs } = Math

// Deep slits under overhanging stone sunshades admit daylight. What looks
// almost open at a distance has a continuous grille behind the uprights.
function windows(b, x, y, z, w, h, count = 6) {
  const dark = 0x11333c
  b.box(x, y + h * 0.5, z, w, h, 0.36, dark, slate)
  b.box(x, y + h * 0.5, z + 0.172, w - 0.34, h - 0.563, 0.24, 0x144956, tile)
  for (let i = 0; i < count; i++) {
    const u = x + ((i - (count - 1) / 2) * w) / count
    b.box(u, y + h * 0.63, z + 0.311, (w / count) * 0.536, h * 0.69, 0.109, 0x286875, tile)
    b.box(u, y + h * 0.49, z + 0.453, 0.156, h * 0.88, 0.24, gold, metal, 0.013)
    b.box(u, y + h * 0.28, z + 0.572, 0.29, h * 0.49, 0.198, teal, tile)
  }
  for (let j = 0; j < 3; j++) b.box(x, y + h * (0.18 + j * 0.309), z + 0.422, w, 0.126, 0.184, 0x56948a, metal)
  for (const s of sides) {
    const X = x + s * w * 0.5
    b.box(X, y + h * 0.5, z + 0.647, 0.78, h, 0.924, teal, tile, 0.046)
    b.box(X, y + h * 0.5, z + 1.142, 0.33, h, 0.103, brass, metal)
    b.box(X, y + h * 0.92, z + 0.775, 1.04, 0.695, 1.031, sand, stone, 0.057)
    b.box(X, y + 0.376, z + 0.763, 1.12, 0.772, 1.175, sand, stone, 0.058)
  }
  for (const [v, c, g] of [
    [-0.21, teal, 0.39],
    [0, gold, 0.132],
    [h - 0.2, brass, 0.132],
    [h + 0.259, blue, 0.597],
    [h + 0.75, 0x80b43f, 0.362],
  ]) {
    b.box(x, y + v, z + 0.761, w + (v > 1 ? 2.56 : 1.84), g, 1.6, c, c === brass || c === gold ? metal : stone, 0.052)
  }
  b.disc(x, y + h - 0.26, z + 1.775, 0.682, 0.211, gold, metal, 8)
  b.disc(x, y + h - 0.26, z + 1.842, 0.475, 0.236, sea, tile, 8)
  lozenge(b, x, y + h - 0.26, z + 1.891, 0.196, 0.331, ice, light)
  atEdge(b, x, y + h + 0.86, z + 1.6, w * 0.83, false)
}
// Each channel can be traced to the high catchment, from one little pool
// down to the next. The lip is above the lower course so the arc clears it.
function falls(b, x, y, z, w, bottom, dir) {
  const s = dir < 0 ? -1 : 1
  const dx = dir === 0 ? 0 : 1
  b.box(
    x - dx * 0.75 * s,
    y - 0.089,
    z - (1 - dx) * 0.71,
    dx ? 3.65 : w + 0.18,
    0.231,
    dx ? w + 0.18 : 3.65,
    0x56d2de,
    glass,
  )
  for (const edge of sides) {
    const xx = x + edge * (1 - dx) * (w * 0.5 + 0.241),
      zz = z + edge * dx * (w * 0.5 + 0.241)
    b.box(
      xx - s * dx * 0.85,
      y - 0.083,
      zz - 0.82 * (1 - dx),
      dx ? 3.996 : 0.524,
      0.7,
      dx ? 0.524 : 3.996,
      0x416e6c,
      slate,
      0.083,
    )
    b.box(xx + s * dx * 0.849, y + 0.237, zz + 0.848 * (1 - dx), 0.713, 0.24, 0.718, 0x9bc24d, leaf, 0.046)
  }
  b.mark('cascade', x + s * 1.22 * dx, y + 0.027, z + (1 - dx) * 1.22, w, bottom, dx ? (-s * pi) / 2 : pi)
}
// Heavy wet blocks at sea level break up into thinner sunbaked ledges as
// they approach the rim. Seams stagger along the length of the whole shell.
export function cliffs(b) {
  const depths = [-29.12, -22.83, -17.81, -11.43, -5.64, -0.219]
  b.group('Basalt keel')
  b.box(0, -14.69, 0, 72.53, 28.72, 113.87, 0x344f61, slate, 0.655, 0.18, 8)
  for (const s of sides) {
    b.group(s > 0 ? 'Light cliffs' : 'Mist cliffs')
    for (const { s: side, i, outer, z } of ridges) {
      if (s !== side) continue
      const cascade = (i === 2 || i === 6 || i === 8) && (s > 0 || i !== 8)
      const x = outer + 0.66
      for (let j = 0; j < 5; j++) {
        const y = depths[j + 1],
          h = y - depths[j]
        const face = x + 1.12 * (4 - j) + b.random() * 0.327
        const start = 33.26 - max(0, abs(i - 5) - 3)
        const w = face - start,
          d = 10.03
        const growing = j > 0 || b.random() < 0.58
        ledge(b, s * (start + w * 0.5), y, z, w, h + 0.124, d, growing)
        const Y = y + 0.136
        const isVoid = j === 2 && i % 3 === 1
        if (isVoid) {
          b.place(face * s, y - h + 0.473, z, (s * pi) / 2, () => windows(b, 0, 0, 0.047, 7.42, h - 1.2, 6))
        } else if (!cascade || j === 4) {
          for (let k = 0; k < 3; k++) {
            const f = b.random(),
              dr = 0.76 + f * 1.42,
              dz = z + (k - 1) * 3.124 + 1.1 * b.random() - 0.551
            if (f > 0.575) {
              ledge(b, s * (face - 0.059), y - h * 0.57, dz, dr, 0.315 * h, 1.97 + 0.864 * f, true)
              if (k % 2) bunch(b, face * s, y - h * 0.562 + 0.469, dz, 0.86 + 0.27 * b.random())
            }
            if (j > 0 && f > 0.416) bunch(b, s * (face - 0.091), Y + 0.89, dz, 1.28 + 1.149 * b.random())
          }
          if (j > 1 && b.random() > 0.25) tree(b, s * (face - 0.134), Y, z + 2.347, 3.16 + 3.49 * b.random())
          if (growing && b.random() > 0.437)
            b.place(s * face, Y, z, (s * pi) / 2, () => atEdge(b, 0, 0, 0.17, 7.2, j === 3))
        }
        if (cascade && j % 2 === 1)
          falls(b, face * s, Y + 0.064, z, 1.86 + 1.06 * b.random(), j === 1 ? water - 0.156 : depths[2] + 0.14, s)
      }
      if (cascade) falls(b, (x - 0.916) * s, 0.386, z, 2.93, depths[4] + 0.14, s)
    }
  }
  for (const s of sides) {
    b.group(s > 0 ? 'Foothills' : 'Sea wall')
    b.place(0, 0, 0, s < 0 ? pi : 0, () => {
      for (let j = 0; j < 5; j++)
        for (let i = -4; i <= 4; i++) {
          const y = depths[j + 1],
            h = y - depths[j],
            x = i * 8.1
          const z = 59.01 + (4 - j) * 0.357 - max(0, abs(i) - 2) * 0.83 + 0.33 * b.random()
          const byDock = s === 1 && x > 11 && x < 31 && j < 3
          const lip = byDock ? min(z, 59.26) : z
          ledge(b, x, y, lip - 3.46, 8.12, h + 0.103, 6.92, j > 0 && !byDock)
          if (byDock) continue
          if ((i === -1 || i === 0) && j === 3) {
            windows(b, x, y - h + 0.56, lip + 0.239, 7.18, h - 1.19, 5)
            continue
          }
          const ox = x + 3 * b.random() - 1.5
          if (j > 0 && !(s === -1 && j === 4) && b.random() > 0.388)
            bunch(b, ox, y + 1.08, lip + 0.248, 1.8 + 1.17 * b.random())
          if (j > 0 && b.random() > 0.496) atEdge(b, ox, y + 0.17, lip + 0.377, 6.6, false)
          if (b.random() > 0.5) ledge(b, ox + 0.32, y - h * 0.26, lip, 3.92, 0.414 * h, 1.48, j > 0)
        }
    })
  }
}

/** A post of the pier, with its lantern if it is `lit`. */
function post(b, x, y, z, lit) {
  b.cyl(x, y - 2.46, z, 0.401, 7.63, 0x68432b, wood, 10)
  for (const dy of [-1.15, -0.521, 0.38, 1.03, 1.367]) {
    b.cyl(x, y + dy, z, 0.428, 0.212, dy === 1.367 ? gold : blue, metal, 10)
  }
  if (!lit) return
  b.cyl(x, y + 1.74, z, 0.299, 0.62, 0xffb34a, light, 8, 0.193)
  b.cyl(x, y + 2.128, z, 0.446, 0.22, blue, metal, 8, 0.123)
  b.mark('halo', x, y + 1.743, z, 1.48, 0xffb548, 0.388)
}
// The way up for whoever comes swimming, of the same blocks and pale slabs as the threshold, with a lantern at its foot.
export function waterStairs(b) {
  b.group('The water stairs')
  const { x, w, landing, foot, tread } = stairs,
    edge = quay.x - quay.w / 2 + 0.03,
    wet = 0xbfa57c
  b.place(0, water, 0, 0, () => {
    const top = quay.y - water,
      deep = landing.to - landing.from,
      z = (landing.from + landing.to) / 2,
      wide = edge - (x - w / 2),
      middle = edge - wide / 2
    const block = (x, top, z, w, d) => b.box(x, (top + foot) / 2, z, w, top - foot, d, 0x426275, slate, 0.05, 0.9)
    block(middle, top - 0.1, z, wide - 0.1, deep - 0.06)
    b.box(middle, top - 0.235, z, wide - 0.02, 0.2, deep, blue, tile, 0.04)
    b.box(middle, top - 0.14, z, wide + 0.03, 0.045, deep + 0.03, gold, metal, 0.012)
    b.box(middle, top - 0.06, z, wide, 0.12, deep, sand, stone, 0.034, 1.2)
    for (const t of treads) {
      block(x, t.top - 0.07, t.z, w - 0.16, tread + 0.02)
      b.box(x, t.top - 0.115, t.z + 0.012, w - 0.1, 0.03, tread + 0.04, brass, metal, 0.008)
      b.box(x, t.top - 0.05, t.z + 0.014, w, 0.1, tread + 0.05, t.top > 0.2 ? sand : wet, stone, 0.026, 1.6)
      // A tile in the side of each that is dry, as around the doors.
      if (t.top > 0.3) b.box(x - w / 2 + 0.075, t.top - 0.3, t.z, 0.05, 0.25, tread * 0.62, teal, tile, 0.012)
    }
  })
  post(b, stairs.post.x, quay.y, stairs.post.z, true)
}

export function dock(b) {
  b.group('The landing')
  const { x, y, z, w, end } = quay
  const span = end - z
  const pal = [0xb46938, 0xc5824a, 0xb36c3c, 0xcc8046, 0xbb7447]
  const ink = 0x3e3433
  for (const s of sides) {
    b.box(x + s * 2.96, y - 0.73, z + span * 0.5, 0.61, 0.92, span + 0.85, ink, wood, 0.063)
    b.box(x + s * 4.11, y - 0.41, z + span * 0.5, 0.29, 0.72, span + 0.41, ink, wood, 0.039)
    b.box(x + s * 4.24, y - 0.236, z + span * 0.5, 0.094, 0.196, span + 0.61, brass, metal, 0.021)
  }
  for (let f = 0; f < 30; f++) {
    const v = z + ((f + 0.5) * span) / 30
    b.box(x, y - 0.158, v, w - 0.04, 0.313, span / 30 - 0.016, choose(b, pal), wood, 0.038, 1.15)
    for (const s of sides) {
      b.cyl(x + s * 2.96, y - 0.005, v, 0.051, 0.026, ink, metal, 8)
      if (f % 3 === 1) b.box(x + s * 0.91, y + 0.014, v, 0.091, 0.021, 0.393, pearl, metal, 0.008)
    }
  }
  for (let i = 0; i < 4; i++)
    for (const s of sides) {
      const a = x + 4.017 * s,
        v = z + 0.42 + (i * (span - 0.85)) / 3
      post(b, a, y, v, s > 0 || i !== 2)
      if (i < 3 && (s > 0 || i === 0)) {
        const P = j => [a, y + 1.022 - 0.464 * sin((pi * j) / 7), v + (j * (span - 0.85)) / 21]
        for (let k = 0; k < 7; k++) b.beam(P(k), P(k + 1), 0.08, 0.08, sand, wood)
      }
    }
  // The only opening lands at a stone threshold. The seam between the two
  // copper panels is the transfer point into the raised sun court.
  b.place(x, y, z, 0, () => {
    b.box(0, -0.618, -1.6, 13.24, 1.22, 5.03, blue, tile, 0.14)
    b.box(0, -0.116, -0.579, 10.7, 0.216, 2.774, sand, stone, 0.044)
    b.box(0, 4.47, -1.25, 13.54, 8.98, 2.21, teal, slate, 0.16, 1.05)
    b.box(0, 3.88, -0.123, 7.08, 7.92, 0.476, deep, tile, 0.11)
    b.box(0, 7.96, 0.525, 14.43, 1.12, 2.57, sand, stone, 0.11)
    b.box(0, 7.41, 0.477, 14.58, 0.206, 2.69, gold, metal, 0.047)
    b.box(0, 8.61, 0.56, 15.91, 0.63, 2.75, blue, tile, 0.091)
    b.box(0, 9.089, 0.563, 16.26, 0.347, 3.02, 0x76ae3b, leaf, 0.071)
    for (const s of sides) {
      b.group('Copper leaf ' + s, { movable: true })
      b.box(s * 1.624, 3.32, 0.135, 3.194, 6.74, 0.42, jade, tile, 0.045, 2.12)
      for (let j = 0; j < 5; j++)
        b.box(
          s * (0.333 + j * 0.598),
          3.41,
          0.358,
          0.573,
          6.67,
          0.054,
          tint(0x227a78, 0.8 + b.random() * 0.25),
          tile,
          0.023,
        )
      for (const j of [1, 5.9]) b.box(s * 1.585, j, 0.423, 3.09, 0.179, 0.105, brass, metal, 0.021)
      b.box(s * 0.132, 3.382, 0.457, 0.139, 6.75, 0.183, gold, metal, 0.027)
      // Two halves of the rising sun separate at the middle seam.
      const theta = s === 1 ? 0 : pi
      for (let j = 0; j < 12; j++) {
        const a = theta + ((j + 0.5) / 12 - 0.5) * pi
        const pos = [1.207 * cos(a), 3.438 + 1.207 * sin(a)]
        plume(b, ...pos, 0.451, 0.42, 0.801 + 0.238 * (j % 2), a - pi / 2, [sea, teal, blue][j % 3])
        b.disc(1.023 * cos(a), 3.438 + 1.023 * sin(a), 0.554, 0.053, 0.122, honey, metal, 8)
        if (j > 1 && j < 10)
          lozenge(b, 2.361 * cos(a), 3.438 + 2.361 * sin(a), 0.451, 0.062, 0.116, j % 2 ? gold : brass, metal, 0.058)
      }
      for (const [r, v, c, m, z] of [
        [0.017, 0.714, blue, tile, 0.539],
        [0.706, 0.869, gold, metal, 0.582],
        [0.813, 0.96, teal, tile, 0.57],
        [0.946, 1.133, bronze, metal, 0.533],
        [1.126, 1.196, honey, metal, 0.54],
      ]) {
        b.arc(0, 3.438, z, r, v, 0.144, c, m, 22, theta - 1.537, theta + 1.537, 0.016)
      }
      b.relief(
        0,
        3.438,
        0.59,
        [
          [0.036 * s, 0.678],
          [0.476 * s, 0],
          [0.036 * s, -0.678],
        ],
        0.057,
        gold,
        metal,
      )
      b.relief(
        0,
        3.438,
        0.611,
        [
          [0.065 * s, 0.504],
          [0.379 * s, 0],
          [0.065 * s, -0.504],
        ],
        0.051,
        ice,
        light,
      )
      for (const j of [1, 5.9])
        for (let k = 0; k < 6; k++) b.disc(s * (0.341 + 0.509 * k), j, 0.526, 0.059, 0.063, pearl, metal, 10)
      for (let k = 0; k < 5; k++) {
        b.box(s * (0.333 + 0.598 * k), 0.498, 0.415, 0.043, 0.722, 0.049, brass, metal)
        lozenge(b, s * (0.333 + 0.598 * k), 0.595, 0.471, 0.121, 0.173, gold, metal, 0.069)
        lozenge(b, s * (0.333 + 0.598 * k), 6.335, 0.45, 0.124, 0.188, gold, metal, 0.064)
      }
      b.group('Harbor post ' + s)
      b.box(s * 4.43, 3.53, 0.46, 1.87, 7.06, 1.54, shell, stone, 0.126, 2.14)
      b.box(s * 4.43, 3.765, 1.254, 1.326, 6.28, 0.183, teal, tile, 0.087)
      for (const j of [0.481, 6.76]) {
        b.box(s * 4.43, j, 0.595, 2.4, 0.879, 2.03, blue, tile, 0.095)
        b.box(s * 4.43, j + 0.293, 0.606, 2.55, 0.21, 2.08, gold, metal, 0.038)
      }
      b.box(s * 3.402, 3.542, 0.988, 0.155, 7.235, 0.208, ice, light)
      for (let j = 0; j < 3; j++)
        lozenge(b, s * 4.43, 2.29 + 1.461 * j, 1.44, 0.39, 0.575, j === 1 ? ice : gold, j === 1 ? light : metal, 0.16)
      b.box(s * 2.947, 6.912, 1.18, 5.84, 0.421, 0.563, teal, tile, 0.064)
      b.box(s * 2.985, 6.923, 1.449, 5.78, 0.12, 0.097, gold, metal, 0.024)
      b.lamp(3.11 * s, 2.24, 2.35, 4.5, 0xffb76f, 1.46)
      vine(b, s * 5.496, 9.186, 2.062, 3.92, 0.35, true)
      kettle(b, s * 3.219, 0.045, 1.17, 0.57)
    }
    seal(b, 0, 7.426, 1.946, 1.34)
    fan(b, 0, 7.613, 1.877, 2.26, 9, 1.345, undefined, true)
    lozenge(b, 0, 7.412, 2.316, 0.46, 0.685, ice, light, 0.126)
    b.mark('halo', 0, 7.423, 2.36, 3.67, 0x80ffca, 0.33)
    b.lamp(0, 8.9, 3.22, 4.6, 0x55fff2, 0.74)
  })
}
export function beacon(b) {
  const { x, z, floor: y } = lantern
  b.group('Fresnel light')
  b.place(x, y, z, 0, () => {
    b.cyl(0, 0, 0, 5.54, 0.96, 0x51686a, slate, 16, 5.17)
    const red = 0xe24830,
      cap = 0x18364a
    b.lathe(
      0,
      0,
      0,
      [
        [0.39, 4.65, cap, tile],
        [0.86, 4.54, brass, metal],
        [1.143, 4.463, shell, stone],
        [2.48, 4.128, red, tile],
        [5.81, 3.86, 0xfff3d5, tile],
        [9.54, 3.54, red, tile],
        [13.02, 3.26, 0xfff3d5, tile],
        [16.69, 2.947, cap, tile],
        [17.83, 4.152, sand, stone],
        [18.03, 4.236, cap, tile],
        [18.46, 4.236, gold, metal],
        [18.57, 4.278],
      ],
      16,
      pi / 16,
    )
    for (let i = 0; i < 16; i++) {
      b.place(0, 0, 0, (i * turn) / 16, () => {
        for (const j of [0, 1, 2])
          if ((i + j) % 4 === 0) {
            const r = 3.797 - j * 0.637
            b.box(0, 4.23 + j * 6.94, r, 0.98, 1.664, 0.523, cap, metal, 0.082)
            b.box(
              0,
              4.36 + j * 6.94,
              r + 0.263,
              0.556,
              1.13,
              0.147,
              j === 2 ? pearl : 0x5eacb3,
              j === 2 ? light : glass,
              0.036,
            )
            b.box(0, 3.4 + j * 6.94, r + 0.286, 1.182, 0.211, 0.623, sand, stone, 0.017)
          }
        b.box(0, 19.378, 3.914, 0.134, 1.603, 0.157, cap, metal)
        b.box(0, 20.17, 3.914, 1.594, 0.154, 0.142, brass, metal)
        if (i % 2 === 0) b.box(0, 20.54, 2.827, 0.243, 4.15, 0.291, deep, metal)
      })
    }
    b.cyl(0, 20.46, 0, 2.481, 4.1, 0xd47929, glass, 12)
    for (let j = 0; j < 8; j++)
      b.cyl(0, 18.93 + 0.431 * j, 0, 2.52 + 0.212 * sin((j * pi) / 8), 0.381, 0xffc350, light, 12)
    b.lathe(
      0,
      0,
      0,
      [
        [22.48, 3.58, cap, tile],
        [22.94, 3.76, brass, metal],
        [23.155, 3.66, red, tile],
        [25.625, 0.886, cap, tile],
        [26.25, 0.479, gold, metal],
        [28.21, 0.106],
      ],
      16,
      pi / 16,
    )
    b.mark('halo', 0, 20.52, 0, 13.966, 0xffba53, 0.65)
    for (const s of sides) b.box(s * 0.59, 27.88, 0, 1.72, 0.207, 0.22, gold, metal)
    b.lamp(0, 20.72, 0, 7.25, 0xff9626, 3)
  })
}
