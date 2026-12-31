import { Euler, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Game } from './game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'eye' | 'figure' | 'stage'>>

/** Where a camera is, which way it looks, and how wide. */
export interface Pose {
  pos: Vector3
  quat: Quaternion
  fov: number
}
export const pose = (): Pose => ({ pos: new Vector3(), quat: new Quaternion(), fov: 40 })
const _e = new Euler(0, 0, 0, 'YXZ'),
  _right = new Vector3(),
  _up = new Vector3(),
  _back = new Vector3(),
  _at = new Vector3(),
  _v = new Vector3()

/** Works out how to look at a plot from a set side and height, so that all of it, and what stands on it up to `high`, fills one part of the screen. */
export function frame(
  out: Pose,
  plot: {
    at: Vector3
    half: number
    /** Half its size along z, where that is not the same. */ deep?: number
    high: number
  },
  look: { yaw: number; pitch: number; away: number },
  area: { left: number; top: number; width: number; height: number },
) {
  const { at, half, high } = plot,
    { away } = look
  out.quat.setFromEuler(_e.set(look.pitch, look.yaw, 0, 'YXZ'))
  _right.set(1, 0, 0).applyQuaternion(out.quat)
  _up.set(0, 1, 0).applyQuaternion(out.quat)
  _back.set(0, 0, 1).applyQuaternion(out.quat)
  _at.copy(at)
  if (look.pitch > -1.5) _at.y += high * 0.42
  // How many pixels a meter may be, one meter from the camera, for every corner to stay inside.
  let scale = Infinity
  for (const x of [-half, half])
    for (const z of [-(plot.deep ?? half), plot.deep ?? half])
      for (const y of [0, high]) {
        _v.set(at.x + x, at.y + y, at.z + z).sub(_at)
        const deep = away - _v.dot(_back)
        scale = Math.min(
          scale,
          (deep * area.width) / 2 / Math.abs(_v.dot(_right)),
          (deep * area.height) / 2 / Math.abs(_v.dot(_up)),
        )
      }
  const dx = area.left + area.width / 2 - innerWidth / 2,
    dy = area.top + area.height / 2 - innerHeight / 2
  out.fov = (2 * Math.atan(innerHeight / 2 / scale) * 180) / Math.PI
  out.pos
    .copy(_at)
    .addScaledVector(_back, away)
    .addScaledVector(_right, (-dx * away) / scale)
    .addScaledVector(_up, (dy * away) / scale)
}
/** Puts the game's camera there. */
export function take(g: Needs, c: PerspectiveCamera, p: Pose) {
  if (Math.abs(c.fov - p.fov) > 0.01) {
    c.fov = p.fov
    c.updateProjectionMatrix()
    g.stage.csm.updateFrustums()
  }
  g.eye.copy(p.pos)
  c.position.copy(p.pos)
  c.quaternion.copy(p.quat)
  c.updateMatrixWorld()
  g.figure.root.visible = false
}
