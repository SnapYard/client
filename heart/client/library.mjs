import {
  profile,
  orders,
  preset,
  layoutError,
  validName,
  blank,
  copy,
  edit,
  idKey,
  signature,
  UNIT,
} from '../sim/parts.mjs'
const use = 'heart-lab-1'
export function restore(storage) {
  let save = null
  try {
    save = JSON.parse(storage.getItem(use))
  } catch {}
  const identity = profile(save?.identity ?? {})
  identity.design = layoutError(save?.active) ? preset('tripod') : copy(save.active)
  identity.order = orders.includes(save?.order) ? save.order : 'Follow'
  const bodies = Array.isArray(save?.bodies)
    ? save.bodies
        .filter(o => o && typeof o.id === 'string' && !layoutError(o.design))
        .map(o => ({ name: validName(o.name, 'Body'), id: o.id, design: copy(o.design) }))
    : []
  return { identity, bodies }
}
export function save(storage, record, now = Date.now()) {
  const { identity, bodies } = record
  const { name, seed, order, design } = identity
  try {
    storage.setItem(use, JSON.stringify({ identity: { name, seed, lastSeenAt: now }, active: design, order, bodies }))
    return true
  } catch {
    return false
  }
}
export { signature }
export function keep(book, name, d) {
  const err = layoutError(d)
  if (err) throw Error(err)
  const match = book.bodies.find(o => signature(o.design) === signature(d))
  if (match) return match
  const entry = { id: idKey(), name: validName(name, 'Body ' + (book.bodies.length + 1)), design: copy(d) }
  book.bodies.push(entry)
  return entry
}

export class Jack {
  constructor(initial, check = layoutError) {
    this.check = check
    this.design = copy(initial)
    this.history = []
    this.label = 'Current'
    this.dirty = false
  }
  use(design, label = 'Custom') {
    const err = this.check(design)
    if (err) return err
    this.history.push({ d: this.design, label: this.label })
    if (this.history.length > 100) this.history.shift()
    this.design = copy(design)
    this.label = label
    this.dirty = true
    return ''
  }
  place(hit, kind, n) {
    if (!hit) return 'Tap the face of a piece.'
    const { cell, normal } = hit
    const at = [cell.x, cell.y, cell.z]
    if (kind !== 'erase') for (let i = 0; i < 3; i++) at[i] += normal[i]
    const d = edit(this.design, { at, kind, n: kind === 'leg' || kind === 'wing' ? n : 0 })
    if (typeof d === 'string') return d
    return this.use(d)
  }
  adjust(hit, n) {
    if (!hit) return 'Tap a wing or leg.'
    const d = copy(this.design),
      b = d.cells[hit.index]
    if (!['leg', 'wing'].includes(b.kind)) return 'Tap a wing or leg.'
    b.n = n
    return this.use(d)
  }
  undo() {
    const prev = this.history.pop()
    if (!prev) return 'No more edits to undo.'
    this.design = prev.d
    this.label = prev.label
    this.dirty = true
    return ''
  }
  clear() {
    return this.use(blank(), 'Heart only')
  }
  size(n) {
    return this.use({ ...this.design, unit: UNIT[n] })
  }
}
