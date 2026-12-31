import * as T from 'three'
import { badge, canvas } from '../football/paint.ts'

type Pen = CanvasRenderingContext2D
const ink = '#231929'
const white = '#fffdf4'
const bright = ['#1fd8ff', '#ffc12e', '#ffd545', '#6bf2cf']
const dark = ['#062658', '#651928', '#153c5c', '#083658']
function oval(g: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}
function line(g: Pen, path: string, width: number, color = ink) {
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke(new Path2D(path))
}
function fill(g: Pen, path: string, color: string) {
  g.fillStyle = color
  g.fill(new Path2D(path))
}
function portrait(g: Pen, id: number, loud: boolean) {
  for (const side of [-1, 1]) {
    g.save()
    g.translate(64, 0)
    g.scale(side, 1)
    if (id === 4 || id === 7) {
      fill(g, 'M3 44 Q18 39 40 44 L36 61 Q26 76 10 65 Q4 61 3 44', ink)
      line(g, 'M15 53 L26 48 M29 54 l4 -2', 3, '#94ccee')
      line(g, 'M0 47 h8 M37 47 h10', 5)
    } else {
      if (id === 1 || (loud && (id === 5 || id === 6))) line(g, 'M12 57 Q21 43 30 56', 5)
      else {
        oval(g, 21, 53, 6.2, 9, ink)
        oval(g, 19, 49, 2.3, 2.5, white)
        if (id === 2 || id === 5) line(g, 'M25 49 l4 -4', 3)
      }
      line(g, id === 3 ? 'M12 40 L32 33' : side < 0 && id === 0 ? 'M12 30 Q20 25 30 30' : 'M12 36 Q21 32 29 36', 4)
    }
    if (id === 2 || id === 5) {
      for (const [x, y] of [
        [26, 69],
        [34, 68],
        [31, 74],
      ])
        oval(g, x, y, 1.65, 1.85, '#993834')
    } else if (id === 3 || id === 0) {
      line(g, 'M21 71 L38 67', 5.2)
      line(g, 'M28 76 L39 73', 2.8, white)
    }
    if (id === 6) {
      fill(g, 'M0 70 C10 65 18 81 27 70 Q23 90 0 78', ink)
      line(g, 'M14 96 Q6 101 0 101', 4)
    }
    g.restore()
  }
  if (loud && (id === 1 || id === 3 || id === 6)) {
    oval(g, 64, 89, 11, 13, ink)
    oval(g, 65, 95, 6, 3.7, '#ff7573')
  } else if (loud || id === 4 || id === 0) {
    fill(g, 'M42 78 Q63 86 86 76 Q84 102 64 102 Q46 102 42 78', ink)
    fill(g, 'M47 82 Q64 88 81 81 L78 86 Q64 92 50 87 Z', white)
    fill(g, 'M54 96 Q64 89 74 96 Q64 103 54 96', '#fd7169')
  } else {
    line(g, id === 6 ? 'M57 87 Q64 91 71 87' : 'M46 81 Q62 96 82 79', 4.9)
  }
}
function disappointed(g: Pen, eyesClosed: boolean) {
  if (eyesClosed) line(g, 'M32 54 Q43 59 53 52 M75 52 Q86 58 96 54', 5)
  else
    for (const x of [43, 85]) {
      oval(g, x, 53, 6, 8, ink)
      oval(g, x - 2, 50, 2, 2, white)
    }
  line(g, 'M31 40 L52 33 M76 33 L97 40 M46 91 Q64 74 82 91', 5)
}
function mark(g: Pen, team: number) {
  if (team < 2) return badge(g, team, 64, 64, 112)
  const gear =
    'M52 12 H76 L80 24 L94 21 L108 36 L103 48 L116 54 V75 L103 80 L107 95 L91 108 L78 103 L74 116 H53 L49 103 L36 107 L21 92 L25 80 L12 75 V53 L25 48 L21 35 L37 21 L49 25 Z'
  line(g, gear, 12, dark[team])
  fill(g, gear, bright[team])
  oval(g, 64, 64, 31, 31, dark[team])
  fill(g, 'M44 78 L65 58 Q63 39 84 39 L74 50 L81 57 L92 46 Q94 68 74 68 L53 89 Z', white)
}
function print(g: Pen, t: string, foreground: string, shadow: string) {
  g.font = '1000 96px Arial, sans-serif'
  g.textBaseline = 'alphabetic'
  g.textAlign = 'center'
  g.lineWidth = 14
  g.strokeStyle = shadow
  g.strokeText(t, 64, 98, 94)
  g.fillStyle = foreground
  g.fillText(t, 64, 98, 94)
}

/** Two expressions per face. Keeping all the prints on one sheet lets a row
 * of different spectators cheer without swapping meshes or materials. */
export function fanPrints() {
  const { g, map } = canvas(1024, 512)
  g.lineJoin = g.lineCap = 'round'
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 8; i++) {
      g.save()
      g.translate(128 * i, 128 * row)
      if (row < 2) portrait(g, i, row === 1)
      else if (row === 2) {
        if (i < 4) mark(g, i)
        if (i === 4) print(g, '1', white, ink)
        if (i >= 6) disappointed(g, i === 6)
        if (i === 5)
          for (let y = 0; y < 4; y++)
            for (let x = 0; x < 6; x++) {
              g.fillStyle = (x + y) % 2 ? '#092039' : white
              g.fillRect(4 + x * 20, 4 + y * 30, 20, 30)
            }
      } else if (i < 4) print(g, ['12', '23', '8', '77'][i], white, ink)
      else print(g, ['TIDES', 'SPARKS', 'RIVET', 'GO!'][i - 4], bright[i - 4], dark[i - 4])
      g.restore()
    }
  map.anisotropy = 2
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  return map
}
