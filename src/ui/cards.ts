import type { Battle, Fighter } from '../core/battle.ts'
import type { Hero } from '../core/heroes.ts'
import { el, svg } from './dom.ts'
import { icon } from './icons.ts'
import { ICONS } from './skills.ts'
import { hexOf } from './flag.ts'
import { headline, launch, type Sharing } from './lobby.ts'

export const SHADES = ['#8fe39a', '#ff9a6b', '#d9c59a', '#7fe3ea']
/** One selected kit. Tapping a skill explains it here, without leaving the lineup. */
function loadout(h: Hero) {
  const flag = h.id === 'raider'
  const base = flag ? 'Jump and attack for an overhead strike.' : h.needed
  const tip = el('span', { className: 'skill-hint', ariaLive: 'polite' }, base)
  const keys = el('div', { className: 'moves' })
  const show = (name: string, key: string, description: string, image: HTMLElement) => {
    const button = el(
      'button',
      { ariaPressed: 'false', title: description, ariaLabel: name },
      image,
      el('span', {}, name),
      el('kbd', {}, key),
    )
    button.onclick = () => {
      const current = button.ariaPressed === 'true'
      for (const other of keys.querySelectorAll('button')) other.ariaPressed = 'false'
      button.ariaPressed = String(!current)
      tip.textContent = current ? base : description
    }
    keys.append(button)
  }
  show(h.left.split(',')[0], 'Click', h.left, icon(h.id === 'raider' ? 'rogue' : h.id))
  show(h.right.split(',')[0], 'Right click', h.right, icon('armor'))
  h.skills.forEach((x, i) => show(x.name, 'QER'[i], x.about, el('span', { className: 'glyph' }, svg(ICONS[x.id]))))
  return el('div', { className: 'kit-preview' }, keys, tip)
}

/** A card under each fighter. Fort colors are assigned, while co-op heroes are selectable. */
export function battleLobby(b: Battle, me: Fighter, s: Sharing, name: string, pick: (n: number) => void) {
  const flag = !!b.contest
  const objective = flag
    ? `Bring the flag home. Get the most captures in ${b.spec.contest!.time / 60} minutes.`
    : `Choose your hero. ${b.beacon ? 'Protect the beacon for' : 'Fight together through'} ${b.spec.waves} waves.`
  const row = el('div', {
    className: flag ? 'roster seats' : 'roster heroes',
    ariaLabel: flag ? 'Forts' : 'Choose your hero',
    role: 'group',
  })
  for (const [i, f] of b.heroes.entries()) {
    const h = f.hero!,
      you = f === me,
      taken = !you && f.player !== null,
      open = !you && f.player === null && (s.open || s.guest),
      who = you ? 'You' : taken ? b.names[i] : open ? 'Open' : 'Bot',
      detail = you ? b.names[i] : taken ? who : open ? 'Bot until someone joins' : 'Invite a friend',
      card = flag ? el('div') : el('button', { disabled: taken, ariaPressed: String(you), onclick: () => pick(i) })
    card.className = ['seat', flag ? 'fort-seat' : 'heroc', you ? 'on' : taken ? 'taken' : '', open ? 'open' : ''].join(
      ' ',
    )
    card.title = (flag ? h.name : h.about) + ' · ' + detail
    card.style.setProperty('--accent', flag ? hexOf(i) : SHADES[i])
    const mark = icon(h.id === 'raider' ? 'flag' : h.id)
    card.append(
      mark,
      el('span', { className: 'identity' }, el('b', {}, h.name), el('span', {}, ...(you ? [icon('check')] : []), who)),
    )
    if (!flag) {
      card.dataset.hero = String(i)
      card.append(el('kbd', {}, String(i + 1)))
    }
    row.append(card)
  }
  const header = headline(name, objective)
  const moves = el('button', { className: 'show-moves', ariaExpanded: 'false' }, 'Moves', icon('down'))
  moves.onclick = () => {
    moves.ariaExpanded = String(moves.ariaExpanded !== 'true')
  }
  header.prepend(moves)
  return [
    header,
    el('div', { className: 'lineup', ariaHidden: 'true' }),
    el('div', { className: 'squad' }, row, loadout(me.hero!)),
    launch(
      s,
      b.heroes.filter(f => f.player !== null).length,
      b.level,
      flag ? 'Bots' : 'Horde',
      b.me
        ? `${b.names[b.heroes.findIndex(f => f.player === 0)] ?? 'The owner'} starts it`
        : { key: 'Enter', does: flag ? 'Start' : 'Fight' },
    ),
  ]
}

/** After capture the flag: who won, and what everyone did. */
export function flagResult(b: Battle, me: Fighter) {
  const c = b.contest!,
    w = c.winner
  return [
    el('h2', { textContent: w === me ? 'You win!' : w ? `${b.names[w.side]} wins` : 'Nobody wins' }),
    el('p', {
      textContent: w
        ? `${w === me ? 'You' : 'They'} brought home ${w.flags} ${w.flags === 1 ? 'flag' : 'flags'}.`
        : 'Still tied after overtime.',
    }),
    el(
      'ol',
      {},
      ...c.order.map(f => {
        const e = el(
          'li',
          { className: f === me ? 'self' : '' },
          el('i'),
          el('b', { textContent: f === me ? 'You' : b.names[f.side] }),
          el('span', { textContent: `${f.flags} ${f.flags === 1 ? 'flag' : 'flags'}, ${f.beaten} knocked down` }),
        )
        e.style.setProperty('--c', hexOf(f.side))
        return e
      }),
    ),
  ]
}
/** After a battle: how far you got, and what everyone did. */
export function battleResult(b: Battle, me: Fighter) {
  const { phase } = b
  return [
    el('h2', {
      textContent:
        phase === 'won'
          ? b.beacon
            ? 'The beacon still burns!'
            : 'Victory!'
          : b.beacon?.down
            ? 'The beacon is out'
            : 'The horde got through',
    }),
    el('p', {
      textContent:
        phase === 'won' ? `All ${b.spec.waves} waves beaten.` : `You reached wave ${b.round} of ${b.spec.waves}.`,
    }),
    el(
      'ol',
      {},
      ...b.heroes.map((f, i) => {
        const e = el(
          'li',
          { className: f === me ? 'self' : '' },
          el('i'),
          el('b', { textContent: f === me ? `You, the ${f.hero!.name.toLowerCase()}` : b.names[i] }),
          el('span', { textContent: `${f.beaten} beaten${f.saved ? `, ${f.saved} helped up` : ''}` }),
        )
        e.style.setProperty('--c', SHADES[i])
        return e
      }),
    ),
  ]
}
