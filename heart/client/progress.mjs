// A separate pointer makes the switch atomic. Old tabs, including clients
// from before Start over existed, can only write to their abandoned slot.
const original = 'snapyard.lost-heart.1'
const pointer = original + '.runs'
export const version = 1
const object = v => !!v && typeof v === 'object' && !Array.isArray(v)
// The first playtest had no schema marker. A newer schema must never be
// converted back by a tab still playing an older copy of the game.
export function decode(text) {
  if (text == null) return {}
  const record = JSON.parse(text)
  if (!object(record)) throw Error('Unreadable Heart')
  if (record.heartVersion !== undefined && record.heartVersion !== version) throw Error('Newer Heart')
  return record
}
// A restore switches the active save slot. Keep the same companion's
// body selection and separate home in each world across that switch.
export const travelKey = seed => original + '.travel.' + seed
// Early playtest diaries followed the save slot, which changes on restore.
// On entry migrate only this world. Before retiring a slot preserve every
// other world's home as well, without replacing a newer record or deleting
// the originals. No storage scan is needed during normal play.
export function carryTravel(storage, slot, seed, realm) {
  const key = travelKey(seed)
  const legacy = slot + '.travel.' + seed
  if (key === legacy) return
  const names = [legacy]
  if (realm !== undefined) names.push(legacy + '.yard.' + realm)
  else {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (k?.startsWith(legacy + '.yard.')) names.push(k)
    }
  }
  for (const name of names) {
    const old = storage.getItem(name)
    const dest = key + name.slice(legacy.length)
    if (old != null && storage.getItem(dest) == null && activeSlot(storage) === slot) storage.setItem(dest, old)
  }
}
export const touchesRun = (key, book) => key === null || key === pointer || key === book.slot
const prefix = original + '.play.'
function current(storage) {
  const raw = storage?.getItem(pointer)
  if (raw == null) return { slot: original }
  const state = JSON.parse(raw)
  if (
    typeof state?.slot === 'string' &&
    state.slot.startsWith(prefix) &&
    /^\d+-\d+-\d+$/.test(state.slot.slice(prefix.length))
  )
    return state
  throw Error('Unreadable run pointer')
}
export const activeSlot = storage => current(storage).slot
export function hasBackup(storage) {
  try {
    return !!current(storage).backup
  } catch {
    return false
  }
}
export function swapRun(storage, book, restore = false) {
  if (book.problem) return book.problem
  if (!storage || book.joining) return 'Start a solo game with local storage enabled to change runs.'
  try {
    const { slot, backup } = current(storage)
    if (slot !== book.slot) return 'This run changed in a different tab. Refresh first.'
    if (restore && !backup) return 'There is no previous run to restore.'
    const saved = storage.getItem(slot)
    const next = prefix + crypto.getRandomValues(new Uint32Array(3)).join('-')
    const data = restore ? backup : '{}'
    // Check both records before changing the pointer. Copy the old string
    // rather than referencing it, in case an older tab runs its close hook.
    decode(data)
    if (saved != null && (decode(saved).revision || 0) !== book.revision)
      return 'Your save changed in another tab. Refresh before switching runs.'
    if (saved != null) carryTravel(storage, slot, book.identity.seed)
    storage.setItem(next, data)
    try {
      if (slot !== activeSlot(storage) || saved !== storage.getItem(slot)) {
        storage.removeItem?.(next)
        return 'Your save changed in another tab. Refresh before switching runs.'
      }
      storage.setItem(pointer, JSON.stringify({ slot: next, backup: saved || null }))
    } catch (error) {
      storage.removeItem?.(next)
      throw error
    }
    if (slot !== original) {
      try {
        storage.removeItem?.(slot)
      } catch {}
    }
    return ''
  } catch {
    return 'Couldn’t switch runs. Your current save is unchanged.'
  }
}
