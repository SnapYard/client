import { pi, turn, sides, metal, tile, light, tint } from './workshop.mjs'
import { jade, teal, blue, deep, gold, honey, bronze, brass, pearl, lozenge, plume, star, belt } from './jeweler.mjs'
import { rosette, floor } from './path.mjs'
import {
  black,
  lapis,
  indigo,
  porcelain,
  periwinkle,
  opal,
  V,
  mosaic,
  manta,
  lantern,
  shellPillar,
  ceiling,
} from './tide.mjs'
import { archZ, laneX, forkZ, facing, footprint } from '../../sim/lock-layout.mjs'
const { cos, sin } = Math

// Four reliefs in a brass memory wheel. The crescent is a continuous
// silhouette with a bevel and the sleeping owl has two articulated eyes.
function crescent(b) {
  const p = (a, r, f) => [cos(a) * r + 0.69 * f, sin(a) * r + 0.37 * f, 0.993]
  const k = Math.atan2(0.37, 0.69),
    R = 1.411,
    r = 1.278,
    L = Math.hypot(0.37, 0.69)
  const left = Math.acos((R * R + L * L - r * r) / (2 * R * L))
  const right = Math.acos((R * R - L * L - r * r) / (2 * r * L))
  for (let i = 0; i < 40; i++) {
    const a = t => k + left + (t * (turn - 2 * left)) / 40
    const c = t => k + right + (t * (turn - 2 * right)) / 40
    const o = p(a(i), R, 0),
      q = p(a(i + 1), R, 0)
    const u = p(c(i), r, 1),
      v = p(c(i + 1), r, 1)
    const f = i === 0 ? [o, q, v] : i === 39 ? [o, q, u] : [o, q, v, u]
    b.face(f, 0xd3ffff, light, [0, 0, 1])
    for (const [z, d] of [
      [q, o],
      [u, v],
    ])
      b.face([z, d, [d[0], d[1], 0.814], [z[0], z[1], 0.814]], porcelain, metal)
  }
  for (const [x, y, u] of [
    [0.861, 0.356, 0.356],
    [0.213, 1.271, 0.192],
    [1.222, -0.576, 0.153],
    [0.205, -0.313, 0.078],
    [-0.23, 0.51, 0.064],
  ]) {
    star(b, x, y, 1.031, u, u * 0.259, 4, honey, light, 0.072)
  }
}
function face(b, k) {
  const { ink, rim, pearl: starLight } = facing[k]
  b.group('memory' + k, { movable: true })
  b.disc(0, 0, 0.628, 2.448, 0.406, blue, tile, 48)
  b.arc(0, 0, 0.751, 2.052, 2.489, 0.205, gold, metal, 48, 0, turn, 0.043)
  b.arc(0, 0, 0.846, 2.173, 2.387, 0.097, black, tile, 48)
  b.arc(0, 0, 0.861, 2.021, 2.106, 0.092, rim, light, 48)
  b.disc(0, 0, 0.838, 2.018, 0.117, tint(ink, 0.81), tile, 48)
  for (let i = 0; i < 24; i++)
    b.place(
      0,
      0,
      0,
      0,
      () => {
        b.box(0, 2.458, 0.663, 0.223, 0.288, 0.31, i % 3 ? brass : gold, metal, 0.053)
        lozenge(b, 0, 2.284, 0.893, 0.079, 0.103, i % 3 ? gold : starLight, i % 3 ? metal : light, 0.036, 0.24)
        b.disc(0, 1.893, 0.883, i % 3 ? 0.027 : 0.073, 0.042, i % 3 ? gold : rim, i % 3 ? metal : light, 8)
      },
      0,
      (turn * i) / 24,
    )
  if (k === 0) {
    for (let i = 0; i < 12; i++)
      b.place(
        0,
        0,
        0,
        0,
        () => {
          const l = i % 2 ? 0.611 : 0.861
          lozenge(b, 0, 0.889 + l * 0.5, 0.934, 0.251, l * 0.5, gold, metal, 0.103, 0.133)
          lozenge(b, 0, 0.904 + l * 0.5, 1.021, 0.143, l * 0.41, rim, light, 0.092)
        },
        0,
        (turn * i) / 12,
      )
    b.disc(0, 0, 0.944, 1.007, 0.162, brass, metal, 28)
    b.arc(0, 0, 1.03, 0.839, 0.955, 0.128, rim, light, 28)
    b.disc(0, 0, 1.05, 0.765, 0.148, starLight, light, 28)
  } else if (k === 1) crescent(b)
  else if (k === 2) {
    b.box(0, -0.256, 0.967, 2.366, 2.026, 0.281, periwinkle, tile, 0.134)
    for (let j = -1; j <= 1; j++) lozenge(b, j * 0.327, -0.954, 1.144, 0.133, 0.21, 0xffcc85, metal, 0.066, 0.239)
    for (const s of sides) {
      b.relief(
        0,
        0,
        1.046,
        [
          [0.219 * s, 0.746],
          [1.261 * s, 1.382],
          [1.095 * s, 0.198],
        ],
        0.24,
        0xb38add,
        tile,
        0.144,
      )
      b.disc(0.57 * s, 0.059, 1.148, 0.636, 0.138, bronze, metal, 18)
      b.disc(0.57 * s, 0.059, 1.241, 0.551, 0.125, 0xffd888, light, 22)
      plume(b, s * 1.093, 0.113, 1.156, 0.571, 1.321, pi + s * 0.121, periwinkle, true)
      b.beam([0.055 * s, 0.682, 1.255], [0.924 * s, 0.91, 1.157], 0.121, 0.13, honey, metal, 0.027)
    }
    b.relief(
      0,
      0,
      1.39,
      [
        [-0.256, -0.302],
        [0.256, -0.302],
        [0, -0.783],
      ],
      0.119,
      0xff9231,
      light,
      0.17,
    )
  } else {
    b.box(0, 0, 1.032, 0.829, 1.125, 0.243, pearl, light, 0.074)
    b.arc(0, 0.783, 1.081, 0.21, 0.335, 0.172, gold, metal, 16)
    b.relief(
      0,
      0,
      1.143,
      [
        [-0.731, 0.466],
        [0.731, 0.466],
        [0.446, 0.746],
        [-0.446, 0.746],
      ],
      0.146,
      brass,
      metal,
      0.097,
    )
    b.box(0, -0.586, 1.091, 1.258, 0.219, 0.221, gold, metal, 0.065)
    lozenge(b, 0, -0.803, 1.131, 0.163, 0.343, honey, metal, 0.078, 0.147)
    for (const s of sides) {
      b.box(s * 0.483, -0.05, 1.121, 0.117, 1.079, 0.182, gold, metal, 0.035)
      for (let n = 0; n < 2; n++) {
        const angle = s < 0 ? pi : 0,
          R = 0.978 + n * 0.493
        b.arc(
          0,
          0,
          1.079,
          R - 0.074,
          R + 0.089,
          0.176,
          n ? rim : starLight,
          light,
          13,
          angle - 0.684,
          angle + 0.684,
          0.046,
        )
      }
    }
  }
}

function door(b, k) {
  const { ink, rim } = facing[k]
  b.group('panel' + k, { movable: true })
  b.box(0, 0, 0, 9.432, 6.982, 0.684, black, tile, 0.086)
  for (let j = -5; j <= 5; j++) {
    const x = j * 0.814
    b.box(x, 0, 0.34, 0.778, 6.81, 0.192, j % 2 ? ink : 0x1e3553, tile, 0.036)
    for (const s of sides) {
      lozenge(b, x, 2.831 * s, 0.458, 0.181, 0.316, j % 2 ? gold : teal, metal, 0.049, 0.214)
      lozenge(b, x, 2.831 * s, 0.499, 0.073, 0.174, j % 2 ? ink : honey, tile, 0.021)
    }
  }
  for (const s of sides) {
    b.box(0, s * 3.366, 0.401, 9.41, 0.283, 0.304, bronze, metal, 0.061)
    b.box(0, s * 3.289, 0.576, 8.93, 0.052, 0.071, rim, light)
    b.box(4.119 * s, 0, 0.459, 0.344, 6.448, 0.259, gold, metal, 0.045)
    b.box(4.111 * s, 0, 0.594, 0.21, 6.397, 0.045, ink, tile)
    for (let j = -5; j <= 5; j++) lozenge(b, 4.119 * s, j * 0.566, 0.624, 0.069, 0.173, rim, light, 0.042)
    for (let j = -1; j <= 1; j++)
      b.box(3.31 * s, j * 0.354, 0.473, 1.511, 0.178, 0.19, j === 0 ? honey : brass, metal, 0.027)
    for (const u of sides) {
      b.beam([s * 2.25, u * 0.927, 0.47], [s * 3.743, u * 2.226, 0.47], 0.14, 0.147, gold, metal, 0.034)
      lozenge(b, s * 3.521, u * 1.219, 0.593, 0.196, 0.424, brass, metal, 0.114, 0.223)
      lozenge(b, s * 3.521, u * 1.219, 0.668, 0.09, 0.201, rim, light, 0.068)
    }
  }
}
function wallPost(b, index, sign) {
  b.group('frame' + index + ':' + sign, { movable: true })
  const c = index ? opal : honey
  b.box(0, 0, 0, sign ? 5.9 : 1.26, 15, 1.4, blue, tile, 0.075)
  if (!sign) {
    b.box(0, 0, 0.75, 0.831, 14.943, 0.556, black, tile, 0.075)
    for (const s of sides) b.box(0.371 * s, 0, 1.049, 0.071, 14.965, 0.067, gold, metal)
    for (let n = -5; n <= 5; n++) lozenge(b, 0, n * 1.142, 1.028, 0.195, 0.419, c, metal, 0.117, 0.23)
  } else {
    b.place(-1.551 * sign, -7.49, 1.192, 0, () => {
      b.box(0, 7.5, 0, 2.726, 15, 1.59, deep, tile, 0.133)
      b.box(0, 4.682, 0.638, 1.936, 8.081, 1.062, teal, tile, 0.072)
      for (let n = 0; n < 3; n++) {
        const h = 0.32 + n * 0.287
        b.box(
          0,
          h,
          0,
          2.83 - n * 0.29,
          0.274,
          2.505 - n * 0.188,
          n === 1 ? brass : indigo,
          n === 1 ? metal : tile,
          0.061,
        )
      }
      for (const s of sides) {
        b.box(0.818 * s, 4.333, 1.194, 0.126, 6.946, 0.14, gold, metal, 0.043)
        for (let j = 0; j < 5; j++) lozenge(b, s * 1.038, j * 1.41 + 1.656, 0.843, 0.137, 0.421, gold, metal, 0.041)
      }
      lozenge(b, 0, 4.176, 1.202, 0.511, 2.946, bronze, metal, 0.073, 0.165)
      lozenge(b, 0, 4.176, 1.258, 0.289, 2.578, c, light, 0.051)
      b.box(0, 7.63, 0.497, 2.822, 0.711, 1.717, lapis, tile, 0.086)
      belt(b, 0, 7.629, 1.35, 2.818, 0.676, 0.252, blue, 4)
    })
  }
  for (const u of sign ? [-sign] : sides) {
    const x = (sign ? 2.715 : 0.523) * u
    const paint = facing[2 * index + ((sign || u) > 0 ? 1 : 0)].rim
    b.box(x, -4, 0, 0.46, 7.161, 2.316, indigo, tile, 0.066)
    b.box(x, -4, 1.166, 0.313, 6.951, 0.156, gold, metal, 0.021)
    b.box(x, -4, 1.254, 0.091, 6.792, 0.067, paint, light)
    for (let j = 0; j < 7; j++) {
      b.box(x, -0.725 - 1.057 * j, 0, 0.547, 0.261, 2.601, j % 2 ? teal : blue, tile, 0.049)
      b.disc(x, -0.725 - 1.057 * j, 1.306, 0.067, 0.074, brass, metal, 8)
    }
  }
}

function trail(b, index, side) {
  const { rim, ink } = facing[2 * index + side - 1]
  const x = laneX(side),
    z = archZ(index)
  const start = side === 1 ? 0.001 : 0.004
  const point = (i, w, h) => {
    const { x, dz } = footprint(side, i)
    const dx = footprint(side, i + 0.018).x - footprint(side, i - 0.018).x
    const s = Math.atan2(dx, 0.018)
    // Trim the inside of the tightest bend. A straight overlap was visible
    // under the plate as the two colors came back together.
    const width = w * (0.77 + 0.23 * Math.min(1, Math.abs(i - 13) / 2, Math.abs(i - 27) / 2))
    return [x + width * cos(s), V + h + start, z + dz + width * sin(s)]
  }
  const strip = (i, a, c, h, color, m) =>
    b.face([point(i, a, h), point(i, c, h), point(i + 1, c, h), point(i + 1, a, h)], color, m, [0, 1, 0])
  for (let i = 3; i < 37; i++) {
    strip(i, -1.896, 1.897, 0.022, i % 2 ? 0x29516b : 0x24455e, tile)
    strip(i, -1.482, 1.482, 0.027, i % 2 ? tint(ink, 0.736) : tint(ink, 0.631), tile)
    for (const k of sides) {
      const u = k > 0 ? 1.634 : -1.895
      strip(i, u, u + 0.261, 0.032, gold, metal)
      strip(i, u + 0.084, u + 0.17, 0.037, rim, light)
      if (i % 2 === 1) {
        const p = point(i, 1.559 * k, 0.047)
        b.cyl(...p, 0.062, 0.038, honey, metal, 6)
      }
    }
    if (i % 3 === 0) b.cyl(...point(i, 0, 0.04), 0.084, 0.019, gold, metal, 8)
  }
  const P = z + 3.27
  b.cyl(x, V + 0.04, P, 1.982, 0.063, bronze, metal, 36)
  b.cyl(x, V + 0.061, P, 1.882, 0.043, ink, tile, 36)
  b.cyl(x, V + 0.074, P, 1.647, 0.014, black, tile, 36)
  b.place(
    x,
    V + 0.087,
    P,
    0,
    () => {
      b.arc(0, 0, 0, 1.542, 1.623, 0.014, rim, light, 44)
      for (let i = 0; i < 16; i++)
        b.place(0, 0, 0, 0, () => lozenge(b, 0, 1.752, 0, 0.047, 0.093, gold, metal, 0.01), 0, (turn * i) / 16)
    },
    -pi / 2,
  )
  b.mark('halo', x, V + 0.265, P, 3, rim)
  b.lamp(x, V + 2.719, P, 7.426, rim, 6.367)
  b.lamp(x, V + 5.816, z + 1.58, 6.74, rim, 5.428)
}
function surround(b, index) {
  const Z = archZ(index)
  b.group('arch' + index)
  b.box(0, V + 7.804, Z, 31.97, 1.603, 2.881, blue, tile, 0.072)
  b.box(0, V + 8.649, Z, 32, 0.223, 3.137, brass, metal, 0.043)
  b.box(0, V + 11.859, Z, 32, 6.633, 1.235, lapis, tile, 0.074, 0.432)
  for (const side of [1, 2]) {
    const k = index * 2 + side - 1,
      x = laneX(side),
      color = facing[k].rim
    b.box(x, V + 7.641, Z + 1.439, 9.961, 0.93, 0.227, deep, tile, 0.034)
    for (const s of sides) {
      const a = 3.298 * s
      b.box(x + a, V + 7.656, Z + 1.621, 2.896, 0.139, 0.183, gold, metal, 0.023)
      b.box(x + a, V + 7.656, Z + 1.734, 2.611, 0.047, 0.077, color, light)
      for (let j = 0; j < 3; j++)
        lozenge(b, x + s * (1.258 + j * 0.274), V + 7.655, Z + 1.623, 0.114, 0.299, color, metal, 0.087, 0.153)
      b.beam([x + s * 1.643, V + 9, Z + 0.701], [x + s * 4.252, V + 13.417, Z + 0.701], 0.549, 0.482, teal, tile, 0.034)
      b.beam([x + s * 1.643, V + 9, Z + 0.968], [x + s * 4.252, V + 13.417, Z + 0.968], 0.113, 0.161, gold, metal)
    }
    b.box(x, V + 7.65, Z + 1.533, 1.783, 1.429, 0.268, gold, metal, 0.087)
    b.box(x, V + 7.65, Z + 1.653, 1.549, 1.212, 0.194, facing[k].ink, tile, 0.061)
    for (let j = 0; j < side; j++) {
      const X = x + 0.397 * (j - (side - 1) / 2)
      b.box(X, V + 7.65, Z + 1.792, 0.167, 0.633, 0.095, facing[k].pearl, light, 0.029)
      for (const d of sides) b.box(X, V + 7.65 + d * 0.344, Z + 1.796, 0.271, 0.061, 0.078, facing[k].pearl, light)
    }
    mosaic(b, x, V + 10.741, Z + 0.678, 1.945)
    b.place(x, V + 10.741, Z + 1.171, 0, () => {
      for (let j = 0; j < 7; j++)
        plume(b, 0, -0.637 - (j % 2) * 0.121, -j * 0.036, 0.476, 1.633, -0.362 * (j - 3), j % 2 ? teal : color)
    })
    trail(b, index, side)
  }
  for (const s of sides) {
    b.box(s * 11.92, V + 10.845, Z + 1.361, 2.203, 5.059, 2.599, teal, tile, 0.144)
    for (const j of [9, 12.707]) b.box(s * 11.92, V + j, Z + 1.361, 2.426, 0.293, 2.738, brass, metal, 0.036)
    lantern(b, s * 9.249, V + 14.75, Z + 3.147, 6.105, 0.937, facing[2 * index + (s > 0 ? 1 : 0)].rim)
  }
  b.lamp(0, V + 7.525, Z + 4.188, 10.151, 0xffc072, 6.572)
  b.mark('shaft', 0, V + 12.051, Z + 2, 0.048, -13.172, 4.05, 5.633, 0xffc977, 0.159)
  for (const s of [-1, 0, 1]) wallPost(b, index, s)
  for (const k of [2 * index, 2 * index + 1]) {
    door(b, k)
    face(b, k)
  }
}
export function junction(b) {
  floor(b, 'two forks', -16, 16, -205.212, -159.211, V, {
    runner: 10.65,
    step: 2.474,
    dark: true,
    color: 0x314661,
    samples: 13,
  })
  b.group('memory hall')
  ceiling(b, -159.286, -205.003, 4)
  for (const s of sides) {
    b.box(16.063 * s, 16.991, -182.127, 1.134, 15.29, 46.279, lapis, tile, 0.072, 0.52)
    for (let j = 0; j < 5; j++) {
      const z = -162.7 - 9.846 * j
      shellPillar(b, 14.486 * s, z, 14.94, 1.24, V, j % 2 ? jade : indigo)
      b.place(15.4 * s, 15.742, z - 4.876, (-s * pi) / 2, () => {
        for (const d of sides) b.box(d * 2.973, 0, 0, 0.244, 12, 0.607, gold, metal, 0.034)
        mosaic(b, 0, 0, 0.372, 2.797)
        manta(b, 0, 0, 1.069, 1.517)
      })
    }
  }
  for (let index = 0; index < 2; index++) {
    const z = forkZ(index)
    const c = index ? 0x72ffeb : 0xffd081
    b.group('memory' + index + ' floor')
    b.cyl(0, V + 0.046, z, 2.967, 0.069, bronze, metal, 40)
    b.cyl(0, V + 0.077, z, 2.852, 0.045, teal, tile, 40)
    rosette(b, 0, V + 0.101, z, 2.728, 12, blue, gold)
    b.lamp(0, V + 5.635, z, 11.2, c, 6.137)
    for (const s of sides) {
      b.lamp(s * 10.955, V + 6.864, z - 0.631, 11.154, 0x458fed, 9.323)
      b.mark('shaft', 9.09 * s, V + 13.148, z - 5.218, -s * 8.76, -12.14, 6.184, 5.107, c, 0.119)
    }
    surround(b, index)
  }
}
