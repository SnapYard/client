import { tidyName } from '../core/kit.ts'
import { button, facts, naming, shot, sureOf, type WorldKeeper, type WorldRow } from './worlds.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'

/**
 * Asks a party's leader where it will build, before anybody is let in. `open` and `make` of the keeper take the answer. After `seconds` whoever
 * asked goes on with a new world, or at the most worlds with the one called `unanswered`, and `end` takes the question away: it gives the name that was being typed.
 */
export function askWhere(keeper: WorldKeeper & { unanswered(): string }, seconds: number) {
  const until = performance.now() + seconds * 1000,
    box = el('dialog', { className: 'menu-pages choosing', ariaLabel: 'Where will your party build?' }),
    left = el('small'),
    sheet = el('div', { className: 'sheet asking' }, box)
  let typing: HTMLInputElement | null = null,
    doomed: WorldRow | null = null,
    /** Where there can be no new world: the name of the one that it starts in by itself. */
    apart = ''
  const count = () => {
    const s = Math.max(0, Math.ceil((until - performance.now()) / 1000))
    left.textContent = `Starts by itself in ${s} s${apart ? `, in “${apart}”` : ''}`
  }
  function fill(newOne = false) {
    const [last, ...others] = keeper.list(),
      full = keeper.full(),
      fresh = el(
        'button',
        { className: 'place fresh', disabled: !!full, onclick: () => fill(true) },
        icon('plus'),
        el('span', { className: 'island-name' }, 'New world'),
        ...(full ? [] : [left]),
      ),
      foot = el('footer')
    let focus: HTMLElement | null = null
    typing = null
    apart = full ? keeper.unanswered() : ''
    count()
    if (newOne) {
      const { input, kids } = naming(
        keeper.unused(),
        'Create',
        name => keeper.make(name),
        () => fill(),
      )
      typing = focus = input
      foot.append(...kids)
    } else if (full) foot.append(el('span', { className: 'no-more' }, full, left))
    const rows = others.map(w => {
      if (w.id === doomed?.id) {
        const { box, kept } = sureOf(
          w,
          () => {
            doomed = null
            fill()
          },
          () => {
            doomed = null
            keeper.remove(w.id)
            fill()
          },
        )
        focus = kept
        return el('li', { className: 'asked' }, box)
      }
      return el(
        'li',
        {},
        el(
          'button',
          { className: 'pick', onclick: () => keeper.open(w.id) },
          shot(w),
          el('strong', {}, w.name),
          el('small', {}, facts(w).split(' · ')[0]),
        ),
        ...(full
          ? [
              Object.assign(
                button(
                  'Delete',
                  () => {
                    doomed = w
                    fill()
                  },
                  'quiet trash-word',
                ),
                { ariaLabel: `Delete ${w.name}` },
              ),
            ]
          : []),
      )
    })
    const big = el(
      'button',
      { className: 'place', onclick: () => keeper.open(last.id) },
      shot(last),
      el('span', { className: 'island-name' }, last.name),
      el('small', {}, facts(last)),
    )
    box.replaceChildren(
      el('header', {}, el('h2', {}, 'Where will your party build?')),
      el(
        'div',
        { className: 'pages' },
        el('div', { className: 'two' }, big, fresh),
        ...(rows.length ? [el('h3', {}, 'Another world'), el('ul', {}, ...rows)] : []),
      ),
      ...(foot.firstChild ? [foot] : []),
    )
    const at: HTMLElement = focus ?? big
    if (focus) at.scrollIntoView({ block: 'nearest' })
    at.focus({ preventScroll: true })
    if (at instanceof HTMLInputElement) at.select()
  }
  // There is nothing to go back to.
  box.oncancel = e => {
    e.preventDefault()
    if (typing || doomed) {
      doomed = null
      fill()
    }
  }
  count()
  const ticking = setInterval(count, 250)
  document.getElementById('ui')!.append(sheet)
  fill()
  box.showModal()
  box.querySelector<HTMLElement>('.place')?.focus({ preventScroll: true })
  return () => {
    clearInterval(ticking)
    const name = typing ? tidyName(typing.value) : ''
    box.close()
    sheet.remove()
    return name
  }
}
