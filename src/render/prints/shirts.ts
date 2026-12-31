import type { Look } from '../../core/look.ts'
import { printed } from '../body.ts'
import { drawEmblem } from './emblems.ts'
import { fill, ink, INK, line, mix, oval, WHITE, type G } from './tools.ts'

/** Shirts: the front is about 430 tall, 460 wide at the waist and 350 at the collar. */
interface Shirt {
  draw?: (g: G, a: string, b: string) => void
  /** Where the emblem goes. */ emblem?: [number, number, number]
  /** Bare arms. */ sleeve?: 'skin'
  /** Cuffs in the second color. */ cuff?: 'b'
}
const buttons = (g: G, c: string, ys: number[], x = 0) =>
  ys.forEach(y => {
    oval(g, c, x, y, 7)
    oval(g, '#0003', x, y, 3)
  })
export const SHIRTS: Record<string, Shirt> = {
  plain: { cuff: 'b' },
  dungarees: {},
  stripes: {
    draw: (g, _a, b) => {
      for (let y = -160; y < 230; y += 74) {
        g.fillStyle = b
        g.fillRect(-260, y, 520, 36)
      }
    },
  },
  suit: {
    draw: (g, a, b) => {
      fill(g, WHITE, 'M-62 -230L62 -230L0 60Z')
      fill(g, b, 'M-15 -214L15 -214L10 -186L24 0L0 34L-24 0L-10 -186Z')
      fill(
        g,
        mix(a, '#ffffff', 0.16),
        'M-62 -230L-104 -230L-116 -120L-84 -104L-100 -84L-4 62L0 48ZM62 -230L104 -230L116 -120L84 -104L100 -84L4 62L0 48Z',
      )
      line(g, mix(a, '#000000', 0.6), 4, 'M0 58L4 230')
      buttons(g, INK, [104, 160], 16)
      fill(g, WHITE, 'M-152 -58L-96 -58L-104 -84L-122 -66L-138 -88Z')
    },
  },
  jacket: {
    emblem: [-112, -30, 56],
    draw: (g, a, b) => {
      const d = mix(a, '#ffffff', 0.17)
      fill(g, b, 'M-54 -230L54 -230L8 -50L8 230L-8 230L-8 -50Z')
      fill(g, d, 'M-54 -230L-124 -230L-142 -118L-60 -74L-22 -20ZM54 -230L124 -230L142 -118L60 -74L22 -20Z')
      line(g, '#b9bfc6', 7, 'M-22 -20L-13 230M22 -20L13 230')
      line(g, '#b9bfc6', 6, 'M-164 82L-86 116M164 82L86 116')
      line(g, mix(a, '#000000', 0.5), 4, 'M-200 170L200 170')
    },
  },
  hoodie: {
    emblem: [0, -34, 104],
    draw: (g, a, b) => {
      const d = mix(a, '#000000', 0.24)
      fill(g, d, 'M-104 -230Q0 -96 104 -230L70 -230Q0 -150 -70 -230Z')
      line(g, b, 9, 'M-34 -160L-38 -88M34 -160L38 -88')
      fill(g, d, 'M-112 86L112 86L150 208L-150 208Z')
      line(g, mix(a, '#000000', 0.45), 4, 'M-112 86L112 86')
    },
  },
  racer: {
    cuff: 'b',
    emblem: [100, -72, 66],
    draw: (g, a, b) => {
      fill(g, b, 'M-240 -20L-60 100L60 100L240 -20L240 70L70 184L-70 184L-240 70Z')
      fill(g, b, 'M-92 -230L-48 -230L-48 100L-92 82Z')
      line(g, '#2a2c30', 7, 'M0 -210L0 230')
      fill(g, mix(a, '#000000', 0.5), 'M-10 -190L10 -190L6 -160L-6 -160Z')
    },
  },
  hero: {
    emblem: [0, -52, 116],
    draw: (g, a, b) => {
      // A badge of our own, with the six even sides of the suit's buckle and the figure's snaps.
      const d = 'M-57 -151L57 -151L114 -52L57 47L-57 47L-114 -52Z'
      fill(g, b, d)
      line(g, mix(a, '#000000', 0.45), 9, d)
      fill(g, mix(a, '#000000', 0.22), 'M-240 40L-150 40L-104 230L-240 230ZM240 40L150 40L104 230L240 230Z')
    },
  },
  tunic: {
    cuff: 'b',
    emblem: [0, 96, 92],
    draw: (g, a, b) => {
      fill(g, b, 'M-46 -230L46 -230L0 10Z')
      line(g, mix(a, '#000000', 0.5), 7, 'M-46 -230L0 12L46 -230')
      line(g, '#e9dcc0', 6, 'M-33 -164L24 -136M33 -164L-24 -136M-22 -106L14 -80M22 -106L-14 -80')
      line(g, mix(a, '#000000', 0.3), 5, 'M-150 -30L-140 200M150 -30L140 200')
    },
  },
  quartered: {
    emblem: [0, -10, 150],
    draw: (g, _a, b) => {
      g.fillStyle = b
      g.fillRect(0, -230, 260, 230)
      g.fillRect(-260, 0, 260, 230)
    },
  },
  robe: {
    cuff: 'b',
    draw: (g, a, b) => {
      fill(g, mix(a, '#000000', 0.2), 'M-110 -230L110 -230L-60 230L260 230L260 -230Z')
      fill(g, b, 'M104 -230L62 -230L-150 230L-100 230ZM-104 -230L-62 -230L-6 -108L-30 -58Z')
    },
  },
  captain: {
    cuff: 'b',
    draw: (g, a, b) => {
      fill(g, WHITE, 'M-58 -230L58 -230L36 -90Q48 -50 20 -36Q30 0 0 6Q-30 0 -20 -36Q-48 -50 -36 -90Z')
      line(g, '#b9b4a6', 3, 'M-24 -110Q0 -96 24 -110M-26 -68Q0 -54 26 -68')
      fill(g, mix(a, '#000000', 0.38), 'M-34 0L34 0L52 230L-52 230Z')
      line(g, b, 13, 'M-60 -230L-42 -20L-60 230M60 -230L42 -20L60 230')
      for (const y of [-60, 10, 80, 150]) {
        buttons(g, b, [y], -88)
        buttons(g, b, [y], 88)
        line(g, b, 6, `M-150 ${y}L-104 ${y}M150 ${y}L104 ${y}`)
      }
    },
  },
  gi: {
    emblem: [104, -60, 56],
    draw: (g, a, b) => {
      fill(g, mix(a, '#000000', 0.14), 'M96 -230L-70 230L-34 230L134 -230Z')
      line(g, mix(a, '#000000', 0.4), 5, 'M-96 -230L12 0M96 -230L-70 230M134 -230L-34 230')
      g.fillStyle = b
      g.fillRect(-260, 122, 520, 44)
      fill(g, b, 'M-22 116L26 116L26 172L-22 172ZM-10 166L-40 240L-12 240L6 166ZM10 166L40 240L64 236L24 162Z')
    },
  },
  sailor: {
    draw: (g, a, b) => {
      fill(g, b, 'M-130 -230L-150 -100L0 34L150 -100L130 -230L64 -230L0 -60L-64 -230Z')
      line(g, a, 7, 'M-128 -112L0 6L128 -112')
      fill(g, '#c4120a', 'M-14 10L14 10L44 96L12 82L0 104L-12 82L-44 96Z')
    },
    emblem: [104, 60, 64],
  },
  check: {
    draw: (g, a, b) => {
      g.globalAlpha = 0.5
      g.fillStyle = b
      for (let i = -230; i < 240; i += 92) {
        g.fillRect(i, -240, 44, 480)
        g.fillRect(-260, i, 520, 44)
      }
      g.globalAlpha = 0.7
      g.fillStyle = mix(a, '#ffffff', 0.7)
      for (let i = -230; i < 240; i += 92) {
        g.fillRect(i + 64, -240, 5, 480)
        g.fillRect(-260, i + 64, 520, 5)
      }
      g.globalAlpha = 1
      fill(g, mix(a, '#ffffff', 0.12), 'M-90 -230L0 -140L90 -230L120 -190L30 -92L0 -130L-30 -92L-120 -190Z')
      line(g, mix(a, '#000000', 0.5), 4, 'M0 -130L0 230')
      buttons(g, WHITE, [-60, 20, 100, 180])
    },
  },
  flowers: {
    draw: (g, a, b) => {
      for (const [x, y, r, k] of [
        [-120, -110, 34, 0],
        [70, -90, 38, 1],
        [-40, 0, 36, 1],
        [140, 30, 36, 0],
        [-150, 70, 40, 1],
        [40, 110, 38, 0],
        [-70, 160, 32, 0],
        [150, 170, 36, 1],
      ] as const) {
        fill(
          g,
          '#12863a',
          `M${x} ${y}q${r * 1.9} ${r * 0.3} ${r * 1.7} ${r * 1.5}q${-r * 1.5} ${-r * 0.1} ${-r * 1.7} ${-r * 1.5}`,
        )
        for (let i = 0; i < 5; i++) {
          const t = i * 1.2566 + k
          oval(g, k ? b : WHITE, x + Math.cos(t) * r * 0.6, y + Math.sin(t) * r * 0.6, r * 0.5)
        }
        oval(g, k ? '#c4120a' : '#f9bd04', x, y, r * 0.28)
      }
      fill(g, mix(a, '#000000', 0.25), 'M-90 -230L0 -110L90 -230L60 -230L0 -150L-60 -230Z')
    },
  },
  robot: {
    cuff: 'b',
    emblem: [-92, 116, 72],
    draw: (g, a, b) => {
      const d = mix(a, '#000000', 0.45)
      g.fillStyle = d
      g.beginPath()
      g.roundRect(-150, -130, 300, 176, 18)
      g.fill()
      g.fillStyle = '#0d2b33'
      g.beginPath()
      g.roundRect(-134, -114, 150, 144, 10)
      g.fill()
      line(g, '#4fd8ff', 7, 'M-122 -34L-92 -34L-76 -82L-52 10L-34 -34L4 -34')
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 2; x++)
          oval(g, [b, '#6dff4a', '#c4120a', '#f9bd04', b, '#4fd8ff'][y * 2 + x], 58 + x * 54, -88 + y * 46, 15)
      for (let i = 0; i < 4; i++) {
        g.fillStyle = d
        g.fillRect(-10 + i * 40, 90, 20, 70)
      }
      for (const [x, y] of [
        [-172, -150],
        [172, -150],
        [-190, 180],
        [190, 180],
      ])
        oval(g, d, x, y, 9)
    },
  },
  ribs: {
    draw: (g, _a, b) => {
      line(g, b, 22, 'M0 -190L0 190')
      for (let i = 0; i < 5; i++) {
        const y = -130 + i * 52,
          w = 142 - i * 9
        line(g, b, 19, `M-18 ${y}Q${-w} ${y - 26} ${-w} ${y + 28}M18 ${y}Q${w} ${y - 26} ${w} ${y + 28}`)
      }
      fill(g, b, 'M-120 160Q-60 130 0 176Q60 130 120 160Q124 220 60 222L0 200L-60 222Q-124 220 -120 160Z')
      line(g, b, 20, 'M-130 -188L-14 -170M130 -188L14 -170')
    },
  },
  quilted: {
    cuff: 'b',
    emblem: [0, -66, 92],
    draw: (g, a, b) => {
      const d = mix(a, '#000000', 0.32)
      for (let i = -9; i < 10; i++)
        line(g, d, 4, `M${i * 52 - 230} -230L${i * 52 + 230} 230M${i * 52 + 230} -230L${i * 52 - 230} 230`)
      fill(g, b, 'M-240 60L240 -20L240 34L-240 114Z')
      line(g, mix(b, '#000000', 0.4), 4, 'M-240 60L240 -20M-240 114L240 34')
      fill(g, mix(a, '#000000', 0.18), 'M-84 -230L84 -230L40 -160L-40 -160Z')
    },
  },
  scrubs: {
    draw: (g, a, b) => {
      line(g, mix(a, '#000000', 0.25), 5, 'M-112 -230L-104 230M60 -230L80 230')
      for (const y of [-130, -60, 10, 80, 150]) {
        buttons(g, b, [y], -62)
        buttons(g, b, [y], 34)
      }
      fill(g, '#c4120a', 'M-70 -230L70 -230L24 -166L40 -110L0 -140L-40 -110L-24 -166Z')
    },
  },
}
export const shirtOf = (l: Look) => SHIRTS[l.shirt[0]] ?? SHIRTS.plain
export function drawShirt(g: G, l: Look) {
  const s = shirtOf(l),
    a = ink(l, 'shirt'),
    b = ink(l, 'shirt', true)
  s.draw?.(g, a, b)
  if (l.shirt[0] !== 'dungarees') {
    // The inset seams leave a clear area for the player's emblem and lapels.
    g.save()
    g.setLineDash([9, 8])
    line(g, '#ffffff54', 3, 'M-161 -196L-195 175L-130 181M161 -196L195 175L130 181')
    g.restore()
    const sides = g.createLinearGradient(-226, 0, 226, 0)
    sides.addColorStop(0, '#00000052')
    sides.addColorStop(0.18, '#0000')
    sides.addColorStop(0.82, '#0000')
    sides.addColorStop(1, '#00000052')
    g.fillStyle = sides
    g.fillRect(-246, -230, 492, 460)
  }
  if (l.shirt[0] === 'dungarees') return
  // The chest is wider and lower than the drawing, which an emblem must not show.
  const [x, y, size] = s.emblem ?? [0, -20, 150],
    at = -y / 1000,
    wide = printed(0.01, at)[0] / 0.01,
    tall = (printed(0, at + 0.01)[1] - printed(0, at)[1]) / 0.01,
    k = Math.sqrt(tall / wide)
  g.save()
  g.translate(x, y)
  g.scale(k, 1 / k)
  drawEmblem(g, l, 0, 0, size)
  g.restore()
}
