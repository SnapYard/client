import { FRAMED, pageWith } from '../discord/frame.ts'
import { fullToday } from '../net/full.ts'
import { VERSIONS_MISMATCH } from '../net/messages.ts'
import type { Ending } from '../net/wire.ts'
import { el } from './dom.ts'

/** Says why there is no game here, in place of everything else on the page, with ways to go on. Enter takes the first of them and Escape the last. */
export function notice(title: string, text: string, ...ways: [label: string, href: string][]) {
  const links = ways.map(([textContent, href], i) =>
      el('a', { className: i ? 'quiet' : 'quiet first', href, textContent }),
    ),
    box = el(
      'div',
      { className: 'joining tray', role: ways.length ? 'alert' : 'status' },
      el('h1', { textContent: title }),
      el('p', { textContent: text }),
      ...links,
    )
  // An open window, such as the garage, would cover this and keep the keys that belong to it.
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) d.close()
  document.getElementById('ui')!.replaceChildren(box)
  if (!links.length) return
  addEventListener(
    'keydown',
    e => {
      // The game behind this hears nothing more.
      e.stopImmediatePropagation()
      if (e.repeat || (e.code === 'Enter' && e.target instanceof HTMLAnchorElement)) return
      if (e.code === 'Enter') links[0].click()
      else if (e.code === 'Escape') links.at(-1)!.click()
    },
    { capture: true },
  )
}
/** Why we cannot join, with what to do about it. Whoever sent the link can only help where their island may be closed. */
export function refused(why: string) {
  if (/\bfull$|\bis full:|\brelay\b|different (versions|job rules)|another window$/.test(why))
    return why.endsWith('.') ? why : `${why}.`
  return `${why}. Ask whoever sent the link whether their island is still open.`
}
/** Says why somebody else’s island is over for us. */
export function farewell(how: Ending, saved: boolean) {
  const kept = saved ? ' What you built is saved with their island.' : ''
  if (fullToday(how)) full(fullToday(how) + kept)
  else if (how === 'removed') notice('You were removed', 'You can’t come back to this island.', HOME_WAY)
  else if (how === 'huge')
    notice(
      'That island is too big',
      'It has more in it than your browser could safely build, so you have left it.',
      HOME_WAY,
    )
  else if (how === 'versions')
    notice('You can’t go on together', `${VERSIONS_MISMATCH}.${kept}`, ['Reload', location.href], HOME_WAY)
  else if (how === 'lost')
    notice('You were disconnected', `Your connection was lost.${kept}`, ['Rejoin', location.href], HOME_WAY)
  else notice('This island has closed', `Its owner closed it or lost their connection.${kept}`, HOME_WAY)
}
/** Says that the relay carries no more games today. There is no way to try again: that does not work before the next day. */
export const full = (text: string) =>
  notice(
    'You can’t play together right now',
    text,
    // Inside Discord the way home leads back to the same party.
    FRAMED ? ['Play on your own', pageWith({ alone: 'yes' })] : HOME_WAY,
  )
/** Our own game, which opens at its main menu, for whoever cannot stay on somebody else's island. */
export const HOME_WAY: [string, string] = ['Return to main menu', pageWith()]
