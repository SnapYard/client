import { blockedKick } from '../../core/football/blocked.ts'
import { captain, goalLength, LENGTH, side, TEAMS, type Field } from '../../core/football/field.ts'
import { canCall, canHurry, timeOutAllowed, nextTimed, counting } from '../../core/football/clock.ts'
import { freeKick, isKick, isTry, periodName, readTime, type Package } from '../../core/football/match.ts'
import {
  catchSpot,
  kickOption,
  meters,
  powerAt,
  directionAt,
  powerFor,
  powerTarget,
  ONSIDE_YARDS,
  trajectory,
  receiving,
  fieldKick,
  touchbackSpot,
} from '../../core/football/kicking.ts'
import { FLOWN_TOUCHBACK, penaltySpot, released, tooShort, ZONE } from '../../core/football/landing.ts'
import { el, svg } from '../dom.ts'
import { icon } from '../icons.ts'
import { button, kbd } from './lineup.ts'

const labels: Record<Package, string> = {
  regular: 'Playbook',
  kickoff: 'Kickoff',
  onside: 'Onside kick',
  punt: 'Punt',
  'field goal': 'Field goal',
  point: 'Extra point',
  two: 'Go for two',
  spike: 'Spike',
  kneel: 'Kneel',
}
const posts = () => svg('<path d="M4 3v11h16V3M12 14v8"/>')
const pigskin = () =>
  svg(
    '<path d="M3 21C1 9 9 1 21 3C23 15 15 23 3 21Z"/><path d="M9 15l6-6m-5 1 4 4M3.5 13.5l7 7M14 3.5l6.5 6.5" stroke-width="1.6"/>',
  )
const kick = () => svg('<path d="M3 17C10 4 17 3 21 12m-6-1 6 2 1-6M3 21h5m8 0h5" stroke-dasharray="3 2"/>')
export const wind = (s: Field) => (s.wind === 0 ? 'Calm' : Math.abs(s.wind) + ' mph ' + (s.wind < 0 ? '←' : '→'))
export const special = (s: Field) => s.unit !== 'regular' && s.unit !== 'two'
export const kickInPlay = (s: Field) =>
  !!s.kick && s.kick.stage !== 'return' && s.phase !== 'dead' && s.phase !== 'over'
export function downTitle(s: Field) {
  if (s.unit === 'regular')
    return ['', '1st', '2nd', '3rd', '4th'][s.down] + ' & ' + (s.line === 100 ? 'Goal' : s.line - s.spot)
  if (blockedKick(s)) return 'Blocked kick'
  if (s.kick?.stage === 'return' && s.unit !== 'onside') return 'Return'
  return s.unit === 'field goal' ? goalLength(s) + ' yd FG' : labels[s.unit]
}
export function role(s: Field, i: number) {
  const off = side(i) === s.offense
  const lead = captain(s, side(i)) === i
  if (!isKick(s.unit)) return null
  if (s.unit === 'onside') return off ? (lead ? 'Kicker' : 'Recovery') : 'Hands team'
  if (blockedKick(s)) return 'Recovery'
  if (s.kick?.stage === 'return') return off ? 'Coverage' : lead ? 'Returner' : 'Lead blocker'
  if (off) return lead ? (s.unit === 'punt' ? 'Punter' : 'Kicker') : 'Coverage'
  if (!receiving(s)) return 'Rush'
  return lead ? 'Returner' : 'Lead blocker'
}
export function period(s: Field) {
  const c = s.clock
  return el('span', { className: 'bay-period' }, el('b', {}, periodName(c)), el('time', {}, readTime(c.time)))
}
export function management(s: Field, i: number) {
  const c = s.clock,
    notice = c.notice
  const list = []
  if (
    notice &&
    (s.phase === 'huddle' || (s.phase === 'dead' && (notice === 'Timeout' || notice === 'Two-minute warning')))
  )
    list.push(el('strong', { className: 'bay-notice' }, notice === 'Timeout' ? TEAMS[c.caller] + ' timeout' : notice))
  if (timeOutAllowed(s, i))
    list.push(
      button('KeyY', 'bay-btn timeout', 'Take timeout', kbd('Y'), 'Timeout', el('b', {}, String(c.breaks[side(i)]))),
    )
  if (canHurry(s, i) && !c.hurry)
    list.push(button('KeyH', 'bay-btn hurry', 'Hurry up with the same play', kbd('H'), 'Hurry up'))
  return el('div', { className: 'bay-manage' }, ...list)
}
const cards: Record<Package, (s: Field) => [string, string, Node]> = {
  regular: s => ['Playbook', s.down === 4 ? 'Go for it' : 'Pass or run', pigskin()],
  punt: () => ['Punt', 'Pin them deep', kick()],
  'field goal': s => ['Field goal', goalLength(s) + ' yards · 3 pts', posts()],
  spike: () => ['Spike', 'Stop clock', icon('timer')],
  kneel: () => ['Kneel', 'Run clock', icon('timer')],
  kickoff: () => ['Kick off', 'Into the landing zone', kick()],
  onside: () => ['Onside kick', 'Recover after 10 yd', pigskin()],
  point: () => ['Kick for one', '33-yard kick', posts()],
  two: () => ['Go for two', 'From the 2', pigskin()],
}
export function teamChoices(s: Field): Package[] {
  if (freeKick(s.unit)) return canCall(s, 'onside') ? ['kickoff', 'onside'] : []
  if (s.unit === 'point') return ['point', 'two']
  if (isTry(s.unit)) return []
  const order: Package[] = ['regular', 'punt', 'field goal', 'spike', 'kneel']
  return order.filter(x => canCall(s, x))
}
function strategies(s: Field, units: Package[]) {
  const list = units.map((unit, index) => {
    const [name, tip, pic] = cards[unit](s)
    const b = button(
      'Team' + unit,
      'bay-strategy',
      name,
      kbd(String(index + 1)),
      pic,
      el('span', {}, el('b', {}, name), el('small', {}, tip)),
    )
    b.setAttribute('aria-pressed', String(s.unit === unit && unit !== 'regular'))
    return b
  })
  return el('div', { className: 'bay-strategies' }, ...list)
}
export function teamTabs(s: Field) {
  if (s.unit === 'two')
    return [button('Teampoint', 'bay-tab bay-kicks', 'Switch to extra point', posts(), 'Kick 1', kbd('K'))]
  if (!s.clock.size) return []
  return [
    button('KeyK', 'bay-tab bay-kicks', 'Kicks and clock', posts(), s.down === 4 ? '4th down' : 'Kicks', kbd('K')),
  ]
}
function laneOptions(s: Field) {
  const line = []
  for (let lane = -1; lane <= (s.unit === 'punt' ? 2 : 1); lane++) {
    const dir = lane === 2 ? 'Block' : lane === -1 ? 'Left' : lane === 1 ? 'Right' : 'Middle'
    const b = button(
      'Lane' + (1 + lane),
      'bay-lane',
      lane === 2 ? 'Try to block' : (s.unit === 'onside' ? 'Cover ' : 'Return ') + dir.toLowerCase(),
      kbd('' + (2 + lane)),
      lane === 2 ? posts() : svg('<path d="M12 2v18m-7-7 7 7 7-7"/>'),
      dir,
    )
    b.setAttribute('aria-pressed', String(s.lane === lane))
    line.push(b)
  }
  return el('div', { className: 'bay-strategies' }, ...line)
}
export function specialPanel(s: Field, i: number, menu: boolean, join: HTMLElement[]) {
  const t = side(i),
    off = t === s.offense,
    cap = captain(s, t) === i,
    lead = cap && off
  const choice = menu && s.unit === 'regular'
  const field = atKick(s)
  const returning = receiving(s) && !off
  const title =
    s.unit === 'onside' && !off
      ? 'Hands team'
      : choice
        ? 'Kicks & clock'
        : returning
          ? 'Return team'
          : !off && field
            ? 'Block the kick'
            : labels[s.unit]
  const hint =
    s.unit === 'onside'
      ? off
        ? 'Hit gold · Reach the stripe'
        : 'Cover a lane · Secure the last hop'
      : choice
        ? 'Choose a call'
        : returning
          ? s.lane === 2
            ? 'Time your jump at the snap'
            : 'Catch automatically · Run ↓'
          : !off && field
            ? 'Jump as the kicker swings'
            : off && isKick(s.unit)
              ? cap
                ? s.unit === 'kickoff'
                  ? 'Land it inside their 20 · Make them return it'
                  : 'Aim, then time two taps'
                : s.unit === 'kickoff'
                  ? 'Hold your line until the ball lands'
                  : 'Protect the kick'
              : s.unit === 'spike'
                ? 'Stop the clock · Spend one down'
                : s.clock.period === 4 && s.clock.running && s.points[s.offense] > s.points[1 - s.offense]
                  ? 'Run the play clock down'
                  : 'Keep the clock moving · Lose one yard'
  const mine = s.seats[i]
  const label = mine.ready
    ? 'Change'
    : choice
      ? 'Back'
      : lead && field
        ? 'Line up'
        : s.unit === 'onside'
          ? 'Ready'
          : returning
            ? 'Return'
            : 'Ready'
  const actions = []
  const units = lead ? teamChoices(s) : []
  if (units.length) actions.push(strategies(s, units))
  else if (returning && cap) actions.push(laneOptions(s))
  else actions.push(el('div', { className: 'bay-task' }, field ? posts() : kick(), el('b', {}, hint)))
  return el(
    'section',
    { className: 'bay-huddle bay-unit side' + t },
    el(
      'header',
      {},
      el('h2', {}, title),
      ...(isKick(s.unit) ? [el('span', { className: 'bay-breeze' }, wind(s))] : []),
      el('b', { className: 'bay-time' }, icon('timer'), el('span', {}, String(Math.ceil(s.left)))),
    ),
    ...actions,
    el(
      'footer',
      {},
      ...join,
      el(
        'span',
        { className: 'bay-help' },
        mine.ready ? 'Waiting for players' : actions[0].classList.contains('bay-task') ? TEAMS[t] : hint,
      ),
      button(
        choice ? 'Teamregular' : 'Enter',
        'bay-primary',
        label,
        kbd('Enter'),
        label,
        icon(choice ? 'back' : mine.ready ? 'undo' : 'check'),
      ),
    ),
  )
}
function atKick(s: Field) {
  return s.unit === 'point' || s.unit === 'field goal'
}
/** What a miss costs, in one line under the meter. */
const kickRule = (s: Field) =>
  'Short or out: ball at ' + yardLine(LENGTH - penaltySpot(s, LENGTH)) + ' · In the end zone: their ' + FLOWN_TOUCHBACK
export function kickBar(s: Field, i: number) {
  const k = s.kick!,
    t = side(i),
    on = captain(s, s.offense) === i
  if (meters(s) && on) {
    const accuracy = k.stage === 'accuracy'
    const target = accuracy ? 0.5 : powerTarget(s)
    const rail = el('div', { className: 'bay-meter' }, el('b'), el('i'), el('em'))
    const rules = s.unit === 'kickoff'
    if (rules && !accuracy) {
      const zone = el('u')
      const from = powerFor(s, ZONE)
      zone.style.left = from * 100 + '%'
      zone.style.width = (powerFor(s, LENGTH) - from) * 100 + '%'
      rail.prepend(zone)
    }
    rail.style.setProperty('--sweet', target * 100 + '%')
    const text = accuracy ? 'Accuracy' : 'Power'
    return el(
      'section',
      { className: 'bay-kickbox side' + t },
      el(
        'div',
        { className: 'bay-kickhead' },
        el('b', {}, accuracy ? '2 · Hit the center' : '1 · Aim for gold'),
        el('span', { className: 'bay-reading' }),
        el('span', {}, 'Wind ' + wind(s)),
      ),
      rail,
      ...(rules ? [el('p', { className: 'bay-kickrule' }, kickRule(s))] : []),
      el(
        'div',
        { className: 'bay-kickrow' },
        button('ArrowLeft', 'bay-btn', 'Aim left', icon('left')),
        el('b', { className: 'bay-bearing' }),
        button('ArrowRight', 'bay-btn', 'Aim right', icon('right')),
        button('Space', 'bay-primary bay-timing', text, kbd('Space'), text),
      ),
    )
  }
  const option = kickOption(s, i)
  const live = s.phase === 'live'
  const serve = receiving(s)
  const receive = t !== s.offense
  const heading =
    s.unit === 'onside'
      ? 'Onside kick'
      : serve
        ? receive
          ? s.kick?.stage === 'air' && fieldKick(s).deep
            ? 'Let it go'
            : 'Field the kick'
          : 'Cover the return'
        : receive
          ? 'Block the kick'
          : labels[s.unit]
  const caption =
    s.unit === 'onside'
      ? receive
        ? 'Wait for the big hop'
        : 'Recover after 10 yd'
      : !live
        ? on
          ? 'Ready'
          : receive
            ? s.unit === 'kickoff'
              ? 'Watch the kicker'
              : 'Watch the snap'
            : 'Line up'
        : serve
          ? receive
            ? 'Run ↓ after catch'
            : s.unit === 'kickoff'
              ? 'Hold until it lands'
              : 'Close the lanes'
          : receive
            ? 'Jump as he kicks'
            : 'Through the uprights'
  const arm = option && option !== 'Fair called' && option !== 'Knee called'
  const part = el(
    'section',
    { className: 'bay-ballflight' },
    el('div', {}, el('b', {}, heading), el('span', { className: 'bay-air' }, caption)),
  )
  if (arm) {
    // The same key takes a knee before the catch and after it.
    const knee = option === 'Take a knee',
      action = button(knee ? 'KeyX' : 'Space', 'bay-primary bay-timing', option, kbd(knee ? 'X' : 'Space'), option)
    action.disabled = !live
    part.append(action)
  }
  return part
}
function paint(into: Element | null, text: string) {
  if (into && into.textContent !== text) into.textContent = text
}
export function readout(page: HTMLElement, s: Field, i: number) {
  const c = s.clock
  if (c.size) {
    const x = page.querySelector('.bay-period time')
    if (x) {
      paint(x, readTime(c.time))
      x.classList.toggle('urgent', c.time <= 15)
      x.classList.toggle('stopped', !counting(s))
    }
  }
  const k = s.kick
  if (!k || !kickInPlay(s)) return
  const mark = page.querySelector<HTMLElement>('.bay-meter')
  if (mark) {
    const power = k.stage === 'power'
    const value = power ? powerAt(k.elapsed) : 0.5 + 0.5 * directionAt(k.elapsed)
    mark.style.setProperty('--reading', value * 100 + '%')
    paint(page.querySelector('.bay-reading'), Math.round((power ? value : k.power) * 100) + '%')
    paint(
      page.querySelector('.bay-bearing'),
      k.aim === 0 ? 'Straight' : (k.aim < 0 ? '← ' : '→ ') + Math.round(Math.abs(k.aim) * 10),
    )
    return
  }
  if (s.phase !== 'live') return
  if (side(i) === s.offense) {
    if (k.onside && k.stage === 'air') {
      const yards = Math.floor(trajectory(k).y - k.from)
      paint(
        page.querySelector('.bay-air'),
        yards < ONSIDE_YARDS ? yards + ' / ' + ONSIDE_YARDS + ' yd' : 'Live · Recover!',
      )
    } else if (s.unit === 'kickoff' && k.stage === 'air')
      paint(page.querySelector('.bay-air'), released(k) ? 'Go! Close the lanes' : 'Hold until it lands')
    return
  }
  const option = kickOption(s, i)
  if (s.unit === 'onside') {
    const now = k.elapsed / k.hang
    const near = now >= 0.49 && now < 0.79
    paint(
      page.querySelector('.bay-air'),
      k.jump >= 0 ? 'Committed' : near ? 'Secure now!' : now < 0.49 ? 'Watch the bounce' : 'Fall on the ball',
    )
    page.querySelector('.bay-timing')?.classList.toggle('bay-leap', near)
  } else if (option === 'Block kick') {
    const best = s.unit === 'punt' ? -0.127 : -0.031
    const near = Math.abs(k.elapsed - best) < 0.15
    paint(page.querySelector('.bay-air'), near ? 'Jump now!' : 'Watch the foot')
    page.querySelector('.bay-timing')?.classList.toggle('bay-leap', near)
  } else if (s.unit === 'kickoff' && k.stage === 'air') paint(page.querySelector('.bay-air'), coming(s))
  else if (receiving(s) && k.stage === 'air') {
    const { point, time, deep, out } = fieldKick(s)
    const message = out
      ? 'Heading out of bounds'
      : deep
        ? 'Touchback at 20'
        : k.fair
          ? 'Fair catch · ' + yardLine(catchSpot(point.y))
          : 'Catch in ' + Math.max(0, time - k.elapsed).toFixed(1) + ' s'
    paint(page.querySelector('.bay-air'), message)
  } else if (k.fair) paint(page.querySelector('.bay-air'), 'Fair catch called')
}
/** What a kickoff in the air is about to give the receiving side. */
function coming(s: Field) {
  const k = s.kick!,
    { point, time, deep, out } = fieldKick(s)
  const back = touchbackSpot(s)
  if (out) return 'Heading out of bounds · Let it go'
  if (tooShort(k)) return 'Short · Ball at ' + yardLine(penaltySpot(s, point.y))
  if (deep) return 'Touchback at ' + back
  if (k.fair) return 'Knee · Ball at ' + back
  if (point.y >= LENGTH) return 'Take ' + back + ' or run ↓'
  if (released(k)) return 'On the ground · Scoop it up'
  return 'Catch in ' + Math.max(0, time - k.elapsed).toFixed(1) + ' s'
}
function yardLine(spot: number) {
  return spot > 50 ? 'their ' + (100 - spot) : spot === 50 ? 'midfield' : 'own ' + spot
}
export function nextLabel(s: Field) {
  const look = { ...s, clock: { ...s.clock } }
  if (!nextTimed(look)) return 'Final'
  // Only the host knows who won the toss.
  if (look.clock.period === 5 && look.clock.time > s.clock.time)
    return s.clock.period === 5 ? 'More overtime' : 'Overtime'
  if (isTry(look.unit)) return TEAMS[look.offense] + ' · Conversion'
  if (look.unit === 'kickoff') return TEAMS[1 - look.offense] + ' receive'
  return TEAMS[look.offense] + ' · ' + downTitle(look) + ' · ' + yardLine(look.spot)
}
