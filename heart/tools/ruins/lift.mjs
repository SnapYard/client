import { bake, SetBuilder, pi, sides, tile, metal, light } from './workshop.mjs'
import { gold, honey, teal, sea, blue, jade, ice, pearl, brass, belt } from './jeweler.mjs'
import { shutters } from './elevator.mjs'
import { rosette } from './path.mjs'
for (const up of [false, true]) {
  const b = new SetBuilder(up ? 'up' : 'down', { key: [0.57, 0.46, 0.31], sky: [0.19, 0.42, 0.55] })
  b.group('car')
  b.box(0, -0.141, 0, 15.934, 0.294, 10.34, teal, tile, 0.067, 1.76)
  b.box(0, 9.865, 0, 16, 0.39, 11.37, blue, tile, 0.064)
  rosette(b, 0, 0.031, 0, 3.576, 16, teal, gold)
  for (const s of sides) {
    for (let i = 0; i < 6; i++) {
      const X = s * (1.417 + i * 1.06)
      b.box(X, 0.028, 0, 0.032, 0.032, 9.92, i === 4 ? gold : jade, metal)
    }
    for (const f of sides) {
      const X = s * 7.665
      b.box(X, 5, f * 4.245, 0.881, 10, 1.141, blue, tile, 0.082)
      b.box(X - 0.399 * s, 5, f * 4.245, 0.147, 9.956, 0.336, honey, metal, 0.027)
      b.box(X - 0.276 * s, 1.11, f * 4.245, 1.076, 0.547, 1.487, gold, metal, 0.059)
      for (let k = 0; k < 9; k++) b.box(X, 4.856, k - 4, 0.119, 9.672, 0.136, teal, tile)
    }
    for (const h of [0.116, 0.723, 1.25, 8.81]) b.box(s * 7.621, h, 0, 0.23, 0.119, 9.684, gold, metal)
    b.lamp(s * 5.31, 2.948, -2.176, 9.12, up ? 0xffc161 : 0x52d8f3, 5.422)
  }
  b.lamp(0, 3.184, 1.07, 6.11, 0xffc179, 4.377)
  shutters(b, 0, 0, -4.44, up, 1, true)
  b.group('chain', { noCast: true })
  for (const s of sides)
    b.place(s * 9.961, 0, 0, (-s * pi) / 2, () => {
      b.box(0, 0, -0.266, 14, 14.528, 0.735, 0x092b37, tile, 0.113)
      for (let j = 0; j < 8; j++) {
        b.box(0, -7.2 + j * 1.8, 0.124, 13, 0.072, 0.172, j % 2 ? teal : sea, tile)
        for (const k of [-3.85, 3.85]) {
          b.box(k, -7.2 + j * 1.8, 0.54, 0.378, 1.142, 0.273, brass, metal, 0.081)
        }
      }
      b.arc(0, 0, 0.66, 2.159, 2.644, 0.46, gold, metal, 32, 0, pi * 2, 0.062)
      b.disc(0, 0, 0.59, 2.169, 0.489, up ? sea : 0x153d7f, tile, 32)
      for (let j = -2; j <= 2; j++) {
        b.box(j * 0.794, 0, 0.728, 0.12, 4.373 - 0.653 * Math.abs(j), 0.16, teal, tile)
        b.box(j * 0.794, 0, 0.824, 0.044, 4.025 - 0.653 * Math.abs(j), 0.066, up ? pearl : ice, light)
      }
      for (const h of [4, -4]) belt(b, 0, h, 0.276, 13, 1.17, 0.727, teal, 11, true)
    })
  bake(b)
}
