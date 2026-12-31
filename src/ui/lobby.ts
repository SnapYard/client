import type { Level } from '../core/levels.ts'
import { icon } from './icons.ts'
import { el } from './dom.ts'

/** Whether other people can join this game, for the screens between games. */
export interface Sharing {
  /** Somebody else's game, which only they can open up. */
  guest: boolean
  opening: boolean
  /** Anyone with the link can join. */
  open: boolean
  /** Anyone at all can. */
  listed: boolean
  /** How many friends are online: null when we are not signed in, and nothing where there are no accounts. */
  online?: number | null
}
export const signOf = (s: Sharing) => [s.guest, s.opening, s.open, s.listed, String(s.online)].join()
/** A key drawn as a button. */
const act = (k: string, t: string, more = '') =>
  press(
    `Key${k}`,
    el(
      'button',
      { className: `act ${more}`, title: t + ' (' + k + ')', ariaLabel: t },
      icon(k === 'P' ? 'globe' : k === 'C' ? 'link' : 'friends'),
      el('span', {}, t),
      el('kbd', { textContent: k }),
    ),
  )
/** Map a button on the lineup or results to the same action as its shortcut. */
export function press<E extends HTMLElement>(code: string, e: E) {
  e.dataset.press = code
  return e
}
/** What you can do next: `main` first, or who does it if that is not you, and then the ways to let people in. */
const acts = (s: Sharing, main?: { key: string; does: string } | string) =>
  el(
    'div',
    { className: 'acts' },
    ...(!main
      ? []
      : typeof main === 'string'
        ? [el('strong', { textContent: main })]
        : [
            press(
              main.key,
              el(
                'button',
                { className: 'brick red main', title: main.does + ' (' + main.key + ')' },
                el('kbd', { textContent: main.key }),
                main.does,
                icon('play'),
              ),
            ),
          ]),
    ...(s.guest
      ? []
      : [
          act('P', s.opening ? 'Opening' : s.listed ? 'Public' : 'Make public', s.listed ? 'on' : ''),
          act('C', 'Copy invite link'),
        ]),
    ...(s.online === undefined ? [] : [act('F', s.online ? `Invite friends, ${s.online} online` : 'Friends')]),
  )
/** Who can join, in a sentence. `humans` counts you. */
export const sharingNote = (s: Sharing, humans: number) =>
  s.guest
    ? 'Bots fill the empty spots'
    : humans > 3
      ? 'Everyone is here'
      : s.listed
        ? `Waiting for players. ${4 - humans} ${humans === 3 ? 'place' : 'places'} left, or start now with bots`
        : s.open
          ? 'Anyone with your link can join, or start now with bots'
          : 'Just you and bots so far'

/** Use the same sharing controls after every kind of round. Only the owner starts another, or goes back to where the `heroes` are chosen. */
export function resultActions(s: Sharing, again: string, host: string, heroes = false) {
  const buttons = acts(s, s.guest ? `Waiting for ${host}` : { key: 'Enter', does: again })
  const sharing = el('div', { className: 'invite' }, ...buttons.querySelectorAll('.act'))
  if (heroes && !s.guest)
    buttons.append(
      press(
        'KeyH',
        el(
          'button',
          { className: 'pause-round', title: 'Change heroes (H)', ariaLabel: 'Change heroes' },
          el('kbd', {}, 'H'),
          'Change heroes',
        ),
      ),
    )
  buttons.append(
    press('Escape', el('button', { className: 'pause-round', ariaLabel: 'Menu' }, el('kbd', {}, 'Esc'), 'Menu')),
    sharing,
  )
  return buttons
}

/** The name of the island above its objective and the players in the world. */
export function headline(name: string, objective: string) {
  const back = press(
    'Home',
    el('button', { className: 'lobby-back', ariaLabel: 'Back to main menu', title: 'Back to main menu' }, icon('back')),
  )
  return el('header', { className: 'brief' }, back, el('h2', {}, name), el('p', { className: 'aim' }, objective))
}

export function launch(s: Sharing, humans: number, level: Level, label: string, main: Parameters<typeof acts>[1]) {
  const change = (key: 'Q' | 'E', arrow: 'left' | 'right') =>
    press(
      'Key' + key,
      el(
        'button',
        {
          ariaLabel: (key === 'Q' ? 'Previous' : 'Next') + ' difficulty',
          title: (key === 'Q' ? 'Previous' : 'Next') + ' difficulty (' + key + ')',
        },
        icon(arrow),
      ),
    )
  const difficulty = el(
    'div',
    { className: 'difficulty', role: 'group', ariaLabel: label + ' difficulty' },
    ...(!s.guest ? [change('Q', 'left')] : []),
    el('span', {}, label, el('b', {}, level)),
    ...(!s.guest ? [change('E', 'right')] : []),
  )
  const buttons = acts(s, main)
  const sharing = el('div', { className: 'invite' }, ...buttons.querySelectorAll('.act'))
  buttons.prepend(sharing)
  return el(
    'div',
    { className: 'launch' },
    difficulty,
    el('p', { className: 'note', role: 'status' }, sharingNote(s, humans)),
    buttons,
  )
}

/** When a player joins, only the labels change. Keep the keyboard on the same action. */
export function refreshLobby(root: HTMLElement, ...children: HTMLElement[]) {
  const active = document.activeElement
  const key = active instanceof HTMLElement && root.contains(active) ? active.dataset.press : null
  const n = active instanceof HTMLElement && root.contains(active) ? active.dataset.hero : null
  root.replaceChildren(...children)
  if (!key && !n) return
  const next = Array.from(root.querySelectorAll('button')).find(
    button => !button.disabled && (key ? button.dataset.press === key : button.dataset.hero === n),
  )
  next?.focus({ preventScroll: true })
}
