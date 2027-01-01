// What a task brings that the one before it did not have: the words that say so when the gate opens, the marks at the bench, and the
// size that Build starts on there.
import { UNIT, signature } from '../sim/parts.mjs'
import { done, kit, materials, scaleNames } from '../sim/trials.mjs'

/** The size that is new at this task, or -1. */
function newSize(stage) {
  if (stage < 1 || stage >= done) return -1
  const { scales } = kit(stage)
  return scales > kit(stage - 1).scales ? scales - 1 : -1
}
/** Whether this is the task the player is at, and not one that is finished, a side trip or the deck. */
const atTask = info =>
  !info.garden && !info.echoWalk && info.stage > 0 && info.stage < done && info.stage === info.progress

/** What is marked as new on the bench as long as the task lasts. */
export function marks(info) {
  return atTask(info) ? { parts: kit(info.stage).add, size: newSize(info.stage) } : { parts: [], size: -1 }
}
/** The lines that tell what the next task adds. */
export function news(stage) {
  const { add, budget } = kit(stage),
    size = newSize(stage),
    room = 'Up to ' + budget + ' pieces'
  return [
    (add.length > 1 ? 'New parts: ' : 'New part: ') + add.map(p => materials[p].label).join(' and '),
    size < 0 ? room : 'New size: ' + scaleNames[size] + ' · ' + room,
  ]
}
/** Fills the line under the news that a gate is open. `first` is false for a task that was finished before. */
export function announce(line, stage, first) {
  if (!first) {
    const { add, budget } = kit(stage)
    line.textContent = add.map(p => materials[p].label).join(' + ') + ' · ' + budget + ' pieces'
    return
  }
  line.replaceChildren(
    ...news(stage).map(words => {
      const row = document.createElement('span')
      row.textContent = words
      return row
    }),
  )
}

// `book.sizedAt` is the last task at which the player has settled on a size. Until then Build opens there on the new one.
/** The size that Build has to change this body to, or -1 to leave it as it is. */
export function startingSize(book, info, design) {
  const size = atTask(info) ? newSize(info.stage) : -1
  return size > UNIT.indexOf(design.unit) && book.sizedAt < info.stage ? size : -1
}
/** A body that wakes up settles the size, and so does a smaller one on the bench, as only the player can have put it there. */
export function settleSize(book, info, design, awake = false) {
  if (atTask(info) && (awake || startingSize(book, info, design) >= 0)) book.sizedAt = info.stage
}
/**
 * The same out of a save. One from before this was kept has settled if its body is not the one that finished the task before.
 * `body` is what would lie on the bench, if anything does.
 */
export function readSized(saved, progress, body, forms) {
  if (Number.isInteger(saved) && saved >= 0 && saved <= done) return saved
  const won = forms[progress - 1]
  const own = body?.cells.length > 1 && !(won && signature(won) === signature(body))
  return own ? progress : 0
}
