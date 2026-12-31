import * as T from 'three'
import { ball, clamp, type Flight } from '../../core/football/field.ts'
import { grid, YARD } from './scale.ts'

// A short wake shows the path of the spiral even over the white midfield paint.
export function trace() {
  const shape = new T.BufferGeometry(),
    points = new T.Float32BufferAttribute(new Float32Array(66), 3),
    colors: number[] = [],
    tri: number[] = []
  for (let i = 0; i <= 10; i++) {
    const j = i * 2
    if (i) tri.push(j - 2, j - 1, j, j, j - 1, j + 1)
    for (let k = 0; k < 2; k++) colors.push(1, 0.89, 0.45, 0.75 * (1 - i * 0.1))
  }
  shape.setIndex(tri)
  shape.setAttribute('position', points)
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const wake = new T.Mesh(
    shape,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  )
  wake.frustumCulled = false
  return {
    wake,
    follow(f: Flight, h: number) {
      const dx = f.to.x - f.from.x,
        dz = f.from.y - f.to.y,
        d = Math.max(1, Math.hypot(dx, dz))
      for (let i = 0; i <= 10; i++) {
        const q = ball({ ...f, age: Math.max(0, f.age - i * 0.014) }),
          k = ((1 - i * 0.094) * 0.128) / d
        const x = q.x * YARD,
          z = grid(q.y)
        points.setXYZ(i * 2, x + dz * k, q.h + h, z - dx * k)
        points.setXYZ(i * 2 + 1, x - dz * k, q.h + h, z + dx * k)
      }
      points.needsUpdate = true
    },
  }
}

/** Let a dropped ball tumble on from the point where the play was whistled dead. */
export function drop(f: Flight, time: number) {
  const at = ball(f),
    t = clamp(f.age / f.duration, 0, 1)
  const v = (4 * f.loft * (1 - 2 * t)) / f.duration
  const impact = Math.sqrt(v * v + 19.62 * (at.h - 0.16))
  const air = (impact + v) / 9.81
  let h = at.h + v * time - 4.905 * time * time
  if (time >= air) {
    let left = time - air,
      bounce = impact * 0.37
    for (let i = 0; i < 3 && left > (2 * bounce) / 9.81; i++) {
      left -= (2 * bounce) / 9.81
      bounce *= 0.46
    }
    h = 0.16 + Math.max(0, left * (bounce - 4.905 * left))
  }
  const drift = (0.09 * (1 - Math.exp(-time * 2.1))) / f.duration
  return { x: at.x + (f.to.x - f.from.x) * drift, y: at.y + (f.to.y - f.from.y) * drift, h }
}
