// The demonstration belongs to the room, independent of the companion's
// network. Its clock also drives the sound, including for a late observer.
import * as T from 'three'
import { Batch, round, flat } from './mesh.mjs'
import { edge, plastic, alloy } from './sculpt.mjs'
import { rotation, TAU } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'
import { hall, archZ } from '../sim/lock-layout.mjs'

const brass = 0xbd6b24,
  gold = 0xffc057,
  dark = 0x13293e
const face = rotation(0, Math.PI / 2)
const sides = [-1, 1]
const profile = new T.LatheGeometry(
  [
    [0, 0.66],
    [0.22, 0.66],
    [0.27, 0.56],
    [0.44, 0.51],
    [0.55, 0.37],
    [0.59, 0.15],
    [0.64, -0.18],
    [0.74, -0.43],
    [0.94, -0.59],
    [0.94, -0.68],
    [0.84, -0.7],
    [0.57, -0.51],
    [0.38, 0.31],
    [0, 0.41],
  ]
    .reverse()
    .map(([x, y]) => new T.Vector2(x, y)),
  24,
)
const cast = new T.MeshStandardMaterial({
  color: 0xffb333,
  metalness: 0.33,
  roughness: 0.39,
  side: T.DoubleSide,
})

export function towerBell(parent) {
  const assembly = new T.Group(),
    bell = new T.Group(),
    tongue = new T.Group()
  parent.add(assembly)
  assembly.add(bell, tongue)
  assembly.name = 'Bell axle'
  assembly.position.set(0, hall.floor + 5.45, archZ(0) + 1.97)
  const cross = new Batch(assembly, 8, edge, plastic)
  cross.add(0, 1, -0.63, 2.24, 0.42, 1.84, brass)
  cross.add(0, 0.58, -0.51, 0.36, 0.79, 0.35, gold)
  cross.add(0, 0.14, -0.22, 0.88, 0.35, 0.88, dark)
  cross.finish()
  const body = new T.Mesh(profile, cast)
  body.position.y = -0.85
  bell.add(body)
  const bands = new Batch(bell, 10, round, alloy)
  bands.add(0, -0.1, 0, 0.28, 0.42, 0.28, brass)
  bands.add(0, 0.15, 0.29, 0.42, 0.15, 0.42, gold, face)
  for (const [y, d, h, c] of [
    [-0.36, 0.99, 0.076, gold],
    [-0.48, 1.16, 0.065, brass],
    [-1.17, 1.45, 0.064, brass],
    [-1.46, 1.94, 0.093, gold],
    [-1.54, 1.87, 0.073, brass],
  ]) {
    bands.add(0, y, 0, d, h, d, c)
  }
  bands.finish()
  const badge = new Batch(bell, 12, edge, plastic)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    badge.add(
      Math.sin(a) * 0.62,
      -0.859,
      Math.cos(a) * 0.62,
      0.16,
      0.16,
      0.045,
      i === 0 ? 0xfffad0 : brass,
      rotation(a, 0, Math.PI / 4),
    )
  }
  badge.finish()
  const hammer = new Batch(tongue, 4, round, alloy)
  hammer.add(0, -0.72, 0, 0.114, 1.56, 0.114, dark)
  hammer.add(0, -1.69, 0, 0.377, 0.36, 0.377, brass)
  hammer.add(0, -1.71, 0, 0.45, 0.15, 0.45, gold)
  hammer.finish()
  return (x, strike, t) => {
    assembly.position.x = x
    // A half-swing of anticipation. At impact the tongue just meets the lip.
    const wind = Math.sin(t * 2.21) * 0.024
    const drive = ease(-0.36, -0.07, strike) * (1 - ease(0.17, 1.31, strike))
    bell.rotation.z = wind - drive * Math.cos(9.1 * strike) * 0.275
    tongue.rotation.z = wind * 1.72 + drive * Math.cos(10.7 * strike) * 0.161
  }
}

const plum = 0x533b78,
  dusk = 0x302545,
  purple = 0x936ec2
const lilac = 0xc39ee2,
  fleck = 0xffefd1
// Sitting entirely outside the two trigger pads. The bird and its footrest
// retract with the side jamb before even the widest set of wings passes.
export function roost(parent) {
  const bird = new T.Group()
  parent.add(bird)
  bird.name = 'Sleeping Owl'
  bird.rotation.y = 0.5
  const g = new Batch(bird, 56, edge, plastic, true)
  const disks = new Batch(bird, 18, round, plastic, true)
  const glow = new Batch(bird, 12, round, flat, true)
  return (p, t, snooze, shock) => {
    bird.position.copy(p)
    const breath = Math.sin(3.04 * t) * 0.03
    const coo = ease(-0.13, 0.12, snooze) * (1 - ease(0.15, 0.55, snooze))
    const rouse = ease(0, 0.092, shock) * (1 - ease(1, 1.52, shock))
    const blink = ease(0.44, 0.51, shock) * (1 - ease(0.51, 0.57, shock))
    const eyes = rouse * (1 - blink)
    const flap = Math.sin(shock * 21) * rouse
    const chest = 0.57 + breath + 0.063 * coo + 0.128 * rouse
    const head = 0.69 + chest + 0.29 * rouse - 0.1 * coo + 0.034 * flap
    const disk = (b, x, y, z, d, h, c) => b.add(x, y, z, d, h, d, c, face)
    g.add(0, chest, -0.09, 1.16, 1.06, 0.93, plum)
    g.add(0, chest - 0.04, 0.21, 0.94, 0.85, 0.55, lilac)
    g.add(0, head, 0.036, 1.44, 0.84, 1.03, plum)
    g.add(0, head + 0.39, 0, 1.23, 0.18, 0.86, purple)
    for (const s of sides) {
      const x = s * 0.359
      for (let i = -1; i <= 1; ++i) g.add(x * 0.84 + i * 0.11, 0.082, 0.4, 0.098, 0.157, 0.37, gold)
      for (let k = 0; k < 2; ++k)
        g.add(
          s * (0.133 + k * 0.152),
          chest - 0.089 + k * 0.16,
          0.503,
          0.167,
          0.164,
          0.056,
          fleck,
          rotation(0, 0, 0.78),
        )
      const spread = 0.14 + 1.21 * rouse + 0.42 * flap
      for (let i = 0; i < 3; ++i) {
        const h = 0.263 + 0.034 * i
        g.add(
          s * (0.573 + h * Math.sin(spread)),
          chest + 0.24 - h * Math.cos(spread),
          0.17 - i * 0.198,
          0.285,
          0.68 + 0.097 * i,
          0.244,
          i === 0 ? purple : plum,
          rotation(0, 0, s * spread),
        )
      }
      g.add(s * 0.59, head + 0.36, 0.065, 0.394, 0.574, 0.73, purple, rotation(0, 0, -s * 0.47))
      g.add(s * 0.718, head + 0.613, 0.075, 0.243, 0.24, 0.5, lilac, rotation(0, 0, -s * 0.47))
      disk(disks, x, head, 0.52, 0.815, 0.22, dusk)
      disk(disks, x, head, 0.615, 0.726, 0.135, fleck)
      if (eyes > 0.16) {
        disk(glow, x, head, 0.69, 0.586 * eyes, 0.071, 0xffb637)
        disk(disks, x - s * 0.054, head, 0.747, 0.415 * eyes, 0.098, 0x150e28)
        disk(glow, x - 0.076, head + 0.09, 0.81, 0.124 * eyes, 0.042, 0xfff8ed)
      } else {
        for (const d of sides)
          g.add(x + 0.1 * d, head - 0.049, 0.699, 0.241, 0.092, 0.055, dusk, rotation(0, 0, d * 0.312))
      }
      g.add(s * 0.465, head + 0.34, 0.562, 0.601, 0.131, 0.274, lilac, rotation(0, 0, s * (0.26 + rouse * 0.16)))
    }
    g.add(0, head - 0.31, 0.708, 0.235, 0.229, 0.29, gold, rotation(0, 0, 0.785))
    g.add(0, head - 0.396 - 0.08 * (coo + rouse), 0.681, 0.156, 0.178, 0.213, 0xd57624, rotation(0, 0, 0.785))
    g.finish()
    disks.finish()
    glow.finish()
  }
}
