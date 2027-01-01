import { icon } from './marks.mjs'

// A window whose middle scrolls says so: an arrow over its lower edge, until the end of it is in view.
const watch = new IntersectionObserver(rows => {
  for (const r of rows) r.target.cue.hidden = r.isIntersecting
})
/** Puts the arrow under what scrolls. The mark it returns must stay the last thing in there. */
export function moreBelow(scroller) {
  const end = document.createElement('i'),
    cue = document.createElement('div')
  end.className = 'scrollEnd'
  cue.className = 'moreBelow'
  cue.setAttribute('aria-hidden', 'true')
  cue.innerHTML = icon('next')
  end.cue = cue
  scroller.append(end)
  scroller.after(cue)
  watch.observe(end)
  return end
}
