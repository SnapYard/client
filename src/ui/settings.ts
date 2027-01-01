import { hasDance, hasEmoteFX } from '../audio/emotes.ts'
import { songsOf } from '../audio.ts'
import type { Island } from '../core/island.ts'
import { FRAMED } from '../discord/frame.ts'
import { vehicleNames } from '../core/starter.ts'
import { el, guarded } from './dom.ts'
import { many } from './facts.ts'
import { icon } from './icons.ts'
import type { Settings, UiEvents } from './ui.ts'

/** An iPhone only gives the whole screen to what is on its home screen. */
const APPLE = !FRAMED && !document.fullscreenEnabled && 'standalone' in navigator && !navigator.standalone

const QUALITY = {
  high: 'Full shadows and reflections',
  medium: 'Softer shadows, steadier on laptops',
  low: 'Fastest, for older machines',
}

/** The copy of the island that can be brought back. It is only there for whoever has one, and says how much is in it. */
function keptCopy(never: boolean, events: UiEvents) {
  const swap = el('button', { className: 'quiet', textContent: 'Swap the islands' }),
    holds = el('small'),
    row = el(
      'div',
      { className: 'setting', hidden: true },
      icon('duplicate'),
      el('span', {}, 'Kept copy', holds),
      swap,
    ),
    // The second click of a double click would put everything back.
    swapped = guarded(row),
    look = () => {
      const n = never ? 0 : events.copied()
      row.hidden = !n
      holds.textContent = `${many(n, 'piece')}. Changes places with this island`
    }
  swap.onclick = () => {
    events.swap()
    swapped()
    look()
  }
  return { row, look }
}

/** Takes us back to where a new player begins. Whoever visits an island has it too, since it changes nothing there. */
function backToStart(events: UiEvents) {
  const go = el('button', { className: 'quiet', textContent: 'Go there' })
  go.onclick = () => events.toStart()
  return el(
    'div',
    { className: 'setting back-to-start' },
    icon('home'),
    el(
      'span',
      {},
      'Back to the start',
      el('kbd', { className: 'for-keys', textContent: 'U' }),
      el('kbd', { className: 'for-keys', textContent: 'Home' }),
      el('small', { textContent: 'Only you go. All that is built stays' }),
    ),
    go,
  )
}

/** The menu's page of settings. On somebody else's island, or one for a game, what changes the island is left out. */
export class SettingsPage {
  readonly root: HTMLElement
  /** Asks whether to clear the island, or stops asking. */
  readonly arm: (on: boolean) => void
  private readonly switches: Partial<Record<'sound' | 'music' | 'emoteFX' | 'breakage', HTMLInputElement>> = {}
  private readonly debris = el('small', { textContent: 'No loose pieces' })
  private readonly settings: Settings
  /** Looks again whether there is a copy of the island to bring back. */
  readonly look: () => void
  constructor(world: Island, visiting: boolean, game: boolean, settings: Settings, events: UiEvents) {
    this.settings = settings
    const about = el('small', { textContent: QUALITY[settings.quality] }),
      choice = <T extends string>(name: string, all: readonly T[], now: T, to: (v: T) => void) => {
        const box = el('div', { className: 'choice', role: 'group', ariaLabel: name })
        for (const q of all) {
          const b = el('button', { textContent: q[0].toUpperCase() + q.slice(1) })
          b.setAttribute('aria-pressed', String(q === now))
          b.onclick = () => {
            to(q)
            ;[...box.children].forEach(o => o.setAttribute('aria-pressed', String(o === b)))
            events.settings(settings)
          }
          box.append(b)
        }
        return box
      },
      quality = choice('Graphics quality', ['low', 'medium', 'high'] as const, settings.quality, q => {
        settings.quality = q
        about.textContent = QUALITY[q]
      }),
      look = choice('Looking around', ['slow', 'normal', 'fast'] as const, settings.look ?? 'normal', q => {
        settings.look = q
      })
    const toggle = (name: string, key: 'sound' | 'music' | 'emoteFX' | 'breakage') => {
      const c = el('input', { type: 'checkbox', className: 'switch', checked: settings[key] })
      c.setAttribute('role', 'switch')
      this.switches[key] = c
      c.onchange = () => {
        settings[key] = c.checked
        events.settings(settings)
      }
      return el('label', { className: 'setting' }, icon(key === 'breakage' ? 'crash' : key), el('span', {}, name), c)
    }
    const ask = el('button', { className: 'quiet', textContent: 'Clear the island' }),
      yes = el('button', { className: 'danger', textContent: 'Clear it' }),
      no = el('button', { className: 'quiet', textContent: 'Keep it' })
    const hint = el('small'),
      sure = el('span', { className: 'sure', hidden: true }, no, yes),
      // A double click must not clear everything: Clear it appears under the pointer.
      armed = guarded(sure)
    const arm = (on: boolean) => {
      ask.hidden = on
      sure.hidden = !on
      hint.textContent = on
        ? 'Deletes all you have built here, for good.'
        : `Keep only the starting ${vehicleNames(world)}`
    }
    ask.onclick = () => {
      arm(true)
      armed()
      no.focus()
    }
    no.onclick = () => {
      arm(false)
      ask.focus()
    }
    yes.onclick = () => {
      arm(false)
      events.reset()
    }
    arm(false)
    const copy = keptCopy(visiting || game, events)
    this.look = copy.look
    const more = el('button', { className: 'quiet', textContent: 'Add', ariaLabel: 'Add vehicles' })
    more.onclick = () => events.vehicles()
    const tidy = el('button', { className: 'quiet', textContent: 'Clear', ariaLabel: 'Clear loose pieces' })
    tidy.onclick = () => events.tidy()
    this.root = el(
      'div',
      { className: 'options', hidden: true },
      el('section', { className: 'quality scene-band' }, el('h2', { textContent: 'Graphics' }), about, quality),
      el('div', { className: 'setting for-touch' }, icon('rotate'), el('span', {}, 'Look speed'), look),
      ...(APPLE
        ? [
            el(
              'div',
              { className: 'setting' },
              el(
                'span',
                {},
                'Full screen',
                el('small', {
                  textContent:
                    'Tap Share, then Add to Home Screen, and open it from there. It starts fresh: what you built here stays in the browser',
                }),
              ),
            ),
          ]
        : []),
      el(
        'div',
        { className: 'pair' },
        toggle('Sound', 'sound'),
        ...(hasDance || songsOf(world.sound.songs).length ? [toggle('Music', 'music')] : []),
        ...(hasEmoteFX ? [toggle('Emote FX', 'emoteFX')] : []),
        ...(visiting || game ? [] : [toggle('Crash damage', 'breakage')]),
      ),
      ...(game ? [] : [el('h2', { className: 'island-settings', textContent: world.name })]),
      ...(visiting && !game ? [backToStart(events)] : []),
      ...(visiting || game
        ? []
        : [
            el(
              'div',
              { className: 'pair things' },
              el(
                'div',
                { className: 'setting' },
                icon('car'),
                el('span', {}, 'Vehicles', el('small', { textContent: `A new ${vehicleNames(world)}` })),
                more,
              ),
              el('div', { className: 'setting' }, icon('cube'), el('span', {}, 'Loose pieces', this.debris), tidy),
            ),
            copy.row,
            backToStart(events),
            el(
              'div',
              { className: 'setting reset-world' },
              icon('reset'),
              el('span', {}, 'Start over', hint),
              ask,
              sure,
            ),
          ]),
    )
    this.arm = arm
  }
  /** Matches the switches to the settings. */
  showSound() {
    for (const k of ['sound', 'music', 'emoteFX'] as const)
      if (this.switches[k]) this.switches[k].checked = this.settings[k]
  }
  loose(n: number) {
    this.debris.textContent = n ? `${many(n, 'piece')} off your builds` : 'No loose pieces'
  }
}
