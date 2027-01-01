import { copy, edit, wingAxis } from './parts.mjs'
import { limits, materials } from './trials.mjs'

// A placement is a pure proposal. The host checks the result against the
// same tray again before taking it off the stand on either island.
export function placeOnHeart(d, stage, hit, tool, n, yaw, reverse = false) {
  if (!hit) return 'Tap a face on the body.'
  const b = hit.cell
  let [x, y, z] = hit.normal
  const kind = materials[tool].kind
  if (kind === 'rotate') {
    const at = [b.x, b.y, b.z]
    let next = d
    for (let j = 0; j < 3; j++) {
      next = edit(next, { kind, at, reverse })
      if (typeof next === 'string') return next
      const err = limits(next, stage)
      if (b.kind === 'wing' && err) continue
      if (err) return err
      const part = next.cells[d.cells.indexOf(b)]
      const face = part.kind === 'wing' ? wingAxis(part) : null
      const orientation = face
        ? face.x > 0
          ? 'right'
          : face.x < 0
            ? 'left'
            : face.z > 0
              ? 'back'
              : 'front'
        : ['front', 'right', 'back', 'left'][part.r || 0]
      return { at, d: next, orientation }
    }
    return 'No room to turn this wing. Clear its path first.'
  }
  const leg = kind === 'leg',
    wing = kind === 'wing'
  // Joints can be fitted to a chosen brick without orbiting underneath it.
  // The player still chooses the parent stud, body shape and every dimension.
  if (leg) {
    x = z = 0
    y = b.kind === 'leg' ? 0 : -1
  }
  if (wing) {
    y = z = 0
    x = b.kind === 'wing' ? 0 : x || Math.sign(b.x) || Math.sign(Math.sin(yaw)) || 1
  }
  if (kind === 'seat') {
    x = z = 0
    y = 1
  }
  if (kind === 'jaw') {
    x = y = 0
    z = -1
  }
  if (kind === 'erase') {
    x = y = z = 0
  }
  const at = [b.x + x, b.y + y, b.z + z]
  const old = d.cells.find(o => o.x === at[0] && o.y === at[1] && o.z === at[2])
  if (old && kind === old.kind && (leg || wing)) {
    const clone = copy(d)
    clone.cells[d.cells.indexOf(old)].n = n
    return { at, d: clone }
  }
  const next = edit(d, { kind, at, n })
  return typeof next === 'string' ? next : { at, d: next }
}
