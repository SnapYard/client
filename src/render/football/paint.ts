import * as THREE from 'three'
import { readTime, periodName } from '../../core/football/match.ts'
import { INBOUNDS } from '../../core/football/hash.ts'
import {
  LENGTH,
  touchdown,
  SIDE,
  TEAMS,
  team,
  type Field,
  type FootballSpec,
  overtime,
} from '../../core/football/field.ts'

export const BLUE = ['#0953b9', '#1ad7ff', '#05265b']
export const RED = ['#d63718', '#ffba23', '#58162d']
export const COLORS = [BLUE, RED]
export const MARKS = [
  [
    'M4 78C30 66 19 32 51 19Q81 6 97 38C63 20 59 60 87 52Q79 79 52 75C64 87 82 81 95 71Q81 97 45 89L4 78Z',
    'M9 78Q32 75 43 48Q44 65 65 68Q32 66 35 77L54 84Z',
  ],
  [
    'M46 5L57 34L90 15L72 48L99 55L69 64L75 90L50 73L31 97L30 70L2 78L21 54L4 39L36 42Z',
    'M64 24L31 57L48 56L37 81L72 45L54 46Z',
  ],
]
let paths: Path2D[][] | undefined
type G = CanvasRenderingContext2D
export function badge(g: G, t: number, x: number, y: number, size: number) {
  g.save()
  g.translate(x - size / 2, y - size / 2)
  g.scale(size / 100, size / 100)
  g.strokeStyle = COLORS[t][2]
  g.lineJoin = 'round'
  g.lineWidth = 7
  paths ??= MARKS.map(m => m.map(t => new Path2D(t)))
  g.stroke(paths[t][0])
  for (let k = 0; k < 2; k++) {
    g.fillStyle = k ? '#ffffff' : COLORS[t][1]
    g.fill(paths[t][k])
  }
  g.restore()
}
export function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return { map, g: c.getContext('2d')! }
}
export function letters(g: G, text: string, x: number, y: number, size: number, fill: string, edge = '', width = 0) {
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold ' + size + 'px "Barlow Semi Condensed", sans-serif'
  g.lineJoin = 'round'
  g.lineWidth = width
  if (edge) {
    g.strokeStyle = edge
    g.strokeText(text, x, y)
  }
  g.fillStyle = fill
  g.fillText(text, x, y)
}
/** Marks two feet long and four inches wide at every yard: eight inches in from each sideline, and outward from each inbounds
 * line. On the yard lines a stroke along the inbounds line crosses them. They are painted over whatever else is there. */
function hashes(g: G) {
  const long = 2 / 3,
    wide = 1 / 9,
    side = SIDE - 2 / 9 - long
  g.fillStyle = '#effff4'
  for (let i = 1; i < LENGTH; i++)
    for (const s of [-1, 1]) {
      if (i % 5 === 0) g.fillRect(s * INBOUNDS - (s < 0 ? wide : 0), i - long / 2, wide, long)
      else for (const x of [INBOUNDS, side]) g.fillRect(s < 0 ? -x - long : x, i - wide / 2, long, wide)
    }
}
/** Field paint is laid out in yards. */
function markings(g: G) {
  g.fillStyle = '#effff4'
  for (let i = 0; i <= LENGTH; i++) {
    // The near edge of the white goal stripe is the scoring plane.
    if (i % 5 === 0) g.fillRect(-SIDE, i === 0 ? -0.16 : i === LENGTH ? LENGTH : i - 0.08, SIDE * 2, 0.16)
    if (i % 10 || i === 0 || i === LENGTH) continue
    for (const side of [-1, 1]) {
      g.save()
      // Two yards tall, with their feet twelve yards in from the sideline.
      g.translate(13.6 * side, i)
      g.rotate((-side * Math.PI) / 2)
      g.scale(0.01, 0.01)
      g.fillRect(-16, -138, 32, 280)
      const yards = Math.min(i, 100 - i)
      letters(g, String(yards / 10), -106, 19, 305, '#ffffff')
      letters(g, '0', 106, 19, 305, '#ffffff')
      if (yards !== 50) {
        g.scale(Math.sign(50 - i) * side, 1)
        g.beginPath()
        g.moveTo(195, -44)
        g.lineTo(252, -8)
        g.lineTo(195, 28)
        g.fill()
      }
      g.restore()
    }
  }
}
function endzone(g: G, t: number) {
  const [main, trim, dark] = COLORS[t]
  g.save()
  if (!t) {
    g.translate(0, 100)
    g.rotate(Math.PI)
  }
  const gradient = g.createLinearGradient(0, -10, 0, 0)
  gradient.addColorStop(0, dark)
  gradient.addColorStop(0.22, main)
  gradient.addColorStop(1, main)
  g.fillStyle = gradient
  g.fillRect(-SIDE, -10, SIDE * 2, 10)
  g.save()
  g.beginPath()
  g.rect(-SIDE, -10, SIDE * 2, 10)
  g.clip()
  g.fillStyle = '#ffffff12'
  for (let x = -35; x < 27; x += 3) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 6, -10)
    g.lineTo(x + 7, -10)
    g.lineTo(x + 1, 0)
    g.fill()
  }
  g.restore()
  g.fillStyle = trim
  g.fillRect(-SIDE, -9.87, SIDE * 2, 0.15)
  for (const s of [-1, 1]) badge(g, t, s * 21.1, -5, 7.3)
  g.scale(0.01, 0.01)
  g.transform(1.31, 0, -0.12, 1, 0, 0)
  const pitch = t ? 387 : 466
  for (const [k, ch] of [...TEAMS[t].toUpperCase()].entries()) {
    const x = (k - (TEAMS[t].length - 1) / 2) * pitch
    letters(g, ch, x, -419, 816, trim, dark, 68)
    letters(g, ch, x, -459, 816, '#ffffff', dark, 33)
  }
  g.restore()
}
export function crest(g: G, x: number, y: number, size: number) {
  g.save()
  g.translate(x, y)
  g.scale(size / 100, size / 100)
  const outline = new Path2D('M-50 -23L0 -39L50 -23L38 21L0 43L-38 21Z')
  g.fillStyle = '#0b2650'
  g.strokeStyle = '#ffffff'
  g.lineWidth = 5
  g.stroke(outline)
  g.fill(outline)
  g.lineWidth = 1.6
  g.strokeStyle = '#f9bb25'
  g.stroke(outline)
  g.transform(1, 0, -0.14, 1, 0, 0)
  letters(g, 'BLITZ', 1, -5, 36, 'white', '#0c203f', 4)
  letters(g, 'BAY', 0, 17, 28, '#ffd536', '#0c203f', 3)
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.ellipse(-2, -26, 9, 4, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#133771'
  g.fillRect(-7, -26.8, 10, 1.6)
  for (let u = -6; u <= 2; u += 2) g.fillRect(u, -28, 0.85, 4)
  g.restore()
}
export function turf() {
  const { g, map } = canvas(1920, 3840)
  g.save()
  g.translate(960, 320)
  g.scale(32, 32)
  g.fillStyle = '#0c2741'
  g.fillRect(-30, -10, 60, 120)
  g.fillStyle = '#dff7ff'
  g.fillRect(-SIDE - 0.55, -10, SIDE * 2 + 1.1, 120)
  for (let i = 0; i < 20; i++) {
    g.fillStyle = i % 2 ? '#197a4a' : '#208b53'
    g.fillRect(-SIDE, 5 * i, SIDE * 2, 5)
  }
  for (let i = 0; i < 64; i++) {
    g.fillStyle = i % 2 ? '#c3ffba07' : '#03190804'
    g.fillRect(-SIDE + ((2 * SIDE) / 64) * i, 0, (2 * SIDE) / 64, 100)
  }
  for (const s of [-1, 1]) {
    for (let y = -10; y <= 110; y += 1.5) {
      g.fillStyle = '#819eac'
      g.fillRect(28.91 * s, y, 0.1, 1.03)
    }
    g.fillStyle = '#315672'
    g.fillRect(28.55 * s, 15, 0.1, 70)
  }
  endzone(g, 1)
  endzone(g, 0)
  markings(g)
  crest(g, 0, 50, 13.5)
  hashes(g)
  g.restore()
  // A minute variation in individual blades breaks up the flat paint without another texture.
  const pixels = g.getImageData(0, 0, 1920, 3840),
    v = pixels.data
  let seed = 1461
  for (let j = 0; j < v.length; j += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const d = (seed >>> 28) - 7
    v[j] += d
    v[j + 1] += d
    v[j + 2] += d
  }
  g.putImageData(pixels, 0, 0)
  return map
}
export function screen(g: G, s: Field, spec: FootballSpec) {
  g.fillStyle = '#03132e'
  g.fillRect(0, 0, 1280, 560)
  for (let t = 0; t < 2; t++) {
    const x = t ? 985 : 295,
      sign = t ? 1 : -1
    g.save()
    g.translate(x, 0)
    g.fillStyle = COLORS[t][0]
    g.beginPath()
    g.moveTo(300 * sign, 0)
    g.lineTo(-231 * sign, 0)
    g.lineTo(-322 * sign, 560)
    g.lineTo(360 * sign, 560)
    g.fill()
    g.fillStyle = COLORS[t][1]
    g.transform(1, 0, -sign * 0.16, 1, 0, 0)
    g.fillRect(-228 * sign, 0, sign * 15, 560)
    g.restore()
    badge(g, t, x, 150, 232)
    letters(g, TEAMS[t].toUpperCase(), x, 308, 76, '#fff')
    letters(g, String(s.points[t]), x, 465, 214, '#fff', COLORS[t][2], 9)
  }
  if (s.phase === 'dead' && s.result && touchdown(s)) {
    const t = team(s.carrier)
    g.fillStyle = COLORS[t][0]
    g.fillRect(0, 0, 1280, 560)
    for (const x of [182, 1098]) badge(g, t, x, 190, 313)
    letters(g, TEAMS[t].toUpperCase(), 640, 132, 191, '#fff')
    letters(g, s.result.toUpperCase(), 640, 354, 204, '#ffe840', COLORS[t][2], 18)
    letters(g, s.clock.size ? '+6' : '+7', 640, 497, 107, '#fff')
  } else if (s.phase === 'lobby') {
    letters(g, '11', 640, 170, 164, '#fff')
    letters(g, 'VS', 640, 285, 57, '#ffe34c')
    letters(g, '11', 640, 407, 164, '#fff')
  } else if (s.phase !== 'over' && s.clock.size) {
    letters(g, periodName(s.clock), 640, 145, 64, '#ffe34c')
    letters(g, readTime(s.clock.time), 640, 270, 106, '#fff')
    const title =
      s.unit === 'regular'
        ? ['', '1ST', '2ND', '3RD', '4TH'][s.down] + ' & ' + (s.line === 100 ? 'G' : s.line - s.spot)
        : s.unit.toUpperCase()
    letters(g, title, 640, 389, Math.min(57, 290 / title.length), '#ffe34c')
  } else {
    letters(g, s.phase === 'over' ? 'FINAL' : overtime(s, spec) ? 'OT' : 'DOWN', 640, 145, 57, '#ffe34c')
    if (s.phase === 'over') letters(g, '★', 640, 285, 100, '#fff')
    else letters(g, String(s.down), 640, 258, 133, '#fff')
    letters(
      g,
      s.phase === 'live'
        ? s.left
          ? Math.ceil(s.left) + 's'
          : ''
        : s.phase === 'over'
          ? ''
          : 'TO GO ' + (s.line - s.spot),
      640,
      383,
      54,
      '#ffe34c',
    )
  }
  g.fillStyle = '#020e222d'
  for (let j = 0; j < 560; j += 5) g.fillRect(0, j, 1280, 1.2)
}
