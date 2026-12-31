import { el } from '../ui/dom.ts'
import './frame.css'
import { outside } from './frame.ts'
import { connect, type Link } from './link.ts'
import { standIn } from './mouse.ts'
import { mindEdges } from './safe.ts'

/** The number of the Discord application that shows the game. Without it the game never speaks to Discord, and links show their address. */
const APPLICATION: string = import.meta.env.VITE_DISCORD_APP ?? ''

/** A page inside the frame can open no other. Discord opens it, after asking the player. */
function openOutside(link: Link) {
  document.addEventListener(
    'click',
    e => {
      const a = e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[href][target=_blank]')
      if (!a) return
      e.preventDefault()
      const url = outside(a.href, location.href)
      if (url) void link.open(url).then(ok => ok || showAddress(url))
    },
    true,
  )
}
function showAddress(url: string) {
  const address = el('input', { type: 'text', readOnly: true, value: url, ariaLabel: 'Address' }),
    close = el('button', { className: 'quiet yes', textContent: 'Close' }),
    d = el('dialog', { className: 'outside' }, 'Open this address in your browser', address, close)
  close.onclick = () => d.close()
  d.onclose = () => d.remove()
  document.getElementById('ui')!.append(d)
  d.showModal()
  address.select()
}

/** Everything that is different inside Discord. The page around the game is there by now; the game itself comes later. */
export function start() {
  const mobile = new URLSearchParams(location.search).get('platform') === 'mobile'
  document.body.classList.add('in-discord')
  for (const s of document.styleSheets) mindEdges(s.cssRules)
  standIn(document.getElementById('view')!)
  openOutside(connect(mobile, APPLICATION))
}
