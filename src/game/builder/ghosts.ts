import * as THREE from 'three'
import { def } from '../../core/catalog.ts'
import { TINTS } from '../../render/parts.ts'
import type { Builder } from '../builder.ts'
import { wholePiece } from './copying.ts'

const _pos = new THREE.Vector3(),
  _quat = new THREE.Quaternion(),
  _scale = new THREE.Vector3(),
  _ghostCyan = new THREE.Color(0.25, 0.8, 1),
  _hsl = { h: 0, s: 0, l: 0 }

/** Shows the held piece where it would go: in its own color, or red where it cannot. */
export function preview(b: Builder, held: { id: string; color: number }, dt: number) {
  const { snap, ghost } = b,
    jig = b.game.workshop?.jig
  if (!snap) return
  ghost.set(def(held.id))
  ghost.show(jig ? _pos.copy(snap.world.pos).add(jig.origin) : snap.world.pos, snap.world.quat, dt)
  const u = ghost.material.uniforms,
    tint = TINTS[held.color]
  // Grays and black would be lost against the ground, so they glow.
  const gray = 1 - tint.getHSL(_hsl, THREE.SRGBColorSpace).s
  if (snap.valid) u.uColor.value.copy(tint).lerp(_ghostCyan, 0.14 + 0.5 * gray ** 3)
  else u.uColor.value.setRGB(1.5, 0.06, 0.03)
  u.uFill.value = 0.62
  u.uTime.value = b.game.clock
}
/** Lights up the piece you point at. A fitted piece on the cart is drawn in bench coordinates. */
export function highlight(b: Builder, dt: number, holding: boolean) {
  const jig = b.game.workshop?.jig,
    l = b.aim?.link,
    matrix = l && b.game.building && !jig ? b.game.parts.matrixOf(l) : null,
    fitted = l && jig && jig.index(l.part) >= 0 ? jig.build.worldPose(l) : null,
    whole = b.game.building ? wholePiece(b) : null
  if (matrix || whole || fitted) {
    if (fitted) {
      b.hover.set(l!.part.def)
      _pos.copy(fitted.pos).add(jig!.origin)
      _quat.copy(fitted.quat)
    } else if (whole) {
      b.hover.set(def(whole.def))
      _pos.copy(whole.pos)
      _quat.copy(whole.quat)
    } else {
      b.hover.set(l!.part.def, l!.part.def.links > 1 ? l!.index : undefined)
      if (l!.part.def.shutter) b.hover.open(l!.part.def, b.game.sim.garage.opening(l!.part))
      matrix!.decompose(_pos, _quat, _scale)
    }
    b.hover.show(_pos, _quat, dt, true)
    const u = b.hover.material.uniforms
    u.uColor.value.setRGB(0.05, 0.62, 1.25)
    u.uFill.value = holding ? 0.3 : 0.42
    u.uOpacity.value = 0.9
    u.uTime.value = 0.4
  } else b.hover.hide()
}
