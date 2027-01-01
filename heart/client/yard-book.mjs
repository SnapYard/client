// The travel diary is scoped to this run, Heart and Green Isle world.
// A visitor never opens it. Body and personality edits share the owner's
// Heart, while a home, visits and the choice to put it away belong here.
import { preset, point, signature, xyz } from '../sim/parts.mjs'
import { freshPersonality, shape } from '../sim/personality.mjs'

export function demoPassport() {
  const seed = 378429,
    k = 'snapyard.heart.preview.1',
    flyer = preset('dragon')
  flyer.unit = 0.38
  flyer.cells.push(point(0, 1, 1, 'seat'))
  const form = (name, design) => ({ id: signature(design), name, design })
  const pup = preset('dino')
  pup.cells = pup.cells.filter(b => b.kind !== 'eye')
  for (const x of [-1, 1]) pup.cells.push(point(x, 1, -2, 'eye'), point(x, 0, -2))
  const forms = [form('Pup', pup), form('Scout', preset('mouse')), form('Dragon', flyer)]
  const personality = shape(shape(freshPersonality(seed), 24, 3, 1, seed).next, 3, 1, 1, seed).next
  return { forms, who: { seed, personality, name: 'Pip', inStep: true }, key: k, pick: 0, preview: true }
}
function valid(p) {
  return p && [p.x, p.y, p.z].every(n => Number.isFinite(n) && Math.abs(n) < 1000)
}
const read = (storage, k) => {
  try {
    const raw = storage?.getItem(k)
    if (raw == null) return {}
    const item = JSON.parse(raw)
    if (item?.v === 1) return item
  } catch {}
  // Keep the session playable but never replace an unreadable or future diary.
  return null
}
const save = (storage, k, r) => {
  try {
    if (!storage) return false
    storage.setItem(k, JSON.stringify(r))
    return true
  } catch {
    return false
  }
}
const count = n => (Number.isSafeInteger(n) && n >= 0 && n < 1e7 ? n : 0)
const day = t => new Date(t).toDateString()
export function diary(book, storage, realm, now = Date.now(), active = () => true) {
  const key = book.key + '.yard.' + realm,
    old = read(storage, key) ?? {}
  const when = Number.isFinite(old.seen) ? old.seen : 0
  const again = when > 0 && when < now && day(now) !== day(when)
  const update = patch => {
    if (!active()) return false
    const value = read(storage, key)
    if (!value) return false
    return save(storage, key, { ...value, ...patch(value), v: 1 })
  }
  if (now > when) update(() => ({ seen: now }))
  return {
    again,
    away: old.away === true,
    putAway(away) {
      if (!update(() => ({ away }))) return 'Couldn’t save. Check device storage and try again.'
      this.away = away
      return ''
    },
    // Since when Pip has lived at the bed, if so: the clock of naps and walks goes on while nobody is there.
    stay: Number.isFinite(old.stay) && old.stay > 0 && old.stay <= now && valid(old.bed) ? old.stay : 0,
    settle(stay) {
      if (!update(() => ({ stay }))) return 'Couldn’t save. Check device storage and try again.'
      this.stay = stay
      return ''
    },
    bed: valid(old.bed) ? xyz(old.bed.x, old.bed.y, old.bed.z) : null,
    catches: count(old.catches),
    pats: count(old.pats),
    mark(p) {
      if (!valid(p)) return
      this.bed = xyz(p.x, p.y, p.z)
      update(() => ({ bed: this.bed }))
    },
    visit(t = Date.now()) {
      update(s => ({ seen: Math.max(t, Number.isFinite(s.seen) ? s.seen : 0) }))
    },
    add(field, delta = 1) {
      if (!['catches', 'pats'].includes(field) || !count(delta)) return
      this[field] += delta
      update(s => ({ [field]: Math.max(this[field], count(s[field]) + delta) }))
    },
  }
}
