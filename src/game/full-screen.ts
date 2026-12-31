import { FRAMED } from '../discord/frame.ts'

/** A page that loads anew begins in a window, and a browser fills the screen again only when the player presses something. */

const FULL = 'snapyard-full-screen'

function keep(full: boolean) {
  try {
    if (full) sessionStorage.setItem(FULL, 'yes')
    else sessionStorage.removeItem(FULL)
  } catch {
    // Without session storage the next page stays in its window.
  }
}
function take() {
  try {
    return sessionStorage.getItem(FULL) !== null
  } catch {
    return false
  } finally {
    keep(false)
  }
}

/** Escape means out, L is the player's own answer, and the browser has uses of its own for the F keys. */
const notThis = (e: Event) =>
  e instanceof KeyboardEvent && (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(Escape|KeyL|F\d+)$/.test(e.code))

/**
 * Whoever leaves this page in full screen, wherever in the game they go, is in full screen again on the next one from their first key or
 * click. It lasts for one page in this tab.
 */
export function keepFullScreen(toggle: () => Promise<void>, framed = FRAMED) {
  if (framed) return // Discord decides how big its frame is
  let owed = take() && document.fullscreenEnabled
  const full = () => owed || !!document.fullscreenElement
  addEventListener('beforeunload', () => keep(full()))
  // Safari on an iPad does not say the first.
  addEventListener('pagehide', () => {
    if (full()) keep(true)
  })
  if (!owed) return
  document.addEventListener('fullscreenchange', () => {
    owed = false
  })
  const pressed = (e: Event) => {
    if (!owed || notThis(e)) return
    // The game has the key first: filling the screen uses up the press that capturing the mouse needs too.
    setTimeout(() => {
      // Some keys do not count for a browser, and something else may have used this one up. Then the next will do.
      if (!owed || navigator.userActivation?.isActive === false) return
      owed = false
      void toggle()
    })
  }
  addEventListener('keydown', pressed, true)
  addEventListener('click', pressed, true)
}
