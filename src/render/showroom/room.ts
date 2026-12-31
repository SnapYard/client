import * as THREE from 'three'
import { Brickwork, type BrickworkKit } from '../brickwork.ts'

const ink = 0x15243b,
  steel = 0x50667f,
  white = 0xe2eff6,
  gold = 0xffb312,
  night = 0x0c1725,
  silver = 0xa6bfd1,
  red = 0xdf3039,
  blue = 0x1166b8,
  mint = 0x37efdb
const trim = [blue, red, 0x008e9c, gold]

/** A hydraulic turntable, with a lit rim, rubber pads and a bolted race. */
function table(b: Brickwork, room: number) {
  const apron = room < 2 ? 0.73 : 0.26
  b.round(ink, 0, -apron - 0.04, 0, 3.58, 0.15, 'y', true)
  b.round(steel, 0, -apron + 0.03, 0, 3.42, 0.09, 'y', true)
  if (room < 2) {
    b.round(night, 0, -0.4, 0, 2.52, 0.63, 'y', true)
    b.round(steel, 0, -0.46, 0, 2.55, 0.14, 'y', true)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        x = Math.sin(a) * 2.75,
        z = Math.cos(a) * 2.75
      b.round(gold, x, -0.53, z, 0.13, 0.4)
      b.round(silver, x, -0.34, z, 0.09, 0.27)
    }
  }
  b.round(ink, 0, -0.145, 0, 3.12, 0.2, 'y', true)
  b.round(room === 3 ? gold : trim[room], 0, -0.091, 0, 3.14, 0.05, 'y', true)
  b.round(silver, 0, -0.044, 0, 3.13, 0.034, 'y', true)
  b.round(0x25354a, 0, -0.025, 0, 3.03, 0.05, 'y', true)
  b.round(0x45596e, 0, -0.011, 0, 2.88, 0.02, 'y', true)
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48,
      x = Math.sin(a),
      z = Math.cos(a)
    b.box(
      i % 4 === 0 ? gold : steel,
      2.955 * x,
      0.003,
      2.955 * z,
      i % 4 ? 0.04 : 0.075,
      0.01,
      i % 4 ? 0.07 : 0.12,
      0,
      a,
      'beam',
    )
    if (i % 8 < 4) b.light(room > 1 ? 0xffdf84 : 0x99ebff, 3.133 * x, -0.151, 3.133 * z, 0.21, 0.037, 0.018, 0, a)
    if (i % 2 === 0) b.round(i % 4 ? night : silver, 3.3 * x, -apron + 0.09, 3.3 * z, 0.055, 0.03)
  }
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.36
    b.box(0x586e83, x, 0, 0, 0.013, 0.003, 2 * Math.sqrt(2.81 ** 2 - x * x), 0, 0, 'beam')
  }
  return apron
}

function floor(b: Brickwork, apron: number, room: number) {
  b.box(0x303d50, 0, -apron - 0.22, 0, 75, 0.36, 70)
  for (let x = -8; x <= 8; x++)
    for (let z = -8; z <= 6; z++) {
      const tile = room === 3 ? 0x797870 : (x + z) % 2 ? 0x586d80 : 0x52667a
      b.box(tile, x * 1.45, -apron - 0.035, z * 1.45, 1.44, 0.067, 1.44, 0, 0, 'beam')
    }
  for (const side of [-1, 1]) {
    b.box(white, side * 3.92, -apron, 0, 0.034, 0.006, 28)
    b.box(gold, side * 3.76, -apron, 0, 0.11, 0.007, 28)
    for (let i = -21; i <= 15; i++) {
      b.box(night, side * 4.39, -apron + 0.005, i * 0.46, 0.42, 0.008, 0.46, 0, 0, 'beam')
      b.box(steel, side * 4.39, -apron + 0.012, i * 0.46, 0.34, 0.008, 0.09, 0, 0, 'beam')
    }
    for (let i = -12; i < 12; i++)
      for (let j = 0; j < 3; j++) b.round(steel, side * (4.9 + j * 0.32), -apron + 0.027, i * 0.32, 0.096, 0.058)
  }
}

function cabinet(b: Brickwork, x: number, z: number, paint: number) {
  b.box(ink, x, 0.05, z, 1.85, 1.41, 0.88)
  b.box(paint, x, 0.12, z - 0.035, 1.79, 1.23, 0.95)
  for (let i = 0; i < 5; i++) {
    const y = i * 0.215 - 0.32
    b.box(night, x, y, z - 0.51, 1.65, 0.202, 0.07)
    b.box(paint, x, y, z - 0.55, 1.6, 0.17, 0.04)
    b.box(silver, x, y + 0.036, z - 0.59, 1.27, 0.041, 0.05)
  }
  b.box(ink, x, 0.777, z, 1.94, 0.12, 1.13)
  b.box(silver, x, 0.84, z, 1.86, 0.05, 1)
  for (const side of [-1, 1]) b.round(night, x + side * 0.73, -0.58, z - 0.36, 0.12, 0.12, 'z')
}

function tools(b: Brickwork, x: number, z: number, paint: number) {
  cabinet(b, x, z, paint)
  b.box(ink, x, 1.86, z + 0.28, 1.83, 1.97, 0.13)
  b.box(steel, x, 1.86, z + 0.17, 1.7, 1.86, 0.13)
  for (let c = -5; c <= 5; c++)
    for (let j = 0; j < 11; j++) b.round(ink, x + 0.151 * c, 1.069 + j * 0.152, z + 0.1, 0.027, 0.03, 'z')
  // Wrenches hang by size, with a rail of colored driver handles.
  for (let i = 0; i < 5; i++) {
    const px = x - 0.64 + 0.265 * i,
      l = 0.74 - i * 0.081
    b.box(silver, px, 2.38 - l / 2, z, 0.069, l, 0.07)
    for (const y of [2.38, 2.38 - l]) {
      b.round(silver, px, y, z, 0.108, 0.075, 'z')
      b.round(ink, px, y, z - 0.04, 0.061, 0.018, 'z')
    }
  }
  for (let i = 0; i < 6; i++) {
    b.round(silver, x - 0.18 + i * 0.159, 1.25, z - 0.15, 0.023, 0.41)
    b.round(i % 2 ? gold : red, x - 0.18 + i * 0.159, 1.49, z - 0.15, 0.062, 0.26)
  }
  b.box(ink, x, 1.15, z - 0.15, 1.65, 0.106, 0.1)
  b.box(paint, x, 2.85, z, 1.9, 0.2, 0.6)
  b.light(0xffefd5, x, 2.745, z - 0.27, 1.75, 0.05, 0.069)
  for (const [i, c] of [blue, red, gold].entries()) {
    b.round(c, x - 0.67 + i * 0.2, 1.046, z - 0.36, 0.086, 0.36)
    b.round(white, x - 0.67 + i * 0.2, 1.216, z - 0.36, 0.073, 0.055)
  }
}

function tires(b: Brickwork, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const y = i * 0.39 - 0.52,
      u = x + (i % 2) * 0.04
    b.round(night, u, y, z, 0.625, 0.37, 'y', true)
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12
      b.box(0x202834, u + Math.sin(a) * 0.62, y, z + Math.cos(a) * 0.62, 0.134, 0.31, 0.05, 0.16, a)
    }
    b.round(silver, u, y + 0.184, z, 0.366, 0.022)
    b.round(ink, u, y + 0.2, z, 0.275, 0.03)
  }
}

function number(b: Brickwork, x: number, y: number, z: number, n: number) {
  b.box(ink, x, y, z, 2.41, 1.86, 0.085)
  b.box(trim[n], x, y - 0.895, z - 0.048, 2.4, 0.09, 0.02)
  for (const [i, segments] of ['012345', ['12', '01643', '01623', '5612'][n]].entries()) {
    const px = x - (i - 0.5) * 0.919
    for (const c of segments) {
      const [dx, dy, w, h] = [
        [0, 2, 1.85, 0.44],
        [1, 1, 0.44, 1.88],
        [1, -1, 0.44, 1.88],
        [0, -2, 1.85, 0.44],
        [-1, -1, 0.44, 1.88],
        [-1, 1, 0.44, 1.88],
        [0, 0, 1.85, 0.44],
      ][Number(c)]
      b.light(i ? 0xffcc3a : 0xe5f3ff, px - dx * 0.32, y + dy * 0.315, z - 0.05, w * 0.32, h * 0.315, 0.03)
    }
  }
}

function garage(b: Brickwork, room: number) {
  const paint = trim[room],
    z = room === 0 ? 5 : 7,
    width = room === 0 ? 6.3 : 8.1
  b.box(steel, 0, 3.5, z + 0.23, 33, 10, 0.35)
  for (let i = -9; i <= 9; i++) {
    const x = i * 1.45
    b.box(0x93a8ba, x, 2.48, z, 1.44, 6.58, 0.18)
    b.box(0x283e55, x, 0.14, z - 0.12, 1.44, 2.19, 0.14)
    b.box(paint, x, 1.42, z - 0.13, 1.44, 0.45, 0.14)
    b.box(white, x, 1.76, z - 0.13, 1.44, 0.085, 0.14)
    b.box(ink, x, 4.29, z - 0.15, 1.45, 1.78, 0.24)
    for (const dx of [-0.34, 0.34]) {
      b.light(0xb7ddf7, x + dx, 4.18, z - 0.28, 0.637, 1.3, 0.033)
      b.light(0xf4faff, x + dx, 4.89, z - 0.28, 0.637, 0.14, 0.033)
    }
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 4; k++)
        b.box(
          (k + j) % 2 === 0 ? ink : white,
          x + (k - 1.5) * 0.3625,
          3.1 - j * 0.36,
          z - 0.12,
          0.3625,
          0.361,
          0.1,
          0,
          0,
          'beam',
        )
  }
  b.box(ink, 0, 1.59, z - 0.24, 4.42, 4.55, 0.24)
  for (let y = -0.5; y <= 3.72; y += 0.274) b.box(steel, 0, y, z - 0.36, 4.13, 0.26, 0.13)
  number(b, 0, 2.36, z - 0.48, room)
  for (const side of [-1, 1]) {
    const x = side * width
    b.box(0x384f69, x, 2.58, -0.6, 0.65, 7.25, 18)
    for (let k = -3; k <= 4; k++) {
      b.box(steel, x, 2.3, k * 2, 0.82, 6.26, 0.23)
      b.light(0xb7eaff, x - side * 0.43, 2.42, k * 2, 0.08, 3.15, 0.095)
    }
    for (const y of [1.3, 1.45, 1.6, 3.98])
      b.bar(y === 1.6 ? paint : silver, [x - side * 0.45, y, -7], [x - side * 0.45, y, z], 0.071)
    for (const px of [side * 2.24, x * 0.83]) {
      b.box(ink, px, 2.43, z - 0.28, 0.36, 6.55, 0.67)
      b.box(paint, px, 0.29, z - 0.59, 0.32, 1.95, 0.23)
      b.box(silver, px, 1.52, z - 0.59, 0.32, 0.57, 0.17)
      for (let j = 0; j < 3; j++) b.light(mint, px, 1.345 + 0.178 * j, z - 0.685, 0.21, 0.122, 0.04)
    }
    tools(b, side * 3.435, z - 0.76, side === -1 ? red : blue)
    tires(b, side * (room === 0 ? 4.86 : 5.54), z - 1.29, side === -1 ? 4 : 6)
    if (room === 1) {
      cabinet(b, side * 6.8, 2.34, red)
      const x = side * 3.69
      b.box(ink, x, 1.57, 3.35, 0.64, 4.64, 0.88)
      b.box(red, x, 1.73, 3.08, 0.49, 4.55, 0.76)
      b.box(ink, x, 1.9, 2.68, 0.28, 3.1, 0.08)
      b.light(0xfff0d3, x, 1.9, 2.626, 0.14, 2.9, 0.057)
      for (let j = 0; j < 5; j++) b.box(j % 2 === 0 ? gold : night, x, j * 0.188 - 0.55, 2.95, 0.65, 0.18, 0.73)
      b.box(silver, x, 4.05, 3.42, 0.79, 0.24, 1.16)
      b.box(ink, x, 4.27, 3.42, 0.38, 0.29, 0.38)
    }
    for (let i = 0; i < 4; i++) {
      const u = 3.58 - i * 2.66
      b.box(ink, 0, 5.57, u, width * 2, 0.38, 0.36)
      b.bar(silver, [x, 3.15, u], [x - side * 2.62, 5.61, u], 0.24)
      b.light(0xe4f6ff, side * 2.6, 5.365, u, 4.71, 0.078, 0.17)
    }
  }
  if (room === 1) crane(b, 0, 4.6, 4.56, 16)
}

/** A gantry on rails, with a traveling trolley, chain and hook. */
function crane(b: Brickwork, x: number, y: number, z: number, width: number) {
  b.box(gold, x, y, z, width, 0.57, 0.64)
  for (let i = -1; i <= 1; i += 2) b.box(ink, x, y + i * 0.33, z, width, 0.106, 0.72)
  const cx = x - width * 0.24
  b.box(ink, cx, y, z, 1.36, 1.16, 1.05)
  b.box(red, cx, y, z - 0.54, 1.19, 0.66, 0.16)
  for (const s of [-1, 1]) {
    b.round(ink, cx + s * 0.19, y - 1.39, z, 0.031, 1.8)
    b.round(silver, cx + s * 0.32, y, z - 0.62, 0.161, 0.095, 'z')
  }
  b.box(gold, cx, y - 2.39, z, 0.59, 0.37, 0.43)
  b.round(ink, cx, y - 2.76, z, 0.227, 0.14, 'z')
  b.round(steel, cx, y - 2.76, z - 0.079, 0.106, 0.028, 'z')
}

/** Distant scenery stays out beyond the end of the runway. */
function landscape(b: Brickwork, room: number) {
  const sunset = room === 3
  for (let i = -22; i <= 22; i++) {
    const c = 0.5 + 0.5 * Math.sin(i * 6.72 + 0.51),
      peak = Math.pow(0.5 + 0.5 * Math.sin(i * 1.01 + 0.6), 2)
    const x = i * 1.84,
      z = 26 + c * 3
    b.box(sunset ? 0xa88f97 : 0x789db8, i * 3.18, -0.31, 43, 3.5, 2.69 + c * 3 + peak * 1.23, 5)
    b.box(sunset ? 0xa46944 : 0x638880, x, -0.99, z, 2.08, 2.67 + c, 4.75)
    if (i % 5 === 0) b.light(sunset ? 0xfff3da : 0xf8ffff, i * 2.8, 3.1 + c * 1.74, 39, 5.92, 0.4 + 0.31 * peak, 2.3)
    if (!sunset && c > 0.31 && i % 3 !== 0) {
      const h = 0.43 + c * 0.68
      b.round(0x563d2c, x, h * 0.32, z - 3.6, 0.116, h * 1.12)
      for (let j = 0; j < 4; j++)
        b.box(
          j === 0 ? 0x235354 : 0x3d7665,
          x,
          h * (0.77 + j * 0.29),
          z - 3.6,
          h * (1.23 - 0.24 * j),
          h * 0.37,
          h * (1.23 - 0.24 * j),
          0,
          i * 0.9,
        )
    }
  }
  if (sunset) {
    for (const x of [-9, 6, 12]) {
      const h = x < 0 ? 4 : 3
      b.box(ink, x, h * 0.5, 20, 0.68, h, 0.47)
      b.box(gold, x, h, 20, 10, 0.49, 0.39)
      for (let y = 0; y < h; y++) b.bar(gold, [x - 0.34, y, 19.71], [x + 0.34, y + 1, 19.71], 0.12)
      b.box(gold, x, h + 0.55, 20, 0.21, 1.35, 0.21)
      b.bar(steel, [x, h + 1.16, 20], [x - 4.4, h, 20], 0.047)
      b.bar(steel, [x, h + 1.16, 20], [x + 4.4, h, 20], 0.047)
      b.round(ink, x + 3.7, h - 0.83, 20, 0.03, 1.65)
      b.box(red, x + 3.7, h - 1.69, 20, 0.29, 0.27, 0.29)
    }
  } else {
    // Tower, windsock, runway edge lights.
    const x = 5.75
    b.round(silver, x, 1.74, 18, 0.66, 4.04)
    for (const y of [1, 2]) b.round(red, x, y, 18, 0.69, 0.4)
    b.round(ink, x, 3.32, 18, 1.26, 0.23)
    b.round(0x2270a3, x, 3.76, 18, 1.02, 0.76)
    b.round(white, x, 4.14, 18, 1.36, 0.19)
    b.round(silver, x, 4.56, 18, 0.055, 0.78)
    b.light(0xff482c, x, 4.98, 18, 0.17, 0.15, 0.17)
    b.round(white, -5.8, 1.14, 16, 0.045, 2.83)
    for (let i = 0; i < 5; i++)
      b.round(i % 2 ? white : red, -5.66 + i * 0.29, 2.55 - i * 0.065, 16, 0.25 - 0.03 * i, 0.315, 'x')
  }
  b.box(sunset ? 0xaa7b59 : 0x779963, 0, -0.72, 25, 110, 0.75, 35)
  b.box(steel, 0, -0.31, 10.71, 43, 0.094, 5.48)
  for (let i = -13; i <= 13; i++) {
    b.box(white, 2.4 * i, -0.25, 9.9, 1.27, 0.025, 0.13)
    b.box(ink, 1.5 * i, -0.19, 8.1, 0.23, 0.14, 0.21)
    b.light(sunset ? 0xffcb56 : mint, 1.5 * i, -0.081, 8.1, 0.145, 0.09, 0.15)
  }
}

function hangar(b: Brickwork) {
  landscape(b, 2)
  for (const s of [-1, 1]) {
    b.box(ink, s * 8, 3, 0, 0.6, 8, 16)
    b.box(steel, s * 6.37, 3, 6, 3.4, 8, 0.5)
    for (let k = -2; k < 6; k++) {
      const z = k * 1.36 - 1
      b.box(steel, s * 7.43, 3, z, 0.65, 7.13, 0.3)
      b.light(0xd5f4ff, s * 7.63, 4, z + 0.63, 0.29, 2.69, 1.18)
      b.bar(silver, [s * 7.43, 4.32, z], [s * 4.52, 6.5, z], 0.23)
      b.box(0x138d9f, s * 7.47, 1.9, z, 0.83, 0.37, 1.45)
    }
    b.box(ink, s * 4.71, 3, 5.5, 0.52, 7.27, 0.93)
    for (let k = 0; k < 7; k++) b.box(k % 2 === 0 ? gold : night, s * 4.71, k * 0.316, 5, 0.51, 0.307, 0.16)
    b.light(0xdafaff, s * 4.71, 3.24, 5, 0.103, 1.97, 0.06)
    number(b, s * 6.2, 2.68, 5.41, 2)
    cabinet(b, s * 5.86, 4.21, trim[2])
    for (let i = 0; i < 3; i++) {
      b.box(ink, 0, 6.27, 4.64 - i * 3.12, 15.5, 0.69, 0.42)
      b.light(0xe5ffff, s * 3.12, 5.89, 4.64 - i * 3.12, 5.3, 0.07, 0.23)
    }
  }
  b.box(0x32688d, 0, 5.29, 6.09, 13, 2.43, 0.32)
  for (let i = -14; i <= 14; i++) b.box(i % 2 === 0 ? white : trim[2], i * 0.39, 4.26, 5.9, 0.39, 0.29, 0.21)
}

function yard(b: Brickwork) {
  landscape(b, 3)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = s * (4.36 + (i % 2) * 2.65),
        y = Math.floor(i / 2) * 1.64 + 0.55,
        z = 7.9 + (i % 2) * 1.2
      const color = [0xc34225, 0x0c8687, 0x3071aa, 0xffb01b][s > 0 ? i : 3 - i]
      b.box(color, x, y, z, 2.57, 1.59, 2.94)
      for (let j = -5; j <= 5; j++) b.box(color, x + j * 0.214, y, z - 1.48, 0.078, 1.39, 0.12)
      for (const end of [-1, 1]) {
        b.box(steel, x + end * 1.18, y, z - 1.55, 0.087, 1.62, 0.081)
        b.box(ink, x, y + end * 0.757, z - 1.53, 2.61, 0.114, 0.095)
      }
    }
    const x = s * 3.72
    for (let i = -2; i <= 4; i++) {
      b.box(ink, x, i + 0.495, 5, 0.82, 0.98, 0.63)
      for (const side of [-1, 1]) {
        b.box(gold, x + side * 0.436, i + 0.495, 5, 0.134, 1.015, 0.91)
        b.bar(gold, [x - 0.4, i, 5 + side * 0.3], [x + 0.4, i + 0.93, 5 + side * 0.3], 0.132)
      }
    }
    for (let i = -2; i < 4; i++) {
      const px = s * 5.42,
        z = i * 1.35
      b.box(white, px, 0.082, z, 0.34, 0.69, 1.31)
      b.box(i % 2 ? white : red, px, 0.196, z, 0.37, 0.38, 1.31)
      b.round(i % 2 ? white : red, px, 0.464, z, 0.14, 0.088)
    }
    number(b, s * 3.72, 2.2, 4.41, 3)
  }
  crane(b, 0, 4.76, 4.71, 12.49)
  for (let i = -10; i <= 9; i++) b.bar(gold, [i, 5, 4.7], [i + 1, 6, 4.7], 0.13)
  b.box(gold, 0, 6, 4.7, 20.97, 0.22, 0.62)
}

export function showroomSet(room: number, kit: BrickworkKit) {
  const b = new Brickwork(),
    set = new THREE.Group()
  floor(b, table(b, room), room)
  if (room < 2) garage(b, room)
  else if (room === 2) hangar(b)
  else yard(b)
  b.build(set, false, kit)
  return set
}
