// The page at /status: asks the relay for its numbers every few seconds, and has each panel draw them. A browser gets this file and all
// that it imports as one script: see joined.ts.
//
// Another panel is a file in panels/ that draws into a section of page.html, and a place in one of the two lists here.
import { $ } from './dom.mjs'
import { named, remember, since } from './history.mjs'
import { drawAlarm } from './panels/alarm.mjs'
import { drawDays } from './panels/days.mjs'
import { drawDetails } from './panels/details.mjs'
import { drawGlance } from './panels/glance.mjs'
import { drawHours } from './panels/hours.mjs'
import { drawTables } from './panels/tables.mjs'

const EVERY = 5000
/** Drawn at every answer, from all that status.ts says. */
const NOW = [drawAlarm, drawGlance, drawDetails]
/** Drawn when there is something new in the history: they are given the `days`, and `now` in minutes since 1970. */
const HISTORY = [drawHours, drawDays, drawTables]

/** The last answer, the minutes in it as text, and when it came. */
let latest = null,
  lately = '',
  answered = 0

function drawHistory() {
  const now = Math.floor(latest.at / 6e4),
    days = named(latest.history.dayColumns, latest.history.days)
  for (const draw of HISTORY) draw({ now, days })
}
function take(s) {
  const first = !latest
  latest = s
  remember(named(s.history.minuteColumns, s.history.minutes))
  answered = Date.now()
  // Before anything is drawn, because what is hidden has no width.
  if (first) $('main').hidden = false
  for (const draw of NOW) draw(s)
  const said = JSON.stringify(s.history.minutes)
  if (first || said !== lately) drawHistory()
  lately = said
}
const fresh = (text, stale) => {
  if ($('fresh').textContent !== text) $('fresh').textContent = text
  document.body.classList.toggle('stale', stale)
}
async function ask() {
  const from = since()
  try {
    const r = await fetch(`/status.json${from === undefined ? '' : `?since=${from}`}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (r.status === 404) return fresh('The relay no longer shows this to your address. It may have changed.', true)
    if (!r.ok) throw new Error(`${r.status}`)
    take(await r.json())
    fresh(`Up to date at ${new Date().toLocaleTimeString()}`, false)
  } catch {
    const last = answered ? ` The last was at ${new Date(answered).toLocaleTimeString()}.` : ''
    fresh(`No answer from the relay.${last} Trying again.`, true)
  }
}
let asking = false
async function again() {
  if (asking || document.hidden) return
  asking = true
  await ask()
  asking = false
}
document.addEventListener('visibilitychange', () => void again())
$('table').addEventListener('toggle', () => latest && drawHistory())
setInterval(again, EVERY)
void again()
