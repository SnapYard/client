// Short directions beside the gate map, where a player would otherwise not know what to do next.
import { anatomy, signature } from '../sim/parts.mjs'
import { hasSight, limits } from '../sim/trials.mjs'

const vault = 4
/** The low way to the spark is 93 cm high. Wings catch at its mouth. */
const fitsLow = a => a.height < 0.93 && a.width < 1 && !a.wings.length
/** Whether this body can go in there and come back with the spark. */
function fetches(design) {
  const a = anatomy(design)
  return fitsLow(a) && !!a.soles.length && !!a.jaw && hasSight(design) && !limits(design, vault)
}
/** The saved body to take for the spark: the one that fetched the key if it is still there, or else any other that fits. */
export function scout({ bodies, identity }) {
  const first = identity.forms[0],
    won = first && signature(first)
  const fit = bodies.filter(b => fetches(b.design))
  return fit.find(b => signature(b.design) === won) ?? fit[0]
}
let asked, shelf, answer
/** What to do about a body that is too big for the spark's way, or nothing if it fits. It is asked many times a second. */
export function smallBody(book, design) {
  const names = book.bodies.map(b => b.id + b.name).join()
  if (asked === design && shelf === names) return answer
  asked = design
  shelf = names
  return (answer = advise(book, design))
}
function advise(book, design) {
  if (fitsLow(anatomy(design))) return ''
  const saved = scout(book)
  return saved
    ? 'The spark’s way is low. Open Build, then My bodies, and choose ' + saved.name + '.'
    : 'The spark’s way is low. Build a small body, such as a tiny scout.'
}
/** How to leave once the island is awake. Only the owner can take everybody back. */
export function wayHome(touch, visiting) {
  const map = touch ? 'Tap the map at the top left' : 'Press Esc for the map'
  return visiting ? map + ', then Leave visit to go.' : map + ', then Back to the pier to leave.'
}
