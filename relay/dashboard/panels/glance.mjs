// How it is right now, in four large numbers.
import { levelOf, meter } from '../cards.mjs'
import { $, el } from '../dom.mjs'
import { bytes, count, many, percent, rate, time } from '../words.mjs'

const card = (title, big, ...under) => el('div', 'card', el('h3', '', title), el('div', 'big', big), ...under),
  under = text => el('div', 'under', text)

export function drawGlance({ now, limits, dayLeft }) {
  const traffic = limits.find(l => l.name === 'traffic')
  $('glance').replaceChildren(
    card(
      'Players online',
      count(now.hosts + now.guests),
      under(
        `${many(now.hosts, 'host')}, ${many(now.guests, 'guest')}${now.away ? `, ${count(now.away)} cut off and expected back` : ''}`,
      ),
    ),
    card(
      'Worlds open',
      count(now.worlds),
      under(
        `${count(now.listed)} public, ${count(now.worlds - now.listed)} not on the list` +
          (now.parties
            ? `. ${count(now.parties)} ${now.parties === 1 ? 'party' : 'parties'}, ${count(now.inParties)} people in them`
            : ''),
      ),
    ),
    card('Traffic now', rate(now.out), under(`sent. ${rate(now.in)} received`)),
    card(
      'Sent today',
      bytes(traffic.used),
      meter(traffic.used / traffic.most, levelOf(traffic)),
      under(`${percent(traffic.used / traffic.most)} of ${bytes(traffic.most)}. Starts again in ${time(dayLeft)}`),
    ),
  )
}
