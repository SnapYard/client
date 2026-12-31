import { dyeOf, type Look, type SlotId } from '../../core/look.ts'

/** Everything printed on the figure, drawn with the origin in the middle and y down. How large a unit is on the body is `scale` of
 * FACE and SHIRT in ../dress.ts. A shirt is then laid on the chest by `printed` in ../body.ts. */
export type G = CanvasRenderingContext2D
export const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`
export const ink = (l: Look, s: SlotId, second = false) => css(dyeOf(s, l[s], second).hex)
export const mix = (a: string, b: string, t: number) => {
  const p = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map(i =>
      Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}
export const INK = '#17181a',
  WHITE = '#fdfcf8'

export const fill = (g: G, c: string, d: string) => {
  g.fillStyle = c
  g.fill(new Path2D(d))
}
export const line = (g: G, c: string, w: number, d: string) => {
  g.strokeStyle = c
  g.lineWidth = w
  g.lineCap = g.lineJoin = 'round'
  g.stroke(new Path2D(d))
}
export const oval = (g: G, c: string, x: number, y: number, rx: number, ry = rx, turn = 0) => {
  g.fillStyle = c
  g.beginPath()
  g.ellipse(x, y, rx, ry, turn, 0, 7)
  g.fill()
}
export const ring = (g: G, c: string, w: number, x: number, y: number, r: number) => {
  g.strokeStyle = c
  g.lineWidth = w
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.stroke()
}
export const at = (g: G, x: number, y: number, sx: number, sy: number, f: () => void) => {
  g.save()
  g.translate(x, y)
  g.scale(sx, sy)
  f()
  g.restore()
}
/** Draws something at both eyes, mirrored. */
export const both = (g: G, x: number, y: number, f: (s: number) => void) => {
  for (const s of [-1, 1]) at(g, x * s, y, s, 1, () => f(s))
}

export function star(g: G, r: number, inner: number, n: number) {
  g.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const q = i % 2 ? inner : r,
      a = (i * Math.PI) / n
    g.lineTo(Math.sin(a) * q, -Math.cos(a) * q)
  }
  g.closePath()
  g.fill()
}

/** A drawing surface sized in the units that are drawn in, centered. */
export function sheet(
  w: number,
  h: number,
  perUnit: number,
  draw: (g: G) => void,
  centered = true,
  into?: HTMLCanvasElement,
) {
  const c = into ?? document.createElement('canvas'),
    W = Math.round(w * perUnit),
    H = Math.round(h * perUnit)
  if (c.width !== W || c.height !== H) {
    c.width = W
    c.height = H
  }
  const g = c.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  g.setTransform(perUnit, 0, 0, perUnit, centered ? W / 2 : 0, centered ? H / 2 : 0)
  draw(g)
  return c
}
