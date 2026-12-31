/** What went wrong with the graphics at a start, for the next bug report. It is kept outside the page: a start that failed has no menu to
 * report it from, and the browser itself may have to be started again first. */
const KEY = 'snapyard-start-note'

export function keepNote(facts: string) {
  try {
    localStorage.setItem(KEY, `${new Date().toISOString().slice(0, 16)}Z ${facts}`.slice(0, 300))
  } catch {
    // No storage. The report goes without it.
  }
}
export function readNote() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
/** Once it has been sent. */
export function dropNote() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // It was never kept.
  }
}
