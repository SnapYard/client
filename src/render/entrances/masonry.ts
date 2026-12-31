import { CLEARANCE, type Gatehouse } from '../../core/battle/entrances.ts'
import type { Brickwork } from '../brickwork.ts'

const coal = 0x172336,
  slate = 0x3d516e,
  stone = 0xb4baca,
  ash = 0x8592a6,
  ivory = 0xe4dfce,
  white = 0xfff6dd,
  gold = 0xf4a717,
  yellow = 0xffda56,
  oak = 0x894525
export const HOUSES = [
  { cloth: 0x085ccf, trim: 0x0b336c },
  { cloth: 0xe03131, trim: 0x721b38 },
  { cloth: 0x009c80, trim: 0x065260 },
  { cloth: 0x883ecd, trim: 0x402067 },
]

function studs(b: Brickwork, x: number, y: number, z: number, w: number, d: number, c: number) {
  for (let i = 0; i < w; i++)
    for (let j = 0; j < d; j++)
      b.round(c, x + (i - (w - 1) / 2) * 0.35, y + 0.034, z + (j - (d - 1) / 2) * 0.35, 0.106, 0.069)
}

/** Four gold badges, readable even from across the pitch. */
function badge(b: Brickwork, id: number, x: number, y: number, z: number, k: number) {
  const tile = (dx: number, dy: number, w: number, h: number, a = 0, c = gold) =>
    b.box(c, x + dx * k, y + dy * k, z, w * k, h * k, 0.104, a)
  const gem = (dx: number, dy: number) => b.round(yellow, x + dx * k, y + dy * k, z + 0.06, 0.115 * k, 0.088, 'z')
  if (id === 0) {
    tile(0, -0.49, 1.41, 0.16)
    tile(0, -0.122, 1.36, 0.428)
    tile(0, 0.13, 1.04, 0.18)
    for (const i of [-1, 0, 1]) {
      tile(i * 0.57, 0.205, 0.215, 0.61, -i * 0.15)
      gem(i * 0.62, 0.54)
    }
  } else if (id === 1) {
    for (const s of [-1, 1]) {
      tile(0, 0.05, 0.21, 1.88, s * 0.75)
      tile(s * 0.37, -0.34, 0.77, 0.18, s * 0.75)
      gem(s * 0.67, -0.67)
    }
  } else if (id === 2) {
    tile(-0.1, 0.34, 0.45, 1.08, -0.52)
    tile(0, 0.02, 1.06, 0.29)
    tile(0.125, -0.35, 0.39, 1.04, -0.52, yellow)
  } else {
    tile(0, 0, 1.18, 1.18, Math.PI / 4)
    tile(0, 0, 0.74, 0.74, Math.PI / 4, yellow)
    b.box(HOUSES[id].trim, x, y, z + 0.071, 0.63 * k, 0.63 * k, 0.11, Math.PI / 4)
    gem(0, 0)
  }
}
function banner(b: Brickwork, id: number, x: number, y: number, z: number, h: number, k: number) {
  const { cloth, trim } = HOUSES[id],
    w = 2.39 * k
  b.round(coal, x, y + 0.09, z - 0.12, 0.1, w + 0.94, 'x')
  for (const a of [-1, 1]) {
    b.round(gold, x + a * (w / 2 + 0.39), y + 0.09, z - 0.12, 0.212, 0.24, 'x')
    b.box(gold, x + a * (w / 2 - 0.105), y - h / 2, z, 0.21, h, 0.162)
    b.box(cloth, x + a * w * 0.32, y + 0.02, z, 0.31, 0.55, 0.231)
  }
  b.box(cloth, x, y - h / 2, z - 0.034, w - 0.32, h, 0.181)
  b.box(trim, x, y - 0.79 * h, z + 0.016, w - 0.43, 0.416 * h, 0.091)
  for (let i = 0; i < 4; i++)
    b.box(i ? trim : gold, x, y - 0.091 - h - 0.187 * i, z - 0.036, w - 0.045 - i * 0.24 * k, 0.209, 0.163)
  badge(b, id, x, y - 0.43 * h, z + 0.129, k)
}
function turret(b: Brickwork, id: number, s: number) {
  const { cloth, trim } = HOUSES[id],
    x = 8.05 * s
  for (let j = 0; j < 15; j++) {
    const seam = [-1.2, 0.5, 1.2, -0.5][j % 4]
    for (const side of [-1, 1]) {
      const w = 2.8 - side * seam
      b.box(
        (j + (s === side ? 1 : 0)) % 6 ? ivory : stone,
        x + seam + side * w * 0.5,
        -0.394 + j * 0.84,
        0,
        w - 0.028,
        0.826,
        5.6,
      )
    }
  }
  for (const [h, c, w, height] of [
    [0.32, slate, 6.3, 1.93],
    [1.41, ash, 5.92, 0.32],
    [2.45, stone, 5.75, 0.28],
    [7.13, ash, 5.95, 0.37],
    [7.42, gold, 6, 0.23],
    [7.91, slate, 5.97, 0.72],
    [10.7, trim, 5.98, 1.16],
    [11.39, cloth, 6.32, 0.37],
    [11.76, gold, 6.45, 0.22],
    [12.09, white, 6.62, 0.52],
  ]) {
    b.box(c, x, h, 0, w, height, w)
  }
  for (const a of [-1, 1]) {
    for (let j = 0; j < 3; j++) b.box(ash, x + a * 2.47, 3.05 + j * 1.32, 2.81, 0.32, 1.25, 0.35)
    for (const dx of [-2.6, 0, 2.6]) {
      const px = x + dx,
        z = 2.61 * a
      b.box(ivory, px, 12.91, z, 1.41, 1.18, 1.4)
      b.box(white, px, 13.56, z, 1.45, 0.23, 1.45)
      studs(b, px, 13.67, z, 4, 4, white)
    }
    b.box(ivory, x + a * 2.6, 12.89, 0, 1.4, 1.14, 1.4)
    studs(b, x + a * 2.6, 13.46, 0, 4, 4, ivory)
    for (const side of [-1, 1]) {
      b.box(coal, x + a * 1.92, 9.2, side * 2.795, 0.37, 1.59, 0.17)
      b.box(ash, x + a * 1.92, 10, side * 2.81, 0.74, 0.18, 0.2)
      b.box(ash, x + a * 1.92, 8.42, side * 2.81, 0.74, 0.18, 0.2)
    }
    b.box(coal, x + a * 2.796, 9.18, 0, 0.18, 1.65, 0.35)
  }
  banner(b, id, x, 10.13, 3.34, 6.1, 1.38)
}
function ramparts(b: Brickwork, id: number, s: number) {
  const { cloth } = HOUSES[id]
  for (let j = 0; j < 5; j++) {
    const x = s * (12.6 + j * 3.5)
    for (let n = 0; n < 6; n++) b.box((j + n) % 4 ? stone : ash, x, -0.89 + 0.97 * n, 0, 3.476, 0.956, 2.08)
    b.box(white, x, 4.65, 0, 3.5, 0.42, 2.45)
    b.box(cloth, x, 4.99, 0, 3.5, 0.27, 2.54)
    b.box(ivory, x, 5.77, 0, 1.73, 1.34, 1.98)
    studs(b, x, 6.44, 0, 5, 5, ivory)
    if (j % 2 === 0) {
      b.box(slate, x, 1.85, 1.161, 0.98, 4.92, 0.53)
      b.box(ash, x, 2.32, 1.25, 0.81, 2.67, 0.48)
    }
  }
  for (let n = 0; n < 3; n++) b.box(ash, s * (4.99 - 0.27 * n), 7.15 + 0.56 * n, 0, 0.55 + 0.54 * n, 0.58, 4.3)
  // Hanging chains and capstans flank the arch.
  for (let n = 0; n < 12; n++) {
    const x = s * 4.96
    b.round(n % 2 ? gold : slate, x, 0.5 + n * 0.51, 2.21, n % 2 ? 0.112 : 0.087, 0.525)
  }
  b.round(coal, s * 4.75, 7.82, 2.396, 0.52, 0.51, 'z')
  b.round(gold, s * 4.75, 7.82, 2.69, 0.32, 0.21, 'z')
}

function target(b: Brickwork, x: number, y: number, z: number) {
  for (const s of [-1, 1]) b.box(0x5e321e, x + s * 0.54, y + 0.89, z, 0.24, 2.57, 0.36, s * 0.31)
  b.box(oak, x, y + 0.65, z, 1.56, 0.17, 0.16)
  b.round(oak, x, y + 2.18, z, 1.32, 0.52, 'z')
  for (const s of [-1, 1])
    for (let j = 0; j < 5; j++)
      b.round(
        j % 2 === 0 ? 0xe42d35 : white,
        x,
        y + 2.18,
        z + s * (0.26 + 0.033 * j),
        1.21 - 0.243 * j,
        0.051,
        'z',
        true,
      )
}

function torch(b: Brickwork, x: number, y: number, z: number, k: number) {
  b.round(slate, x, y + 0.18 * k, z, 0.54 * k, 0.4 * k)
  b.round(coal, x, y + 0.86 * k, z, 0.31 * k, 1.54 * k)
  for (const h of [0.39, 1.16]) b.round(gold, x, y + h * k, z, 0.37 * k, 0.14 * k)
  for (let j = 0; j < 4; j++)
    b.round(j === 1 ? gold : slate, x, y + (1.37 + j * 0.126) * k, z, (0.4 + j * 0.079) * k, 0.14 * k)
  b.round(coal, x, y + 1.78 * k, z, 0.71 * k, 0.165 * k)
  b.round(0x562621, x, y + 1.87 * k, z, 0.58 * k, 0.14 * k)
}

export function gateSet(b: Brickwork, id: number, gate: Gatehouse) {
  const { cloth, trim } = HOUSES[id]
  for (const s of [-1, 1]) {
    turret(b, id, s)
    ramparts(b, id, s)
  }
  b.box(slate, 0, CLEARANCE + 0.62, 0, 10.56, 1.24, 5.01)
  b.box(gold, 0, CLEARANCE + 1.19, 0, 10.57, 0.22, 5.2)
  b.box(cloth, 0, CLEARANCE + 1.68, 0, 10.56, 0.98, 5.42)
  b.box(white, 0, CLEARANCE + 2.27, 0, 10.89, 0.3, 5.58)
  for (let j = -2; j <= 2; j++) {
    b.box(ivory, j * 2.16, 11.52, 0.24, 1.31, 0.95, 4.76)
    studs(b, j * 2.16, 12, 0.24, 3, 12, ivory)
  }
  b.box(gold, 0, 10.33, 2.92, 3.1, 3.1, 0.56, Math.PI / 4)
  b.box(trim, 0, 10.33, 3.05, 2.72, 2.72, 0.56, Math.PI / 4)
  badge(b, id, 0, 10.33, 3.414, 1.32)
  for (const { kind, x, y, z } of gate.props) {
    if (kind === 'torch') torch(b, x, y, z, z < 5 ? 1.64 : 1)
    if (kind === 'target') target(b, x, y, z)
    if (kind === 'banner') {
      b.box(slate, x, y + 0.23, z, 1.58, 0.89, 1.58)
      b.box(ash, x, y + 0.72, z, 1.73, 0.25, 1.73)
      b.round(coal, x, y + 3.99, z, 0.148, 6.89)
      for (const h of [1.45, 7.04]) b.round(gold, x, y + h, z, 0.229, 0.235)
      b.round(yellow, x, y + 7.34, z, 0.22, 0.32)
      banner(b, id, x, y + 6.6, z + 0.39, 3.35, 0.81)
    }
    if (kind === 'rail') {
      for (const s of [-1, 1]) {
        b.box(oak, x, y + (s < 0 ? 0.41 : 1), z, 6.97, 0.34, 0.39)
        b.box(coal, x + s * 3.32, y + 0.66, z, 0.42, 1.71, 0.51)
        b.box(gold, x + s * 3.32, y + 1.43, z, 0.49, 0.175, 0.56)
      }
      for (let i = -2; i <= 2; i++) {
        b.box(i % 2 ? cloth : trim, x + i * 1.18, y + 0.73, z + 0.21, 1.12, 1.01, 0.16)
        b.box(gold, x + i * 1.18, y + 1.25, z + 0.21, 1.12, 0.12, 0.19)
      }
    }
  }
}
