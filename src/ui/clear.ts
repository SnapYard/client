/** Messages come and go over a picture that already has things on it, and nothing may cover anything. */

/** What else may be on the page while somebody plays. */
const FIXED =
    '.sailing, .steps, .tools > *, .team, .rivals, .clock, .lift, .vitals, .hold, .purse, .dash, .coins, .boss, .mark, .tell, .tip, .skill, .pads .pad, .bar, .prompts, .downed, .plan .head, .plan .spot, .arc, .pip-banner, .pip-home',
  /** Pixels between two things. */
  GAP = 8
const seen = (e: Element) => {
  const r = e.getBoundingClientRect()
  return r.width && r.height && shows(e) ? r : null
}
/** Whether something that has a size is not see-through or hidden. Safari can say so itself only since 17.4. */
function shows(e: Element) {
  if (e.checkVisibility) return e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  if (getComputedStyle(e).visibility !== 'visible') return false
  for (let at: Element | null = e; at; at = at.parentElement) if (getComputedStyle(at).opacity === '0') return false
  return true
}
export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
const meet = (a: Box, b: Box, gap: number) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap

/** How many pixels lower `note` has to be to stand clear of all of these, and never more than `most`. */
export function lower(note: Box, others: readonly Box[], most: number) {
  let down = 0
  // From the top one downwards, for clear of one may be on the next.
  for (const o of [...others].sort((a, b) => a.top - b.top)) {
    const at = { ...note, top: note.top + down, bottom: note.bottom + down }
    if (meet(at, o, 2)) down = o.bottom + GAP - note.top
  }
  return down <= most ? Math.max(0, down) : 0
}
/** Everything on the page now that nothing may cover, messages too. */
export const taken = (): Box[] => [...document.querySelectorAll(`.toast, ${FIXED}`)].flatMap(e => seen(e) ?? [])
/** The first of these places for something so wide and so high, by their middles, that lies on none of the boxes. The first of all if none does. */
export function clearSpot<S extends { x: number; y: number }>(spots: S[], wide: number, high: number, boxes: Box[]) {
  const free = ({ x, y }: S) => {
    const at = { left: x - wide / 2, right: x + wide / 2, top: y - high / 2, bottom: y + high / 2 }
    return !boxes.some(b => meet(at, b, 2))
  }
  return spots.find(free) ?? spots[0]
}
/** Moves a message down until it covers nothing. It is asked again while the message is up: the compass may come after it. */
export function settle(note: HTMLElement) {
  note.style.marginTop = ''
  if (!document.body.classList.contains('live')) return
  const { left, right, top, bottom } = note.getBoundingClientRect(),
    others = [...document.querySelectorAll(FIXED)].flatMap(e => (e.contains(note) ? [] : (seen(e) ?? []))),
    down = lower({ left, right, top, bottom }, others, innerHeight * 0.4)
  if (down) note.style.marginTop = `${down}px`
}
/** Whether a tag that floats over somebody is on top of a message, the compass or a button. */
export function covers(tag: HTMLElement) {
  const box = tag.getBoundingClientRect()
  return (
    box.width > 0 &&
    [...document.querySelectorAll(`.toast, ${FIXED}`)].some(e => {
      const r = seen(e)
      return !!r && meet(box, r, 2)
    })
  )
}
