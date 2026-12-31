import type { Look } from '../../core/look.ts'
import { drawEmblem, EMBLEM } from './emblems.ts'
import { at, fill, ink, INK, line, mix, oval, ring, star, WHITE, type G } from './tools.ts'

// Capes are drawn from the outside, 0 to 1000 across and down.
/** The cloth's outline: anything outside it is cut away. */
function hem(id: string) {
  if (id === 'ragged') {
    let d = 'M0 0L1000 0L1000 780'
    const y = [900, 760, 960, 800, 990, 720, 930, 810, 1000, 740, 920, 770]
    y.forEach((v, i) => {
      d += `L${1000 - ((i + 0.6) * 1000) / y.length} ${v}`
    })
    return d + 'L0 800Z'
  }
  if (id === 'vampire') {
    let d = 'M0 0L1000 0L1000 1000'
    for (let i = 0; i < 5; i++) d += `Q${900 - i * 200} 850 ${800 - i * 200} 1000`
    return d + 'Z'
  }
  if (id === 'split') return 'M0 0L1000 0L1000 860L760 1000L520 800L505 300L495 300L480 800L240 1000L0 860Z'
  if (id === 'cape' || id === 'short') return 'M0 0L1000 0L1000 930Q500 1060 0 930Z'
  return 'M0 0L1000 0L1000 1000L0 1000Z'
}
/** A compass rose in the colors of the star cloak, aligned with the staff cage. */
function astrolabe(g: G, a: string, b: string) {
  at(g, 500, 500, 1, 1, () => {
    const field = mix(a, INK, 0.28)
    oval(g, field, 0, 0, 283)
    ring(g, b, 20, 0, 0, 280)
    ring(g, b, 8, 0, 0, 242)
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8)
      oval(g, i % 4 ? b : field, 0, -266, 7)
      if (i % 2 === 0) fill(g, b, 'M0 -332L25 -275L0 -215L-25 -275Z')
    }
    // The asymmetric crescent reads at a distance, even when most of the cloak is under a beard or hood.
    fill(g, b, 'M-14 -192A195 195 0 1 0 192 21A147 147 0 1 1 -14 -192Z')
    at(g, 56, -54, 1, 1, () => star(g, 109, 37, 4))
    g.fillStyle = WHITE
    at(g, 56, -54, 1, 1, () => star(g, 45, 14, 4))
    ring(g, field, 6, 0, 0, 301)
  })
  for (const x of [45, 955]) line(g, b, 16, `M${x} 0v960`)
  line(g, b, 13, 'M45 895H285L338 838L500 926L662 838L715 895H955')
  for (const x of [45, 500, 955]) fill(g, b, `M${x} 861l37 53l-37 53l-37 -53Z`)
}

export function drawCape(g: G, l: Look) {
  const id = l.back[0],
    a = ink(l, 'back'),
    b = ink(l, 'back', true),
    dark = mix(a, '#000000', 0.35)
  g.save()
  g.clip(new Path2D(hem(id)))
  g.fillStyle = a
  g.fillRect(0, 0, 1000, 1000)
  // A soft shadow in the folds, so still cloth has some life.
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 164,
      s = g.createLinearGradient(x - 50, 0, x + 50, 0)
    s.addColorStop(0, '#0000')
    s.addColorStop(0.5, '#0000002e')
    s.addColorStop(1, '#0000')
    g.fillStyle = s
    g.fillRect(x - 50, 0, 100, 1000)
  }
  let big = 400,
    y = 470
  if (id === 'knightcape') {
    g.strokeStyle = b
    g.lineWidth = 46
    g.strokeRect(40, -40, 920, 1000)
    g.lineWidth = 10
    g.strokeRect(92, -40, 816, 948)
    for (const flip of [-1, 1])
      at(g, 500, 930, flip, 1, () => {
        fill(g, b, 'M-430 0V-212L-284 -166L-367 -133L-298 -46Z')
        fill(g, a, 'M-416 -141L-389 -105L-408 -69L-432 -105Z')
      })
    if (l.emblem[0] !== 'none') {
      const field = 'M197 232L500 161L803 232L765 536Q738 659 500 794Q262 659 235 536Z'
      fill(g, mix(a, INK, 0.315), field)
      line(g, b, 18, field)
      line(g, b, 9, 'M178 285L209 535Q241 683 500 829Q759 683 791 535L822 285')
      y = 432
    }
    big = 430
  }
  if (id === 'royal') {
    g.fillStyle = b
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 6; c++)
        at(g, 110 + c * 170 + (r % 2) * 60, 110 + r * 118, 0.36, 0.4, () => EMBLEM.crown(g, b))
    g.fillStyle = WHITE
    g.fillRect(0, 880, 1000, 120)
    g.fillRect(0, 0, 70, 1000)
    g.fillRect(930, 0, 70, 1000)
    for (let i = 0; i < 13; i++) fill(g, INK, `M${30 + i * 78} ${915 + (i % 2) * 34}l12 34l-24 0Z`)
    for (let i = 0; i < 9; i++) for (const x of [35, 965]) fill(g, INK, `M${x} ${40 + i * 96}l11 32l-22 0Z`)
    big = 0
  }
  if (id === 'stars') {
    g.fillStyle = b
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 46; i++)
      at(g, rnd() * 1000, rnd() * 940, 1, 1, () => star(g, 10 + rnd() * 26, 5 + rnd() * 6, rnd() > 0.5 ? 5 : 4))
    g.fillRect(0, 962, 1000, 38)
    astrolabe(g, a, b)
    big = 0
  }
  if (id === 'split') {
    line(g, b, 40, 'M0 860L240 1000L480 800L492 300M1000 860L760 1000L520 800L508 300')
    big = 260
    y = 190
  }
  if (id === 'short') {
    line(g, b, 60, 'M0 930Q500 1060 1000 930')
    for (const s of [1, -1])
      at(g, 500, 0, s, 1, () => {
        line(g, b, 22, 'M-450 0V700L-160 940')
        line(g, b, 11, 'M-407 0V652L-326 725')
        fill(g, b, 'M-471 881Q-379 907 -325 908Q-356 808 -471 803Q-424 848 -396 866Z')
        for (const y of [182, 316, 450]) fill(g, b, `M-451 ${y}l48 62l-48 64l-25 -62Z`)
      })
    big = 456
  }
  if (id === 'ragged') {
    g.globalAlpha = 0.6
    for (const [x, v] of [
      [180, 300],
      [620, 220],
      [780, 560],
      [340, 640],
    ])
      line(g, dark, 9, `M${x} ${v}l60 26m-52 24l58 22m-44 26l50 18`)
    g.globalAlpha = 1
  }
  if (id === 'cape') {
    g.fillStyle = dark
    g.fillRect(0, 0, 1000, 26)
  }
  if (id === 'vampire') big = 0
  if (id === 'dust') {
    for (const [v, h] of [
      [640, 26],
      [690, 70],
      [784, 26],
    ]) {
      g.fillStyle = b
      g.fillRect(0, v, 1000, h)
    }
    g.fillStyle = a
    for (let i = 0; i < 12; i++) fill(g, a, `M${i * 84 + 38} 696l34 29l-34 29l-34 -29Z`)
    g.fillStyle = dark
    for (let i = 0; i < 40; i++) g.fillRect(i * 25 + 8, 930, 8, 70)
    big = 320
    y = 330
  }
  if (big) drawEmblem(g, l, 500, y, big)
  // Highlights follow the folds across the embroidery too.
  for (let i = 0; i < 6; i++) {
    const x = 10 + i * 164,
      sheen = g.createLinearGradient(x - 60, 0, x + 60, 0)
    sheen.addColorStop(0, '#fff0')
    sheen.addColorStop(0.58, '#ffffff15')
    sheen.addColorStop(1, '#fff0')
    g.fillStyle = sheen
    g.fillRect(x - 60, 0, 120, 1000)
  }
  g.restore()
}
