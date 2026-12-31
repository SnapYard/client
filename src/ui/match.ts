import type { Match, Place } from '../core/match.ts'
import type { Siege } from '../core/siege.ts'
import { el } from './dom.ts'
import type { Island } from '../core/island.ts'
import { icon } from './icons.ts'
import { showIsland } from './islands.ts'
import { resultActions, headline, launch, refreshLobby, signOf, sharingNote, type Sharing } from './lobby.ts'
import { TINT } from './together.ts'

const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`
const row = (p: Place, note: string, more = '') => {
  const e = el(
    'li',
    { className: more },
    el('i'),
    el('b', { textContent: p.name }),
    el('span', { className: 'won', textContent: '★'.repeat(p.wins), ariaLabel: `${p.wins} rounds won` }),
    el('span', { textContent: note }),
  )
  e.style.setProperty('--c', TINT[p.id % TINT.length])
  return e
}

/** Players can ready up independently, and a bot fills any vacant plot. */
function siegeLobby(m: Match, me: Place, s: Sharing, world: Island, backdrop: HTMLElement) {
  const metric = (glyph: 'timer' | 'coin' | 'trophy', value: string, description: string) =>
    el('div', {}, icon(glyph), el('span', {}, el('b', {}, value), description))
  const players = m.places.map(p => {
    const open = p.bot && (s.open || s.guest)
    const seat = el(
      'div',
      { className: `seat fort-seat${p === me ? ' on' : ''}${open ? ' open' : ''}` },
      icon('armor'),
      el(
        'span',
        { className: 'identity' },
        el('b', {}, p === me ? 'You' : open ? 'Open' : p.name),
        el(
          'span',
          {},
          ...(p.ready && !p.bot ? [icon('check')] : []),
          open ? 'Bot for now' : p.bot ? 'Bot' : p.ready ? 'Ready' : 'Not ready',
        ),
      ),
    )
    seat.style.setProperty('--accent', TINT[p.id % TINT.length])
    return seat
  })
  return [
    backdrop,
    headline(world.name, 'Protect your golden frog'),
    el(
      'div',
      { className: 'briefing' },
      el('p', {}, 'Build your fort, then fire your catapult. Knock out a rival’s frog to take their points.'),
      el(
        'div',
        { className: 'metrics' },
        metric('timer', clock(m.spec.build), 'Build time'),
        metric('coin', String(m.spec.money), 'Coins'),
        metric('trophy', 'First to 2', 'Round wins'),
      ),
    ),
    el('div', { className: 'squad' }, el('div', { className: 'roster' }, ...players)),
    launch(
      s,
      m.places.filter(p => !p.bot).length,
      m.level,
      'Bots',
      me.ready ? 'Waiting for the others' : { key: 'Enter', does: 'Ready' },
    ),
  ]
}

/** Everything on screen that belongs to a match: who is playing, the clock, your money and how far your shot is drawn. */
export class MatchHud {
  readonly root = el('div', { className: 'match' })
  private readonly time = el('strong')
  private readonly task = el('span')
  private readonly top = el('div', { className: 'clock tray' }, icon('timer'), this.task, this.time)
  private readonly crew = el('ol', { className: 'rivals' })
  private readonly coins = el('strong')
  private readonly of = el('span')
  private readonly purse = el('div', { className: 'purse' }, icon('coin'), this.coins, this.of)
  private readonly draw = el('i')
  private readonly pull = el('div', { className: 'pull' }, this.draw)
  private readonly title = el('h2')
  private readonly text = el('p')
  private readonly list = el('ol')
  private readonly note = el('p', { className: 'note' })
  private readonly next = el('div')
  private readonly card = el(
    'div',
    { className: 'matchcard tray', role: 'status' },
    icon('brick'),
    this.title,
    this.text,
    this.list,
    this.note,
    this.next,
  )
  private key = ''
  private readonly lobby = el('div', { className: 'matchcard setup siege-setup' })
  private readonly backdrop = el('div', { className: 'scenes', ariaHidden: 'true' })
  private readonly world: Island
  constructor(world: Island) {
    this.world = world
    showIsland(this.backdrop, world)
    this.top.hidden =
      this.crew.hidden =
      this.purse.hidden =
      this.pull.hidden =
      this.lobby.hidden =
      this.card.hidden =
        true
    this.root.append(this.top, this.crew, this.purse, this.pull, this.lobby, this.card)
    document.body.classList.add('matching')
  }

  show(m: Match, me: Place, shot: { power: number; load: number; drawing: boolean } | null, s: Sharing) {
    const { phase } = m,
      siege = m.rules as Siege,
      between = phase === 'lobby' || phase === 'over',
      left = m.spec.money - (phase === 'build' ? m.spent(me) : 0)
    document.body.classList.toggle('between', between)
    this.lobby.hidden = phase !== 'lobby'
    this.card.hidden = phase !== 'over'
    this.top.hidden = this.crew.hidden = between
    this.purse.hidden = phase !== 'build'
    this.pull.hidden = !shot
    if (shot) {
      this.pull.classList.toggle('loading', shot.load < 1)
      this.draw.style.transform = `scaleX(${(shot.load < 1 ? shot.load : shot.power).toFixed(3)})`
    }
    const lines = m.places.map(p =>
      phase === 'build' ? (p.ready ? 'Ready' : 'Building') : p.out !== null ? 'Out' : `${p.points}`,
    )
    const key = [
      phase,
      clock(m.left),
      left,
      m.level,
      me.ready,
      m.round,
      signOf(s),
      ...lines,
      ...m.places.map(p => `${p.name}${p.ready}${p.wins}${Math.round(siege.health[p.n])}`),
    ].join()
    if (key === this.key) return
    this.key = key
    if (phase === 'lobby') {
      refreshLobby(this.lobby, ...siegeLobby(m, me, s, this.world, this.backdrop))
      return
    }
    if (phase === 'over') {
      const ranked = m.rules.ranking(),
        champion = m.champion
      const victory = (champion ?? ranked[0]) === me
      this.card.classList.toggle('victory', victory)
      this.card.firstChild!.replaceWith(icon(victory ? 'trophy' : 'brick'))
      this.title.textContent = champion
        ? `${champion.name === 'You' ? 'You win' : `${champion.name} wins`} the match`
        : `${ranked[0].name === 'You' ? 'You win' : `${ranked[0].name} wins`} round ${m.round}`
      this.text.textContent = champion
        ? 'Your fort is kept for next time.'
        : 'Your fort returns next round. Use build time to improve it.'
      this.list.replaceChildren(
        ...ranked.map(p => row(p, p.out !== null ? 'Knocked out' : `${p.points} points`, p === me ? 'self' : '')),
      )
      this.note.textContent = sharingNote(s, m.places.filter(p => !p.bot).length)
      this.next.replaceChildren(resultActions(s, champion ? 'Play again' : 'Next round', m.of(0)?.name ?? 'the owner'))
      return
    }
    this.time.textContent = clock(m.left)
    this.task.textContent =
      phase === 'build'
        ? me.ready
          ? 'Waiting for players'
          : 'Build your fort'
        : me.out !== null
          ? 'You’re out'
          : `Round ${m.round}`
    this.top.classList.toggle('late', m.left <= 15)
    this.crew.replaceChildren(
      ...m.places.map((p, i) => {
        const e = row(p, lines[i], p.out !== null && phase === 'play' ? 'gone' : '')
        e.classList.toggle('self', p === me)
        e.style.setProperty('--hp', String(siege.health[p.n] / 100))
        return e
      }),
    )
    this.coins.textContent = String(left)
    this.of.textContent = `of ${m.spec.money} coins`
  }
}
