import { SetBuilder, bake, pi, turn, sides, metal, tile, light } from './workshop.mjs'
import {
  sea,
  jade,
  teal,
  blue,
  deep,
  gold,
  honey,
  bronze,
  brass,
  pearl,
  ice,
  red,
  lozenge,
  plume,
  seal,
  star,
  belt,
} from './jeweler.mjs'
import { wall, floor } from './path.mjs'
import { sanctum } from './sanctum.mjs'
import { junction } from './junction.mjs'
import { shutters } from './elevator.mjs'
import { pad } from './climb.mjs'
import {
  black,
  lapis,
  indigo,
  cerulean,
  opal,
  citrine,
  V,
  nightLight,
  mosaic,
  manta,
  lantern,
  shellPillar,
  windowBay,
  ceiling,
} from './tide.mjs'
import { masonry } from '../../sim/grounds.mjs'
import { friendGate } from '../../sim/friend-gate.mjs'

function receiving(b) {
  floor(b, 'tide', -16, 16, -159.24, -122, V, {
    dark: true,
    color: 0x647e90,
    step: 1.745,
    samples: 19,
    runner: 11.302,
    medallion: [0, -134, 2.44],
  })
  b.group('vault hall')
  ceiling(b, -122, -159.154, 2)
  b.place(0, V, -122, pi, () => {
    shutters(b, 0, 0, 0, false)
    for (const s of sides) wall(b, s * 12.06, 0, 0, 8.716, 10.121, indigo)
    b.box(0, 12.47, 0, 34, 5.11, 2.212, black, tile, 0.079)
    belt(b, 0, 10.176, 1.116, 33, 1.226, 0.571, teal, 31, true)
  })
  for (const s of sides) {
    for (const z of [-132.72, -151.16]) windowBay(b, s, z, 18.43, 5.488)
    for (const z of [-124.563, -141.831, -157.325]) shellPillar(b, s * 14.943, z, 14.962, 1.423, V, lapis)
    shellPillar(b, 8.75 * s, -144, 14.941, 1.377, V, cerulean)
    for (const z of [-130.323, -151.31]) {
      lantern(b, s * 11.326, 24.148, z, 6.648, 1.297, citrine)
      b.mark('shaft', s * 11.326, 17.681, z, -s * 1.94, -9.694, 0.05, 4.786, 0xffaa56, 0.131)
    }
    for (const h of [12.34, 15.56]) {
      b.place(s * 8.75, h, -142.63, 0, () => {
        mosaic(b, 0, 0, 0.018, 0.764)
        lozenge(b, 0, 0, 0.204, 0.297, 0.492, h === 12.34 ? opal : pearl, light, 0.135, 0.121)
      })
    }
    b.lamp(s * 8.75, 12.621, -141.33, 7.66, 0x45d8ff, 4.354)
    for (const z of [-129, -137.73, -154.033]) {
      b.lamp(s * 2.63, 18.264, z, 14.8, 0x3eabff, 12.673)
    }
    b.box(7.218 * s, 19.962, -157.083, 0.661, 9.12, 2.815, lapis, tile, 0.092)
    for (let j = 0; j < 20; j++) {
      const X = 8.75 * s,
        z = -143.65
      b.box(X, 22.122, z + 8.92 - j * 1.039, 0.276, 1.549, 0.367, j % 2 ? brass : honey, metal, 0.035)
    }
  }
  b.lamp(0.12, 12.35, -132.96, 8.671, 0x77e8ff, 3.145)
  b.lamp(-3.6, 15.2, -141.713, 9.39, 0xffbe82, 7.174)
  b.lamp(3.47, 14.98, -150.96, 10.66, 0xffce75, 5.98)
  b.mark('shaft', -8.041, 21.095, -143.713, 5.91, -12.331, 4.265, 3.58, 0x83f4ff, 0.174)
  // Inlaid leads carry the charge of the warm spark to the copper coil.
  for (const s of sides) {
    const x = s * 4.8
    for (const k of sides) b.box(x + k * 0.157, V + 0.009, -149, 0.064, 0.015, 18.672, gold, metal)
    b.box(x, V + 0.009, -149, 0.218, 0.011, 18.667, deep, tile)
  }
  for (const u of [0.414, 0.728]) b.box(0, V + 0.009, -139.921 + u, 10.074, 0.015, 0.066, gold, metal)
  pad(b, -4.9, V, -139, 1.469, gold)
  b.place(
    -4.9,
    V + 0.091,
    -139,
    0,
    () => {
      star(b, 0, 0, 0.001, 0.852, 0.292, 4, honey, metal, 0.047)
      lozenge(b, 0, 0, 0.064, 0.148, 0.291, pearl, light)
    },
    -pi * 0.5,
  )
  b.mark('halo', -4.9, V + 0.157, -139, 2.74, 0xffad41)
  b.lamp(-4.9, V + 1.426, -139, 4.871, 0xffc679, 3.571)
}

function sluice(b) {
  // The spectator cutaway only peels off the roof and upper wall. In eye
  // mode, the same doorway sizes are used as the actual physics openings.
  const boxes = masonry().filter(box => box.type === 'duct')
  for (const roof of [false, true]) {
    b.group(roof ? 'sluice covers' : 'sluice walls')
    for (const { x, y, z, w, h, d } of boxes) {
      if (y - h / 2 > V + 0.015 !== roof) continue
      b.box(x, y, z, w, h, d, roof ? indigo : lapis, tile, 0.029, 0.348)
    }
    for (const [x, r, h, c] of [
      [-5, 0.85, 0.93, pearl],
      [-1.55, 1.18, 1.62, ice],
    ]) {
      for (const s of sides) {
        if (!roof) {
          b.box(x + s * (r + 0.076), V + h * 0.5, -143.998, 0.162, h, 0.228, bronze, metal, 0.029)
          b.box(x + s * (r + 0.076), V + h * 0.5, -143.876, 0.069, h, 0.054, c, light, 0.012)
          for (let j = 0; j < 6; j++) {
            const z = -144.304 - j * 1.011
            b.box(x + s * (r + 0.022), V + 0.176, z, 0.061, 0.088, 0.776, gold, metal, 0.014)
            b.box(x + s * (r + 0.009), V + 0.175, z, 0.069, 0.036, 0.633, c, light)
          }
        } else {
          b.box(x + s * (r + 0.058), V + (h + 3.651) / 2, -143.973, 0.138, 3.812 - h, 0.164, brass, metal, 0.021)
        }
      }
      if (roof) {
        b.box(x, V + h + 0.197, -143.969, 2 * r + 0.343, 0.367, 0.252, teal, tile, 0.026)
        for (const k of [0, 0.386])
          b.box(x, V + h + 0.044 + k, -143.93, 2 * r + 0.349, 0.059, 0.292, gold, metal, 0.017)
        b.box(x, V + h + 0.459, -146.41, 1.47, 0.328, 4.847, blue, tile, 0.016)
        for (let j = 0; j < 6; j++) b.box(x, V + h + 0.009, -144.823 - j * 0.915, 1.548, 0.078, 0.092, brass, metal)
        const Y = V + h + 0.947
        b.disc(x, Y, -143.867, 0.648, 0.176, deep, tile, 20)
        b.arc(x, Y, -143.717, 0.544, 0.622, 0.066, gold, metal, 24, 0, turn, 0.019)
        if (x === -5) {
          star(b, x, Y, -143.642, 0.433, 0.133, 4, c, light, 0.053)
        } else {
          for (const s of sides)
            b.arc(
              x,
              Y,
              -143.646,
              0.294,
              0.376,
              0.074,
              c,
              light,
              12,
              s > 0 ? 0.13 : pi + 0.13,
              s > 0 ? pi - 0.13 : turn - 0.13,
            )
          for (const t of [-0.163, 0.163]) b.box(x + t, Y + 0.045, -143.621, 0.105, 0.194, 0.058, c, light, 0.023)
        }
        for (let i = 0; i < 4; i++) b.box(x, V + h + 0.197, -143.831, (i + 0.73) * 0.153, 0.049, 0.057, jade, metal)
        b.mark('halo', x, V + h + 0.031, -143.824, 1.311, c)
      }
    }
  }
  b.group('channel')
  for (const [x, r, , c] of [
    [-5, 0.85, 0.93, pearl],
    [-1.55, 1.18, 1.62, ice],
  ]) {
    for (const s of sides) {
      for (let j = 0; j < 6; j++)
        b.box(x + s * (r - 0.139), V + 0.028, -144.63 - j * 0.927, 0.045, 0.019, 0.53, c, light, 0.006)
      for (let j = 0; j < 5; j++)
        b.box(-1.521 - j * 0.649, V + 0.034, -150.913 + s * 0.781, 0.429, 0.022, 0.049, ice, light)
    }
    for (let i = 0; i < 5; i++) b.lamp(x, V + 0.412, -144.166 - 1.629 * i, 2.346, c, 1.551)
    b.lamp(x, V + 1.082, -143.015, 3.877, c, 1.738)
  }
  pad(b, -5, V, -151, 0.472, brass)
  b.lamp(-5, V + 0.59, -151, 2.646, 0xffb942, 1.668)
  b.mark('shaft', -5, V + 2.27, -151, -0.18, -2.382, 0.036, 1.047, 0xffcb6a, 0.31)
  b.mark('halo', -5, V + 0.288, -151, 0.99, honey)
}

function dynamo(b) {
  b.group('coil lift', { movable: true })
  b.place(4.4, V, -154.8, 0, () => {
    b.box(0, 3.48, 0, 3.617, 6.959, 3.552, blue, tile, 0.153)
    for (const s of sides) {
      b.box(1.678 * s, 3.521, 1.659, 0.287, 6.56, 0.323, brass, metal, 0.066)
      b.box(1.532 * s, 3.478, 1.759, 0.126, 5.39, 0.12, gold, metal, 0.044)
      for (let j = 0; j < 5; j++) lozenge(b, 1.512 * s, 1.559 + j, 1.841, 0.077, 0.303, ice, light)
    }
    for (const y of [0.337, 0.776, 5.844, 6.554]) {
      b.box(0, y, 0, 3.826, y === 0.776 ? 0.112 : 0.452, 3.721, y === 5.844 ? teal : gold, metal, 0.047)
    }
    b.box(0, 6.22, 0, 3.741, 0.182, 3.744, ice, light, 0.035)
    b.cyl(0, 3.363, 1.862, 0.483, 4.498, ice, light, 16)
    for (let j = 0; j < 8; j++) {
      const Y = 1.453 + 0.541 * j
      b.cyl(0, Y, 1.836, 0.793, 0.339, bronze, metal, 18)
      b.cyl(0, Y + 0.079, 1.836, 0.839, 0.089, gold, metal, 18)
    }
    b.cyl(0, 1.039, 1.648, 1.064, 0.383, lapis, tile, 16)
    b.cyl(0, 5.521, 1.628, 0.975, 0.206, brass, metal, 16, 1.144)
    for (const s of sides) {
      const a = s * pi * 0.5
      b.place(s * 1.808, 3.471, 0, a, () => {
        mosaic(b, 0, 0, 0, 1.221)
        for (let i = -1; i <= 1; i++) b.box(0, 0.293 * i, 0.249, 1.021, 0.167, 0.151, pearl, light, 0.047)
      })
    }
    pad(b, 0, 6.958, 0.799, 1.266, gold)
    b.place(
      0,
      7.064,
      0.799,
      0,
      () => {
        for (let i = -1; i <= 1; i++) b.box(0, i * 0.303, 0, 1.046, 0.184, 0.041, honey, metal, 0.016)
      },
      -pi * 0.5,
    )
  })
  b.lamp(4.4, V + 4.315, -151.647, 5.934, 0x55edff, 4.14)
}

function rayGate(b) {
  b.group('manta door', { movable: true })
  b.box(0, 0, 0, 32, 15, 0.734, black, tile, 0.13)
  for (let j = -12; j <= 12; j++) {
    const x = j * 1.273
    b.box(x, 0, 0.396, 1.233, 14.657, 0.154, j % 2 ? blue : indigo, tile, 0.036)
  }
  for (const s of sides) {
    for (const k of [7.898, 12.186, 14.412]) {
      b.box(k * s, 0, 0.519, 0.729, 14.884, 0.304, deep, metal, 0.038)
      for (const l of sides) b.box((k + l * 0.322) * s, 0, 0.678, 0.102, 14.838, 0.118, gold, metal, 0.028)
      for (let i = -4; i <= 4; i++) {
        lozenge(b, k * s, i * 1.493, 0.714, 0.186, 0.588, k > 11 ? bronze : sea, tile, 0.104, 0.22)
        lozenge(b, k * s, i * 1.493, 0.797, 0.091, 0.336, k > 11 ? gold : opal, k > 11 ? metal : light, 0.072)
      }
    }
    for (const k of [-6.686, 6.686]) belt(b, 7.803 * s, k, 0.493, 15.91, 0.963, 0.359, teal, 16, true)
    for (const i of [-1, 1]) {
      b.beam([2.215 * s, 0.761 * i, 0.538], [6.336 * s, 5.218 * i, 0.538], 0.458, 0.161, gold, metal, 0.046)
      b.beam([2.461 * s, 0.639 * i, 0.547], [6.582 * s, 5.096 * i, 0.547], 0.134, 0.146, sea, tile)
      for (let j = 0; j < 6; j++)
        lozenge(
          b,
          s * (2.786 + 0.601 * j),
          i * (4.158 + 0.298 * j),
          0.588,
          0.25,
          0.281,
          j % 2 ? brass : jade,
          metal,
          0.076,
        )
    }
    for (let k = -2; k <= 2; k++) {
      b.box(5.527 * s, -1 + 0.365 * k, 0.632, 3.818, 0.174, 0.217, k % 2 ? gold : teal, metal, 0.048)
    }
    mosaic(b, s * 4.56, -1, 0.633, 1.474, teal)
  }
  mosaic(b, 0, -1, 0.516, 3.441, cerulean)
  manta(b, 0, -0.907, 1.252, 2.26)
}
// A portcullis like the one at the key drain, as low as the keeper's way in. The heart is the one that the keeper wears.
// It is modeled where it stands when it is shut, and slides down through the slot of the sill.
function keeperGate(b) {
  const { x, z, w, h } = friendGate,
    r = w / 2
  b.group('keeper sill', { noCast: true })
  b.box(x, V + 0.006, z, w - 0.02, 0.014, 0.46, bronze, metal, 0.005)
  b.box(x, V + 0.011, z, w - 0.06, 0.012, 0.33, black, tile)
  b.group('keeper gate', { movable: true })
  b.place(x, V, z, 0, () => {
    for (let j = -3; j <= 3; j++) {
      const X = j * 0.358
      b.box(X, h / 2, 0, 0.118, h - 0.03, 0.15, teal, tile, 0.022)
      b.box(X, h / 2, 0.079, 0.042, h - 0.16, 0.02, brass, metal)
      for (const y of [0.3, h - 0.3]) b.box(X, y, 0, 0.166, 0.1, 0.196, gold, metal, 0.024)
    }
    for (const [y, tall] of [
      [0.11, 0.2],
      [h - 0.11, 0.2],
      [0.8, 0.25],
    ]) {
      b.box(0, y, 0, w - 0.03, tall, 0.22, blue, tile, 0.03)
      for (const s of sides) b.box(0, y + s * (tall / 2 - 0.015), 0.1, w - 0.03, 0.04, 0.07, gold, metal, 0.01)
      for (const s of sides)
        for (let j = 0; j < 3; j++) lozenge(b, s * (0.62 + j * 0.2), y, 0.135, 0.056, 0.056, ice, light, 0.03)
    }
    for (const s of sides) {
      b.box(s * (r - 0.05), h / 2, 0.04, 0.085, h - 0.02, 0.24, bronze, metal, 0.02)
      for (const [j, c] of [red, sea, gold].entries())
        plume(b, s * (0.3 + j * 0.12), 0.84, 0.15 - j * 0.008, 0.15, 0.56 - j * 0.07, -s * (0.52 + j * 0.3), c)
    }
    seal(b, 0, 0.8, 0.17, 0.42)
    // Two squares on edge and one between them make the heart.
    for (const s of sides) lozenge(b, s * 0.078, 0.858, 0.226, 0.118, 0.118, red, light, 0.05)
    lozenge(b, 0, 0.78, 0.226, 0.196, 0.196, red, light, 0.05)
  })
}
export function vault() {
  const b = new SetBuilder('vault', nightLight)
  receiving(b)
  sluice(b)
  dynamo(b)
  rayGate(b)
  junction(b)
  sanctum(b)
  keeperGate(b)
  return b
}
bake(vault())
