import { Vector3 } from 'three'
import { def } from '../core/catalog.ts'
import type { Snap } from '../core/snap.ts'
import { PLATE, STUD } from '../core/units.ts'
import type { Builder } from './builder.ts'
import { sound, ui } from './page.ts'

// Exact placing: the arrows, which go stud by stud, and the right click, which centers. Both leave what they moved in `Builder.pin`.

/** One stud, or one plate up and down: the held piece's ghost, or with empty hands the placed piece you are looking at. */
export function nudge(b: Builder, x: number, z: number, y = 0) {
  if (b.game.toolbox.kit) {
    b.game.kits.nudgeKit(x, z, y)
    return
  }
  const held = b.game.toolbox.held,
    part = held ? null : (b.aim?.link?.part ?? null),
    s = b.pin?.placed ? b.pin.snap : b.snap
  if (held ? !s || s.action !== 'place' || (!!def(held.id).wheel && s.clip === null) : !part) {
    sound.deny()
    return
  }
  // One stud of what it holds on to, which may stand an eighth of a turn around.
  const at = held ? s! : { pose: part!.links[0], group: part!.links[0].group, clip: null }
  // It may have been taken away since the last frame.
  if (at.group && !at.group.body.isValid()) {
    sound.deny()
    return
  }
  const { ahead, right } = b.compass(at.group, b.game.sim.snapper.lie(held ? def(held.id) : part!.def, at))
  const by = y
    ? new Vector3(0, y * PLATE, 0)
    : (z ? ahead.multiplyScalar(-z) : right.multiplyScalar(x)).multiplyScalar(STUD)
  let snap: Snap | null = null
  if (held) {
    snap = b.game.sim.snapper.shifted(def(held.id), s!, by, b.ignore)
    sound.tick()
  } else {
    b.game.together.do({ do: 'move', id: part!.id, by: [by.x, by.y, by.z] })
  }
  b.pin = {
    yaw: b.game.yaw,
    pitch: b.game.pitch,
    at: b.game.sim.character.pos.clone(),
    id: held?.id ?? '',
    snap,
    part,
  }
}

/** Right click: the held piece, turned as it is, goes to the center of the piece you point at. Stairs carry the staircase on, there and then. */
export function lineUp(b: Builder) {
  const held = b.game.toolbox.held
  if (!held || b.game.driver.machine) return
  const d = def(held.id),
    aimed = b.aim?.link,
    l = aimed?.group.body.isValid() ? aimed : undefined
  if (d.wheel || l?.part.def.wheel) {
    ui.toast(d.wheel ? 'Wheels go on an axle' : 'Point at a piece that isn’t a wheel')
    sound.deny()
    return
  }
  const step = l && b.game.sim.snapper.extend(d, b.aim!, b.ignore)
  if (step) {
    if (!step.valid) {
      ui.toast(step.reason)
      sound.deny()
      return
    }
    b.pin = null
    b.stance = 0
    b.orientation.copy(step.pose.quat)
    b.snap = step
    b.place()
    return
  }
  const snap = l ? b.game.sim.snapper.center(d, b.orientation, b.aim!, b.snap, b.ignore) : null
  if (!snap) {
    ui.toast('Point at a piece to center on it')
    sound.deny()
    return
  }
  sound.tick()
  b.pin = {
    yaw: b.game.yaw,
    pitch: b.game.pitch,
    at: b.game.sim.character.pos.clone(),
    id: held.id,
    snap,
    part: null,
  }
}

/** Lets go of what the arrows are moving once you have looked or walked away, or it is gone. */
export function checkPin(b: Builder) {
  const p = b.pin
  if (!p) return
  const turned = Math.hypot(Math.sin(b.game.yaw - p.yaw) * Math.cos(b.game.pitch), b.game.pitch - p.pitch)
  if (
    !b.game.building ||
    turned > 0.1 ||
    p.at.distanceToSquared(b.game.sim.character.pos) > 0.5 ||
    p.id !== (b.game.toolbox.held?.id ?? '') ||
    (p.part && !b.game.sim.build.parts.has(p.part.id)) ||
    (p.snap?.group && !b.game.sim.build.groups.has(p.snap.group))
  )
    b.pin = null
}
