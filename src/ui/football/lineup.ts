import { TEAMS, shared, side as team, solo, winner, type Field, type FootballSpec } from '../../core/football/field.ts'
import { ANGLES } from '../../render/football/camera.ts'
import { OFFENSE, DEFENSE, numbers, defensiveNumbers } from '../../core/football/book.ts'
import { words } from '../device.ts'
import { el, svg } from '../dom.ts'
import { icon } from '../icons.ts'
import type { Sharing } from '../lobby.ts'
import { emblem } from './diagrams.ts'

export function button(key: string, style: string, label: string, ...items: (Node | string)[]) {
  const b = el('button', { className: style, ariaLabel: label, title: label }, ...items)
  b.dataset.code = key
  return b
}
export const kbd = (k: string) => el('kbd', {}, k)
export const banner = (t: number) => el('span', { className: 'badge-name side' + t }, emblem(t), TEAMS[t])
export function nav() {
  return el(
    'div',
    { className: 'bay-tools' },
    button('Help', 'bay-circle', 'How to play', icon('info')),
    button('Escape', 'bay-circle', 'Menu', svg('<path d="M4 6h16M4 12h16M4 18h16"/>')),
  )
}
function invites(a: Sharing) {
  const link = button('KeyC', 'bay-btn', 'Copy invite link', icon('link'), el('span', {}, 'Copy invite link'))
  const open = button(
    'KeyP',
    'bay-btn',
    a.listed ? 'Make private' : 'Make public',
    icon('globe'),
    el('span', {}, a.opening ? 'Opening' : a.listed ? 'Public' : 'Make public'),
  )
  open.setAttribute('aria-pressed', String(a.listed))
  return el(
    'div',
    { className: 'bay-invites' },
    ...(a.guest ? [] : [link, open]),
    ...(a.online == null
      ? []
      : [button('KeyF', 'bay-btn', 'Invite friends', icon('friends'), el('span', {}, 'Friends'))]),
  )
}
function place(s: Field, i: number, n: number, name: string) {
  const p = s.seats[n],
    mine = n === i,
    bot = p.owner === -1
  const asked = p.trade === i,
    waiting = s.seats[i].trade === n
  const who = mine ? 'You' : bot ? 'Bot' : asked ? 'Accept swap' : waiting ? 'Cancel swap' : 'Swap'
  const hint = mine
    ? 'Choose positions'
    : bot
      ? 'Take a place on ' + TEAMS[team(n)]
      : asked || waiting
        ? who
        : 'Trade with ' + name
  const card = button(
    mine ? 'KeyR' : 'Digit' + (n + 1),
    'bay-place',
    hint,
    el(
      'span',
      { className: 'jersey' },
      String(team(n) === s.offense ? numbers[team(n)][p.attack] : defensiveNumbers[team(n)][p.defend]).padStart(2, '0'),
    ),
    el(
      'span',
      { className: 'bay-person' },
      el('strong', {}, name),
      el('span', {}, OFFENSE[p.attack][0] + ' · ' + DEFENSE[p.defend][0]),
    ),
    ...(mine && name === 'You' ? [icon('check')] : [el('b', {}, who)]),
  )
  card.setAttribute('aria-pressed', String(mine))
  card.classList.toggle('trade', asked || waiting)
  card.classList.toggle('assigned', mine)
  return card
}
function side(s: Field, t: number, i: number, names: string[]) {
  const a = t * 2,
    b = a + 1
  const mine = team(i) === t,
    open = [a, b].find(n => s.seats[n].owner === -1)
  const state = mine
    ? el('span', { className: 'mine' }, icon('check'), 'Your team')
    : open === undefined
      ? el('span', {}, 'Tap to swap')
      : button('Digit' + (open + 1), 'pick-side', 'Join ' + TEAMS[t], 'Join team', icon('right'))
  return el(
    'section',
    { className: 'side' + t + ' bay-roster', ariaLabel: TEAMS[t] },
    el('header', {}, banner(t), state),
    el('div', { className: 'bay-duo' }, place(s, i, a, names[a]), place(s, i, b, names[b])),
  )
}

export function lineup(s: Field, i: number, names: string[], a: Sharing, angle: number, title: string) {
  const tour = angle >= 0
  const top = el(
    'header',
    { className: 'bay-header' },
    button('Home', 'bay-circle', 'Back to main menu', icon('back')),
    el('h2', {}, title),
    button(
      'KeyV',
      'bay-btn bay-tour',
      tour ? 'Back to teams' : 'Stadium tour',
      icon(tour ? 'friends' : 'camera'),
      el('span', {}, tour ? 'Teams' : 'Stadium tour'),
    ),
  )
  if (!tour) top.append(button('KeyR', 'bay-btn bay-jobs', 'Choose positions', kbd('R'), 'Positions'))
  if (tour)
    return el(
      'div',
      { className: 'flyby' },
      top,
      el(
        'div',
        { className: 'bay-views' },
        button('ArrowLeft', 'bay-circle', 'Previous view', icon('left')),
        el('div', { role: 'status' }, el('b', {}, ANGLES[angle]), el('span', {}, angle + 1 + ' / ' + ANGLES.length)),
        button('ArrowRight', 'bay-circle', 'Next view', icon('right')),
      ),
    )
  const level = el(
    'div',
    { className: 'bay-level' },
    ...(a.guest ? [] : [button('KeyQ', 'bay-arrow', 'Previous difficulty', icon('left'))]),
    el('span', {}, 'Bots ', el('b', {}, s.level)),
    ...(a.guest ? [] : [button('KeyE', 'bay-arrow', 'Next difficulty', icon('right'))]),
  )
  const format = button(
    'KeyM',
    'bay-btn bay-format',
    'Match length · ' +
      (s.clock.size ? s.clock.size / 60 + ' minute quarters' : 'Quick Play') +
      (a.guest ? '' : words(' · Change with M', ' · Tap to change')),
    icon('timer'),
    el('span', {}, s.clock.size ? '4 × ' + s.clock.size / 60 + ' min' : 'Quick Play'),
    ...(a.guest ? [] : [icon('right')]),
  )
  format.disabled = a.guest
  const play = a.guest
    ? el('b', { className: 'wait-host' }, 'Waiting for ' + names[s.seats.findIndex(p => p.owner === 0)])
    : button('Enter', 'bay-primary', 'Kick off', kbd('Enter'), 'Kick off', icon('play'))
  const me = s.seats[i]
  const tip =
    me.trade >= 0
      ? 'Waiting for ' + names[me.trade] + ' to swap'
      : s.seats.some(p => p.trade === i)
        ? 'Tap the other player to accept a swap'
        : shared(s)
          ? 'Pick a place beside a friend or line up against them.'
          : solo(s, i)
            ? 'You play QB. Pick your defense.'
            : 'Choose your positions.'
  return el(
    'div',
    { className: 'bay-room' },
    top,
    el('div', { className: 'bay-seats' }, side(s, 0, i, names), side(s, 1, i, names)),
    el('footer', {}, level, format, el('span', { className: 'bay-tip', role: 'status' }, tip), invites(a), play),
  )
}
export function final(s: Field, i: number, names: string[], a: Sharing) {
  const t = winner(s)
  return el(
    'section',
    { className: 'bay-final side' + t },
    el(
      'div',
      { className: 'bay-win' },
      icon('trophy'),
      el('h2', {}, TEAMS[t] + ' win' + (team(i) === t ? '!' : '')),
      el('p', {}, s.points[0] === s.points[1] ? 'More yards in overtime' : 'Final score'),
    ),
    el(
      'div',
      { className: 'bay-totals' },
      ...[0, 1].map(j =>
        el(
          'div',
          { className: 'side' + j },
          banner(j),
          el('b', {}, String(s.points[j])),
          el('small', {}, s.yards[j] + ' yards · ' + names.slice(2 * j, 2 * j + 2).join(' & ')),
        ),
      ),
    ),
    el(
      'footer',
      {},
      invites(a),
      ...(a.guest
        ? [el('strong', {}, 'Waiting for the host')]
        : [
            button('KeyH', 'bay-btn', 'Change teams', icon('friends'), 'Change teams'),
            button('Enter', 'bay-primary', 'Rematch', kbd('Enter'), 'Rematch', icon('play')),
          ]),
    ),
  )
}
export function guide(spec: FootballSpec) {
  const dialog = el('dialog', { className: 'bay-guide', ariaLabel: 'How to play' })
  // Let the browser handle Escape inside the modal without opening the game's other menu.
  dialog.onkeydown = e => e.stopPropagation()
  const how = (title: string, copy: string) => el('p', {}, el('b', {}, title + ' '), copy)
  dialog.append(
    el('h2', { tabIndex: -1, autofocus: true }, 'How to play'),
    how(
      'Win.',
      'Gain 10 yards in four downs. A touchdown scores 6. Kick for 1 more or run a play for 2. A field goal scores 3.',
    ),
    how(
      'Game time.',
      words('Press M', 'Tap the match length by the timer icon') +
        ' before kickoff to choose four quarters or Quick Play. Quick Play gives each side ' +
        spec.drives +
        ' drives from the 25 and automatic extra points.',
    ),
    how(
      'Positions.',
      'Each team has 11 players and room for two friends. Solo, you play QB on offense and choose any defender.',
    ),
    how(
      'Call a play.',
      words(
        'Use X to switch between Pass and Run. Choose a play and press Enter.',
        'Tap Pass or Run, pick a play, then tap Ready.',
      ) + ' The QB calls offense. The first player calls defense. Your teammate can change plays while you stay ready.',
    ),
    how(
      'Pass.',
      words(
        'Press 1–5 to pick a target. Space throws to the gold route. F toggles Lob.',
        'Hold Throw, slide the way the arrow at a receiver points and let go, or tap a numbered receiver. A tap on Throw throws the ball away. Tap Lob for a high pass.',
      ) +
        ' Throw before crossing the blue line. Nobody open? ' +
        words('Press X', 'Tap Throw away') +
        ' near a receiver on the sideline, or once you have left the pocket.',
    ),
    how(
      'Receive.',
      words(
        'Space calls for a pass. Release the movement keys to track it.',
        'Tap Call pass. Let go of the stick to track the ball.',
      ) +
        ' Open short passes are automatic. ' +
        words('Jump with Space or dive with F.', 'Tap Jump for a high ball or Dive for one just out of reach.') +
        ' After a diving catch, move to get up before anybody touches you.',
    ),
    how(
      'Run.',
      'The QB hands off automatically. ' +
        words(
          'Press Space before the exchange to keep it. Steer with WASD. Shift gives a burst and Space jukes.',
          'Tap Keep before the exchange to run as QB. Steer with the stick. Use Burst or Juke to slip past defenders.',
        ) +
        words(' Press X', ' Tap Slide or Go down') +
        ' to give yourself up before a hit.',
    ),
    how(
      'Defend.',
      words('Press Tab', 'Tap Switch') +
        ' to cycle defenders before the snap or switch near the ball during play. Your last pick starts the next defensive snap. ' +
        words(
          'Space tackles or intercepts. F can swim, swat or deliver a hard tackle.',
          'Use Tackle on the runner, Intercept or Swat on a pass, and Swim to beat a block. Hard tackle can force a fumble.',
        ) +
        ' Chase a loose ball to the orange ring.',
    ),
    how(
      'Coverage.',
      'Follow the mint arrow. Cover marks your receiver. Spy QB means mirror the quarterback. In zone, guard the ring and watch the numbered threat. Follow the ball after a pass or handoff.',
    ),
    how(
      'Contact.',
      words(
        'Press Space once to push for yards or finish a tackle.',
        'Tap Push for extra yards or Finish to complete a tackle.',
      ) + ' A free lineman can help double a pass rusher.',
    ),
    how(
      'Special teams.',
      words(
        'Press K, then the number on a card. Aim with the arrows. Press Space near gold for power and again in the center for accuracy.',
        'Tap Kicks or 4th down and choose a kick. Aim with the arrows. Tap Power near gold, then Accuracy in the center.',
      ) + ' Allow for wind.',
    ),
    how(
      'Returns.',
      'Pick a lane and run down the screen. On a punt, ' +
        words('press Space', 'tap Fair catch') +
        ' while the ball is in the air to stop at the catch. A punt into the end zone comes out to your 20.',
    ),
    how(
      'Kickoffs.',
      'Land the ball in the gold landing zone, between the goal line and the 20, and they must return it. Both lines wait until it lands. ' +
        'Short of the zone or out of bounds gives them the ball at their 40, or midfield after a safety. In the end zone it comes out to the 35, or the 20 if it bounced in the landing zone first. ' +
        words('Press X', 'Tap Take a knee') +
        ' in your own end zone to take that spot.',
    ),
    how(
      'Onside kick.',
      'Call a short kickoff at any time, also after a safety. It must travel 10 yards before your side can recover it. On defense, pick a lane and ' +
        words('press Space', 'tap Secure') +
        ' just before the last bounce.',
    ),
    how(
      'Clock.',
      words(
        'Y takes a timeout. H repeats the last play in a hurry.',
        'Tap Timeout to stop the clock or Hurry up to repeat the last play.',
      ) +
        ' You have three timeouts per half, for any time the ball is dead. Spike stops time. Kneel keeps it running. Be ready before the play clock hits zero.',
    ),
    how(
      'Replays.',
      words(
        'V replays a down. Enter skips. G opens stats between plays. At the final score, J shows highlights and the arrows change plays.',
        'Tap Replay to watch a play or Skip to move on. Tap the scoreboard between plays for stats. At the final score, tap Highlights, then Next to change plays.',
      ),
    ),
    how(
      'Overtime.',
      'A new kickoff starts one short period with two timeouts each. Both sides get a possession, then the next score wins. In Quick Play, each side has one shot from the 12. Points win, then yards.',
    ),
    el('button', { className: 'bay-primary', onclick: () => dialog.close() }, 'Got it'),
  )
  return dialog
}
