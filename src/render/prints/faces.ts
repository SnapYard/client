import { itemOf, type Look } from '../../core/look.ts'
import { at, both, fill, ink, INK, line, mix, oval, ring, star, WHITE, type G } from './tools.ts'

const shine = (g: G, r: number, s: number) => {
  oval(g, WHITE, r * 0.34 * s, -r * 0.38, r * 0.313)
  oval(g, '#ffffffcc', -r * 0.31 * s, r * 0.35, r * 0.133)
}
const lid = (g: G) => line(g, INK, 8, 'M-25 0Q0 14 25 0')
const white = (g: G, rx: number, ry: number) => {
  oval(g, INK, 0, 0, rx + 3.5, ry + 3.5)
  oval(g, WHITE, 0, 0, rx, ry)
  g.save()
  g.clip()
  const top = g.createLinearGradient(0, -ry, 0, ry * 0.23)
  top.addColorStop(0, '#2a223961')
  top.addColorStop(1, '#45306800')
  g.fillStyle = top
  g.fillRect(-rx, -ry, rx * 2, ry * 2)
  g.restore()
}
/** Drawn for the right eye; `s` keeps the glint on the same side in both. */
export const GAZE: Record<string, (g: G, c: string, s: number, skin: string) => void> = {
  bright: (g, c, s) => {
    oval(g, INK, 0, 0, 25, 28)
    oval(g, c, 0, 0, 22, 25)
    oval(g, mix(c, WHITE, 0.19), 0, 12, 15, 9)
    oval(g, INK, 0, -2, 15, 17)
    shine(g, 23, s)
  },
  wide: (g, c, s) => {
    white(g, 32, 35)
    oval(g, c, -3, 0, 15)
    shine(g, 15, s)
  },
  iris: (g, c, s) => {
    white(g, 31, 27)
    oval(g, INK, -2, 0, 23)
    oval(g, c, -2, 0, 20)
    oval(g, mix(c, WHITE, 0.37), -2, 9, 14, 9)
    oval(g, INK, -2, -2, 12)
    shine(g, 19, s)
    line(g, INK, 6, 'M-32 -8Q0 -40 33 -8')
  },
  lashes: (g, c, s) => {
    white(g, 30, 27)
    oval(g, c, -2, 1, 19)
    oval(g, INK, -2, 1, 10)
    shine(g, 19, s)
    line(g, INK, 8, 'M-31 -6Q0 -42 34 -8')
    line(g, INK, 5, 'M29 -14L43 -25M20 -23L30 -38M34 -6L49 -10')
  },
  sleepy: (g, c, _s, skin) => {
    white(g, 30, 26)
    oval(g, c, 0, 5, 16)
    fill(g, mix(skin, '#000000', 0.12), 'M-34 1A34 30 0 0 1 34 1Z')
    line(g, INK, 6.5, 'M-34 1L34 1')
  },
  fierce: (g, c, s, skin) => {
    white(g, 31, 24)
    oval(g, c, -5, 2, 17)
    shine(g, 14, s)
    fill(g, skin, 'M-42 -34L42 -34L42 -26L-34 2Z')
    line(g, INK, 8, 'M-35 1L35 -22')
  },
  happy: g => line(g, INK, 10, 'M-27 12Q0 -34 27 12'),
  wink: (g, c, s) => {
    if (s < 0) {
      oval(g, c, 0, 0, 23, 26)
      shine(g, 23, s)
    } else line(g, INK, 10, 'M-25 6Q2 -18 27 6')
  },
  shifty: (g, c, s, skin) => {
    white(g, 31, 23)
    oval(g, c, 11 * s, 3, 16)
    oval(g, WHITE, 16 * s, 0, 4.8)
    fill(g, skin, 'M-36 -30L36 -30L36 -8L-36 -8Z')
    line(g, INK, 7, 'M-33 -7L33 -7')
  },
  tired: (g, c, _s, skin) => {
    fill(g, mix(skin, '#5b2a66', 0.35), 'M-34 4Q0 66 34 4Z')
    white(g, 29, 26)
    oval(g, c, 0, 4, 9)
    fill(g, mix(skin, '#000000', 0.12), 'M-33 -8A33 28 0 0 1 33 -8Z')
    line(g, INK, 5, 'M-32 -8L32 -8M-22 36Q0 47 22 36')
  },
  anime: (g, c, s) => {
    oval(g, INK, 0, 0, 30, 37)
    oval(g, c, 0, 5, 25, 29)
    oval(g, mix(c, '#ffffff', 0.55), 0, 18, 18, 14)
    oval(g, INK, 0, 0, 11, 15)
    oval(g, WHITE, 10 * s, -14, 10, 12)
    oval(g, WHITE, -10 * s, 13, 5)
  },
  cat: (g, c, s) => {
    fill(g, INK, 'M-37 8Q-12 -36 41 -20Q26 28 -37 8Z')
    fill(g, c, 'M-28 5Q-8 -27 32 -14Q18 20 -28 5Z')
    oval(g, INK, 0, -4, 5, 16)
    oval(g, WHITE, 8 * s, -11, 4)
  },
  robot: (g, c) => {
    g.fillStyle = INK
    g.beginPath()
    g.roundRect(-36, -30, 72, 60, 12)
    g.fill()
    g.fillStyle = c
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) if (x !== 1 || y !== 1) g.fillRect(-21 + x * 15, -21 + y * 15, 12, 12)
  },
  skull: (g, c) => {
    oval(g, c, 0, 2, 35, 39, -0.12)
    oval(g, '#c7271c', 0, 4, 8)
  },
  cross: g => line(g, INK, 11, 'M-20 -20L20 20M20 -20L-20 20'),
  swirl: g => {
    white(g, 31, 31)
    let d = 'M0 0'
    for (let i = 1; i < 46; i++) {
      const a = i * 0.42,
        r = i * 0.62
      d += `L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`
    }
    line(g, INK, 5, d)
  },
}
export const BROWS: Record<string, (g: G, c: string, s: number) => void> = {
  soft: (g, c) => line(g, c, 11, 'M-25 2Q2 -14 27 2'),
  bushy: (g, c) => {
    fill(g, c, 'M-34 8Q-26 -18 6 -20Q34 -18 42 6Q26 -2 18 4Q8 -2 0 5Q-10 0 -18 8Q-26 3 -34 8Z')
  },
  angry: (g, c) => fill(g, c, 'M-34 18L-30 2L34 -20L38 -8Z'),
  worried: (g, c) => line(g, c, 11, 'M-24 -10Q4 -10 29 8'),
  raised: (g, c, s) => line(g, c, 11, s > 0 ? 'M-24 -10Q4 -30 28 -12' : 'M-25 8Q2 2 27 8'),
  thin: (g, c) => line(g, c, 6, 'M-26 6Q4 -18 32 2'),
  joined: (g, c) => {
    line(g, c, 14, 'M-68 8Q-40 8 -30 0Q0 -12 28 4')
  },
  cut: (g, c) => {
    line(g, c, 11, 'M-26 4L-2 -7')
    line(g, c, 11, 'M17 -5L31 5')
  },
}
const teeth = (g: G, d: string, dark = '#5a1216') => {
  fill(g, dark, d)
  g.save()
  g.clip(new Path2D(d))
}
export const MOUTH: Record<string, (g: G, c: string) => void> = {
  smile: (g, c) => line(g, c, 9, 'M-52 -8Q0 40 52 -8M-58 -11Q-53 -14 -48 -11M58 -11Q53 -14 48 -11'),
  grin: (g, c) => {
    const d = 'M-62 -14Q0 -4 62 -14Q50 46 0 46Q-50 46 -62 -14Z'
    teeth(g, d)
    g.fillStyle = WHITE
    g.fillRect(-70, -20, 140, 28)
    oval(g, '#d9505a', 0, 44, 28, 16)
    g.restore()
    line(g, c, 7, d)
  },
  smirk: (g, c) => line(g, c, 9, 'M-34 10Q12 20 46 -12M40 -18Q48 -16 52 -8'),
  open: (g, c) => {
    const d = 'M-44 -20Q0 -26 44 -20Q42 48 0 48Q-42 48 -44 -20Z'
    teeth(g, d)
    g.fillStyle = WHITE
    g.fillRect(-50, -30, 100, 21)
    oval(g, '#d9505a', 0, 46, 26, 22)
    g.restore()
    line(g, c, 6, d)
  },
  calm: (g, c) => line(g, c, 9, 'M-34 4Q0 9 34 4'),
  frown: (g, c) => line(g, c, 9, 'M-44 20Q0 -20 44 20'),
  gritted: (g, c) => {
    const d = 'M-52 -12Q0 -18 52 -12Q58 6 50 22Q0 28 -50 22Q-58 6 -52 -12Z'
    fill(g, WHITE, d)
    line(g, c, 4, 'M-52 5L52 5M-34 -14L-34 24M-17 -15L-17 25M0 -15L0 25M17 -15L17 25M34 -14L34 24')
    line(g, c, 7, d)
  },
  oh: (g, c) => {
    oval(g, c, 0, 8, 23, 28)
    oval(g, '#5a1216', 0, 8, 17, 22)
    oval(g, '#d9505a', 0, 22, 11, 7)
  },
  tongue: (g, c) => {
    fill(g, '#e0606a', 'M-4 14Q-6 50 14 50Q34 48 30 6Z')
    line(g, '#a83640', 4, 'M14 20L15 36')
    line(g, c, 9, 'M-50 -6Q0 34 50 -8')
  },
  fangs: (g, c) => {
    fill(g, WHITE, 'M-32 6L-25 36L-15 13ZM32 6L25 36L15 13Z')
    line(g, INK, 3, 'M-32 6L-25 36L-15 13M32 6L25 36L15 13')
    line(g, c, 9, 'M-50 -4Q0 26 50 -4')
  },
  lips: (g, c) => {
    fill(g, c, 'M-40 2Q-20 -20 -4 -14Q0 -11 4 -14Q20 -20 40 2Q20 32 0 32Q-20 32 -40 2Z')
    line(g, mix(c, '#000000', 0.45), 4, 'M-37 2Q-14 8 0 4Q14 8 37 2')
    oval(g, '#ffffff66', 9, 18, 9, 4)
  },
  gap: (g, c) => {
    const d = 'M-56 -12Q0 -2 56 -12Q46 38 0 38Q-46 38 -56 -12Z'
    teeth(g, d, '#3d0d10')
    g.fillStyle = WHITE
    g.fillRect(-60, -18, 53, 30)
    g.fillRect(11, -18, 50, 30)
    g.fillStyle = '#e8b53a'
    g.fillRect(12, -18, 17, 30)
    g.restore()
    line(g, c, 7, d)
  },
  stitched: (g, c) => {
    line(g, c, 7, 'M-58 2Q0 24 58 2')
    line(g, c, 5, 'M-44 -6L-40 20M-22 0L-20 26M0 2L0 28M22 0L20 26M44 -6L40 20')
  },
  grille: (g, c) => {
    g.fillStyle = INK
    g.beginPath()
    g.roundRect(-56, -16, 112, 48, 12)
    g.fill()
    g.fillStyle = c
    ;[12, 22, 34, 26, 36, 20, 28, 14].forEach((h, i) => g.fillRect(-45 + i * 11.6, 8 - h / 2, 7, h))
  },
  skull: g => {
    fill(g, INK, 'M0 -56L-10 -34L10 -34Z')
    line(g, INK, 6, 'M-66 6L66 6')
    line(g, INK, 5, 'M-54 -10L-54 22M-36 -13L-36 26M-18 -14L-18 28M0 -14L0 28M18 -14L18 28M36 -13L36 26M54 -10L54 22')
  },
}
export const MARKS: Record<string, (g: G, c: string) => void> = {
  cheeks: (g, c) => {
    g.globalAlpha = 0.42
    both(g, 112, 36, () => oval(g, c, 0, 0, 24, 20))
    g.globalAlpha = 1
  },
  freckles: (g, c) => {
    g.globalAlpha = 0.6
    both(g, 100, 24, () =>
      [
        [-18, 0],
        [-6, 9],
        [6, -3],
        [18, 7],
        [30, -2],
        [0, 21],
        [16, 23],
      ].forEach(([x, y]) => oval(g, c, x, y, 4.2)),
    )
    ;[
      [-9, 14],
      [5, 9],
      [15, 17],
    ].forEach(([x, y]) => oval(g, c, x, y, 3.6))
    g.globalAlpha = 1
  },
  stubble: (g, c) => {
    g.globalAlpha = 0.24
    fill(
      g,
      c,
      'M-240 0L-170 10Q-150 44 -88 46Q-60 40 -40 46Q0 36 40 46Q60 40 88 46Q150 44 170 10L240 0L240 160L-240 160Z',
    )
    g.globalAlpha = 1
  },
  scar: (g, c) => {
    line(g, c, 7, 'M88 -86Q104 -30 92 46')
    line(g, c, 4.5, 'M80 -62L112 -66M84 -4L114 -6M80 24L110 26')
  },
  warpaint: (g, c) =>
    both(g, 0, 0, () => {
      fill(g, c, 'M44 14L176 4L176 24L44 32Z')
      fill(g, c, 'M54 42L164 34L164 52L54 58Z')
    }),
  stripes: (g, c) => {
    both(g, 0, 0, () =>
      [0, 1, 2].forEach(i => fill(g, c, `M${92 + i * 26} 8L${106 + i * 26} 8L${98 + i * 22} 74L${88 + i * 22} 74Z`)),
    )
  },
  tiger: (g, c) => {
    both(g, 0, 0, () => {
      fill(g, c, 'M210 -60L112 -46L206 -34ZM214 -12L128 4L210 14ZM206 38L112 44L196 62ZM30 -132L22 -84L10 -132Z')
    })
    fill(g, '#ffffffcc', 'M-46 40Q0 18 46 40Q40 84 0 88Q-40 84 -46 40Z')
    fill(g, '#2a1a18', 'M-15 26L15 26L0 44Z')
  },
  whiskers: (g, c) => {
    both(g, 0, 0, () => line(g, c, 5, 'M72 36L166 18M74 50L172 50M72 64L164 82'))
    fill(g, '#d3687c', 'M-14 24L14 24L0 40Z')
  },
  star: (g, c) => {
    at(g, 70, -24, 1, 1, () => {
      g.fillStyle = c
      star(g, 64, 28, 5)
    })
  },
  mask: (g, c) =>
    fill(
      g,
      c,
      'M-250 -56Q-120 -86 0 -48Q120 -86 250 -56L250 -14Q160 32 92 30Q40 26 16 4Q0 -6 -16 4Q-40 26 -92 30Q-160 32 -250 -14Z',
    ),
  bolt: (g, c) => {
    const d = 'M92 -112L36 -10L74 -12L52 78L128 -38L88 -34L122 -112Z'
    line(g, mix(c, '#000000', 0.55), 8, d)
    fill(g, c, d)
  },
  circuit: (g, c) => {
    both(g, 0, 0, () => {
      line(g, c, 5, 'M210 -30L142 -30L122 -10L122 34L90 60M210 18L158 18L144 40L144 70M50 -132L50 -104L92 -78')
      for (const [x, y] of [
        [90, 60],
        [144, 72],
        [92, -78],
      ])
        ring(g, c, 5, x, y, 7)
    })
  },
  clown: (g, c) => {
    both(g, 68, -25, () => fill(g, WHITE, 'M0 -78Q30 -30 36 0Q30 44 0 56Q-30 44 -36 0Q-30 -30 0 -78Z'))
    oval(g, WHITE, 0, 78, 88, 44)
    oval(g, c, 0, 22, 25)
    oval(g, '#ffffff99', -8, 13, 7)
  },
  plaster: (g, c) => {
    g.save()
    g.translate(104, 32)
    g.rotate(-0.5)
    g.fillStyle = c
    g.beginPath()
    g.roundRect(-42, -15, 84, 30, 14)
    g.fill()
    g.fillStyle = mix(c, '#ffffff', 0.45)
    g.fillRect(-15, -15, 30, 30)
    g.fillStyle = mix(c, '#000000', 0.35)
    for (const x of [-7, 0, 7]) for (const y of [-7, 0, 7]) g.fillRect(x - 1.4, y - 1.4, 2.8, 2.8)
    g.restore()
  },
  wrinkles: (g, c) => {
    g.globalAlpha = 0.55
    line(g, c, 4.5, 'M-50 -112Q0 -122 50 -112M-36 -98Q0 -106 36 -98')
    both(g, 0, 0, () => line(g, c, 4.5, 'M112 -36L134 -46M114 -24L138 -24M112 -12L134 -2M66 34Q82 48 84 66'))
    g.globalAlpha = 1
  },
  runes: (g, c) => {
    both(g, 0, 0, () => line(g, c, 6, 'M112 6L112 62M112 18L134 30L112 40M154 0L154 56M154 28L176 8M154 28L176 48'))
    line(g, c, 6, 'M0 -130L-14 -110L0 -92L14 -110ZM0 -92L0 -78')
  },
}

export function drawFace(g: G, l: Look, blink = false) {
  const [mark] = l.marks,
    m = MARKS[mark],
    under = itemOf('marks', mark)?.under,
    skin = l.marks[0] === 'mask' ? ink(l, 'marks') : ink(l, 'skin'),
    eye = l.gaze[0]
  if (m && under) m(g, ink(l, 'marks'))
  both(g, 68, -25, s => {
    if (blink && canBlink(l)) {
      if (eye === 'robot') {
        g.fillStyle = INK
        g.beginPath()
        g.roundRect(-36, -30, 72, 60, 12)
        g.fill()
        g.fillStyle = ink(l, 'gaze')
        g.fillRect(-21, -3, 42, 7)
      } else if (eye === 'wink' && s > 0) GAZE.wink(g, INK, s, skin)
      else lid(g)
    } else GAZE[eye]?.(g, ink(l, 'gaze'), s, skin)
  })
  both(g, 68, -80, s => BROWS[l.brows[0]]?.(g, ink(l, 'brows'), s))
  at(g, 0, 74, 1, 1, () => MOUTH[l.mouth[0]]?.(g, ink(l, 'mouth')))
  if (m && !under) m(g, ink(l, 'marks'))
}
export const canBlink = (l: Look) => !itemOf('gaze', l.gaze[0])?.still
