import { CHANNEL, pending, RETURNED, type Returned } from '../net/discord.ts'
import { el } from '../ui/dom.ts'

/** The small page that Discord sends a player back to. It passes on what Discord said to the game that is waiting for it, and closes. */
const query = new URLSearchParams(location.search),
  said: Returned = { state: query.get('state') ?? '', code: query.get('code') ?? '' },
  /** Milliseconds that the game has to answer. */
  SOON = 1500
// Nobody needs the code in the address or the history.
history.replaceState(null, '', location.pathname)

const say = (title: string, text: string) =>
  document.body.replaceChildren(
    el('h1', { textContent: title }),
    el('p', { textContent: text }),
    el('a', { href: './', textContent: 'Open Snapyard' }),
  )

// Discord names itself since it could be mixed up with another service. An answer that this browser did not ask for goes nowhere.
if ((query.get('iss') ?? 'https://discord.com') !== 'https://discord.com' || !pending(said.state))
  say(
    'This link is no longer good',
    'Nothing was connected. Open the game in this browser and choose Friends, Account, Connect.',
  )
else {
  const line = new BroadcastChannel(CHANNEL),
    alone = setTimeout(() => {
      // The game that began is gone, as phones do with pages out of sight. A new one goes on from here.
      sessionStorage.setItem(RETURNED, JSON.stringify(said))
      location.replace('./?connect=back')
    }, SOON)
  line.onmessage = e => {
    if ((e.data as { got?: unknown } | null)?.got !== said.state) return
    clearTimeout(alone)
    say('You can close this window', 'Go back to your game.')
    window.close()
  }
  line.postMessage(said)
}
