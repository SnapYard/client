// The owner's draft while a friend has the tools. What is saved stays the owner's own until the tools are back. Then the friend's
// work is saved beside it, so that Undo leads home to it even after the page has been closed.
import { copy, signature } from '../sim/parts.mjs'

/** The owner passes the tools. */
export function lend(book) {
  book.ownDraft = null
}
/** The tools are back: `design` lies on the bench now, and `own` lay there when they went. */
export function settle(book, own, design) {
  book.draft = copy(design)
  book.ownDraft = own && signature(own) !== signature(design) ? copy(own) : null
}
/** The owner's own hand on the bench. `edit` is a change of theirs, which makes what they have now their own. */
export function keepDraft(book, design, edit) {
  book.draft = copy(design)
  if (edit) book.ownDraft = null
}
/** Nothing is on the bench any longer. */
export function clearDraft(book) {
  book.draft = book.ownDraft = null
}
