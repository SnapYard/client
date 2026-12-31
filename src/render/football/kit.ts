import * as T from 'three'
import { BODY, onChest } from '../body.ts'

/** Where what the game paints on the kit lies on the models of blender/gridiron.py. The pads stand off the figure's chest and
 * lean with it, and the shell stands off its head. */
export const NUMBER = { w: 0.32, h: 0.29, y: 0.895, off: 0.0285 },
  BADGE = { w: 0.171, h: 0.151, y: 1.425, z: 0.02, off: 0.053, turn: -0.14 }

/** Lays a print on the flat of the chest, or with `side` 1 on the back. */
export function onPads(side: number) {
  const depth = (y: number) => -onChest(0, y)[1],
    lean = Math.atan2(depth(NUMBER.y + 0.05) - depth(NUMBER.y - 0.05), 0.1)
  return new T.Matrix4()
    .makeTranslation(0, NUMBER.y - BODY.waist, side * (depth(NUMBER.y) + NUMBER.off))
    .multiply(new T.Matrix4().makeRotationX(side * lean))
    .multiply(new T.Matrix4().makeRotationY(side < 0 ? Math.PI : 0))
}
/** The side of the helmet, over the ear. */
export function onShell(side: number) {
  return new T.Matrix4()
    .makeTranslation(side * (BODY.head[0] + BADGE.off), BADGE.y - BODY.neck, BADGE.z)
    .multiply(new T.Matrix4().makeRotationX(BADGE.turn))
    .multiply(new T.Matrix4().makeRotationY((side * Math.PI) / 2))
}
/** A shirt print around the front of the chest, from side to side. It narrows to the waist as the chest does. */
export function wrap() {
  const COLS = 32,
    rows = [0.768, 0.79, 0.88, 0.985, 1.035, 1.075],
    at: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (const [j, y] of rows.entries()) {
    const wide = onChest(1, y)[0],
      points = Array.from({ length: COLS + 1 }, (_, i) => onChest(wide * (1 - (2 * i) / COLS), y)),
      // Measured on the surface, so that the print is as wide on the cut corners as in front.
      long = [0]
    for (let i = 1; i <= COLS; i++)
      long.push(long[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    for (const [i, [x, z]] of points.entries()) {
      const r = 1 + 0.004 / Math.hypot(x, z),
        n = at.length / 3
      at.push(x * r, y - BODY.waist, z * r)
      uv.push(long[i] / long[COLS], (y - rows[0]) / (rows[rows.length - 1] - rows[0]))
      if (j && i) index.push(n - COLS - 2, n - COLS - 1, n - 1, n - 1, n - COLS - 1, n)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
