import { faces } from '../core/cliff-faces.ts'
import { quay, type Sanctuary } from '../core/sanctuary.ts'
import type { Chart } from './survey.ts'

/** Ink successive contours of the same terraces players hit with the bow of their boat. */
export function coastChart(g: CanvasRenderingContext2D, f: Chart, s: Sanctuary) {
  const [x, z] = s.at
  const contours = faces.slice().sort((a, b) => a[1] + a[4] / 2 - (b[1] + b[4] / 2))
  g.save()
  g.translate(f.x(x), f.z(z))
  g.scale(f.scale, f.scale)
  for (const pad of [6, 3.3, 0]) {
    for (const [u, y, v, w, h, d] of contours) {
      if (w < 2 || d < 2) continue
      const top = y + h / 2
      const color =
        top > 51
          ? '#d7d868'
          : top > 42
            ? '#97c449'
            : top > 32
              ? '#589548'
              : top > 26
                ? '#568960'
                : top > 17
                  ? '#235e45'
                  : top > 6
                    ? '#49805a'
                    : top > 2
                      ? '#80bd69'
                      : '#efd28a'
      g.fillStyle = pad === 6 ? '#3ba5b0' : pad ? '#9cdbcb' : color
      g.fillRect(-v - d * 0.5 - pad, u - w * 0.5 - pad, d + 2 * pad, w + 2 * pad)
    }
  }
  g.fillStyle = '#c9b26d'
  g.fillRect(-50, -5, 96, 9)
  g.fillStyle = '#34764d'
  for (const u of [-32, -14, 13, 31])
    for (const v of [-49, -18, 8, 20, 34]) {
      g.beginPath()
      g.arc(u, v, 4, 0, 2 * Math.PI)
      g.fill()
    }
  g.fillStyle = '#58e4f5'
  for (const [i, j, w] of [
    [-66, -18, 4],
    [-66, 4, 3],
    [-36, 26, 3],
  ])
    g.fillRect(i, j, 19, w)
  const p = quay(s)
  g.fillStyle = '#fac161'
  g.fillRect(p.x - x, p.z - z - 4, 19, 8)
  g.beginPath()
  g.arc(12, -28, 6.5, 0, Math.PI * 2)
  g.fillStyle = '#ee5832'
  g.fill()
  g.lineWidth = 2.8
  g.strokeStyle = '#fff5bd'
  g.stroke()
  g.restore()
}
