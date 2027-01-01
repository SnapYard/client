// One Heart, one library. The owner can write only the shelf, learned habits,
// and diary. The practice island never opens the expedition slot.
import { archive, entries } from './archive.mjs'
import { activeSlot, carryTravel, travelKey, version } from './progress.mjs'
import { demoPassport, diary } from './yard-book.mjs'
import { travelForms } from '../sim/homeward.mjs'
import { anatomy, copy, idKey, signature, validName } from '../sim/parts.mjs'
import { limits } from '../sim/trials.mjs'
import { support, supportTip } from '../sim/support.mjs'
import { readPersonality, shape, traits } from '../sim/personality.mjs'
import { readStory, annotate } from '../sim/recollection.mjs'
import { yardScenes } from '../sim/yard-lessons.mjs'

const stale = 'This Heart changed in another tab. Reopen Green Isle to use its latest version.'
const storageError = 'Couldn’t save. Check device storage and try again.'
export function fitIssue(design) {
  const why = limits(design, 5)
  if (why) return why
  const a = anatomy(design)
  if (!a.legs.length) return 'Put a leg under the body before waking up.'
  return supportTip(support(a))
}

const saved = (name, design, id = idKey()) => ({ name, id, design: copy(design) })
const row = b => ({ name: b.name, design: b.design, id: signature(b.design), issue: fitIssue(b.design) })
function shelf(bodies, winners, hidden) {
  const list = new Map()
  for (const item of [...bodies, ...winners]) {
    const key = signature(item.design)
    if (!list.has(key) && (!hidden.has(key) || bodies.includes(item)) && !limits(item.design, 5))
      list.set(key, row(item))
  }
  return [...list.values()]
}

export function returning(storage, preview = false, realm = 'first', present = () => true) {
  const demo = preview && demoPassport()
  const course = !preview && archive(storage)
  if (!preview && (course.problem || course.progress !== 5)) return null
  const who = preview ? demo.who : course.identity
  const key = preview ? demo.key + '.' + realm : travelKey(who.seed)
  if (!preview && storage && present()) {
    try {
      carryTravel(storage, course.slot, who.seed, realm)
    } catch {
      /* Keep the original keys if the device is full. */
    }
  }
  const recordKey = preview ? key + '.workshop' : course.slot
  let raw, pick, initial
  try {
    pick = storage?.getItem(key)
    initial = storage?.getItem(recordKey) ?? null
    raw = JSON.parse(initial)
  } catch {}
  if (preview && raw?.personality) {
    who.personality = readPersonality(raw.personality, who.seed)
    who.story = readStory(raw.story, who.personality)
  }
  const winners = preview ? demo.forms : travelForms({ ...course, bodies: [] })
  let hidden = preview ? new Set(Array.isArray(raw?.hiddenForms) ? raw.hiddenForms : []) : course.hiddenForms
  let bodies = preview ? entries(raw?.bodies) : course.bodies
  // Keep the active campaign shape first, as on the original travel card.
  const active = preview ? null : signature(who.design)
  const book = { who, key, preview, pick: 0 }
  const refresh = chosen => {
    book.shelf = shelf(bodies, winners, hidden)
    book.forms = book.shelf.filter(r => !r.issue)
    if (!book.forms.length && winners.length) {
      const fallback = row(winners[0])
      book.forms.push(fallback)
      book.shelf.unshift(fallback)
    }
    const preferred = book.forms.findIndex(b => b.id === active)
    if (preferred > 0) book.forms.unshift(...book.forms.splice(preferred, 1))
    book.pick = Math.max(
      0,
      book.forms.findIndex(b => b.id === chosen),
    )
  }
  refresh(pick)
  if (!book.forms.length) return null
  const activeWorld = () => {
    try {
      return present() && (preview || recordKey === activeSlot(storage))
    } catch {
      return false
    }
  }
  const log = (book.log = diary(book, storage, realm, Date.now(), activeWorld))
  // Compare the full snapshot before committing, including the slot pointer
  // and seed. A tab with an old shape must not resurrect a deleted body.
  const commit = fields => {
    try {
      if (!storage) return storageError
      if (!activeWorld() || (storage.getItem(recordKey) ?? null) !== initial) return stale
      const next = { ...raw, ...fields, heartVersion: version, revision: (Number(raw?.revision) || 0) + 1 }
      const text = JSON.stringify(next)
      storage.setItem(recordKey, text)
      raw = next
      initial = text
      return ''
    } catch {
      return storageError
    }
  }
  book.select = id => {
    const i = book.forms.findIndex(b => b.id === id)
    if (i < 0) return 'This body needs a change on the jack first.'
    try {
      if (storage) {
        if (!activeWorld() || (storage.getItem(recordKey) ?? null) !== initial) return stale
        storage.setItem(key, id)
      }
    } catch {
      return storageError
    }
    book.pick = i
    return ''
  }
  function update(list, removed) {
    const id = book.forms[book.pick].id
    const why = commit({ bodies: list, hiddenForms: [...removed], draftOffShelf: undefined })
    if (why) return why
    bodies = list
    hidden = removed
    refresh(id)
    return ''
  }
  // Only suppress a fallback thumbnail. The gate-winning originals are
  // retained for the island, including the final Heart chamber.
  book.remove = id => {
    if (id === book.forms[book.pick].id) return 'Switch to another body before deleting this one.'
    if (!book.shelf.some(b => b.id === id)) return stale
    const removed = new Set(hidden)
    removed.add(id)
    return update(
      bodies.filter(b => signature(b.design) !== id),
      removed,
    )
  }
  book.store = (design, label) => {
    const why = limits(design, 5)
    if (why) return why
    const name = validName(label, '')
    if (!name) return 'Give this body a name.'
    const id = signature(design)
    if (book.shelf.some(o => o.id !== id && o.name.toLowerCase() === name.toLowerCase()))
      return 'That name belongs to another body.'
    const list = bodies.slice()
    const old = list.findIndex(b => signature(b.design) === id)
    if (old < 0) list.push(saved(name, design))
    else list[old] = saved(name, design, list[old].id)
    const removed = new Set(hidden)
    removed.delete(id)
    return update(list, removed)
  }
  book.rename = (id, label) => {
    const b = book.shelf.find(o => o.id === id)
    return b ? book.store(b.design, label) : stale
  }
  book.learn = (moment, goal) => {
    const scene = yardScenes[moment?.site]
    const k = scene?.trait,
      mask = moment?.mask
    if (
      log.away ||
      !Number.isInteger(k) ||
      !Number.isInteger(mask) ||
      mask < 0 ||
      mask > 255 ||
      mask & 64 ||
      ![0, 1].includes(goal)
    )
      return 'Choose a moment with your companion.'
    const net = who.personality
    const expected = shape(net, mask, k, goal, who.seed).next
    const story = annotate(who.story || readStory(null, net), net, expected, {
      mask,
      trait: k,
      goal,
      site: moment.site,
    })
    const rows = who.examples?.rows || []
    const examples = rows.length ? { rows, settled: rows.length, base: expected, lessons: story.lessons } : { rows: [] }
    const patch = { personality: expected, story, examples }
    const why = commit(patch)
    if (why) return why
    Object.assign(who, patch)
    return { net, expected, k, goal, scene: mask, ex: { name: traits[k][goal] } }
  }
  return book
}
