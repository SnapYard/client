import { islandOf } from '../core/island.ts'
import { NAME, tidyName } from '../core/kit.ts'
import { composing, el, guarded } from './dom.ts'
import { icon } from './icons.ts'
import { picture } from './islands.ts'

/** One of the player's worlds. */
export interface WorldName {
  id: string
  name: string
  /** When it was last played in, or 0. */
  at: number
}
/** The same with all that is in it, for which everything that is saved has to be read. */
export interface WorldRow extends WorldName {
  /** How many pieces stand on each of its islands. */
  pieces: Record<string, number>
  /** How many jobs are done at the benches of its islands of jobs. */
  jobs: number
  /** How many more have something fitted. */
  begun: number
  /** How many copies of islands were put aside in it. */
  copies: number
  /** Whether some of it cannot be read. */
  unread: boolean
  /** Whether nothing was ever kept in it. */
  bare: boolean
  /** When the visit began that there is a copy from before of. It is 0 where nobody knows, and null without a copy. */
  before: number | null
}
/** What the game does with the worlds. Whatever does not work it says itself. */
export interface WorldKeeper {
  /** The one last played in first. */
  list(): WorldRow[]
  /** The same, only by name. */
  names(): WorldName[]
  /** The one that is open. */
  here(): string
  /** Why there can be no other, or an empty text. */
  full(): string
  /** A name for a new one. */
  unused(): string
  open(id: string): void
  make(name: string): void
  rename(id: string, name: string): void
  remove(id: string): void
  /** What the copy from before a visit would change: how many pieces stood on each island of it, and how many do now. */
  changes(id: string): { island: string; was: number; now: number }[]
  /** Whether putting it back ends a game that others are in. */
  closes(id: string): boolean
  restore(id: string): void
  /** Deletes the copy. */
  forget(id: string): void
}

export const button = (textContent: string, onclick: () => void, className = 'quiet') =>
  el('button', { className, textContent, onclick })
const many = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`
const total = (w: WorldRow) => Object.values(w.pieces).reduce((a, b) => a + b, 0)
function day(at: number) {
  const midnight = new Date().setHours(0, 0, 0, 0)
  if (at >= midnight) return 'Today'
  if (at >= new Date(midnight).setDate(new Date(midnight).getDate() - 1)) return 'Yesterday'
  return new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
}
/** A moment in the middle of a sentence. */
function moment(at: number) {
  const on = day(at),
    time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${/^(Today|Yesterday)$/.test(on) ? on.toLowerCase() : on} at ${time}`
}
/** Everything in a world, the most first. */
const holds = (w: WorldRow) => [
  ...(total(w) ? [many(total(w), 'piece')] : []),
  ...(w.jobs ? [`${many(w.jobs, 'job')} done`] : []),
  ...(w.begun ? [`${many(w.begun, 'job')} begun`] : []),
  ...(w.copies ? [w.copies > 1 ? `${w.copies} kept copies` : '1 kept copy'] : []),
  ...(w.before !== null ? ['the copy from before a visit'] : []),
  ...(w.unread ? ['Part of it can’t be read'] : []),
]
/** When somebody last played there, and what there is most of. */
export const facts = (w: WorldRow) =>
  [...(w.at ? [day(w.at)] : []), ...holds(w).slice(0, 1)].join(' · ') || (w.bare ? 'New' : 'Empty')
/** The island of a world with the most on it. */
export function shot(w: WorldRow) {
  const [most] = Object.entries(w.pieces).sort(([, a], [, b]) => b - a)
  return el('img', { src: picture(islandOf(most?.[0]), 'thumb'), alt: '', draggable: false })
}

/** The world beside Start: big for somebody with several, a word for somebody with one, and no button where there is nothing to choose. */
export function worldButton(
  name: string,
  how: 'fixed' | 'the only one' | 'one of several' = 'fixed',
  onclick?: () => void,
) {
  if (how === 'the only one')
    return el(
      'button',
      { className: 'in-world control only', title: 'Worlds', ariaLabel: `Worlds. You are in ${name}`, onclick },
      icon('isle'),
      name,
    )
  const said = el('span', {}, el('small', {}, 'World'), el('strong', {}, name))
  return how === 'fixed'
    ? (el('div', { className: 'in-world fixed', title: name }, icon('isle'), said) as HTMLElement as HTMLButtonElement)
    : el('button', { className: 'in-world', title: name, onclick }, icon('isle'), said, icon('down'))
}

/** A name to type, as a saved build is renamed: Enter takes it, Esc leaves it. */
export function naming(value: string, yes: string, done: (name: string) => void, back: () => void) {
  const input = el('input', {
      type: 'text',
      value,
      maxLength: NAME,
      spellcheck: false,
      autocomplete: 'off',
      ariaLabel: 'Name of the world',
    }),
    take = () => {
      const name = tidyName(input.value)
      if (name) done(name)
      else input.focus()
    }
  input.onkeydown = e => {
    e.stopPropagation()
    if (composing(e) || e.repeat) return
    if (e.key === 'Enter') {
      // What has the keyboard after this must not be pressed by the same key.
      e.preventDefault()
      take()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      back()
    }
  }
  return {
    input,
    kids: [
      el('label', { className: 'find' }, input),
      el('span', { className: 'sure' }, button('Cancel', back), button(yes, take, 'quiet yes')),
    ],
  }
}
/** Asks before a world is deleted. */
export function sureOf(w: WorldRow, keep: () => void, gone: () => void) {
  const on = Object.values(w.pieces).filter(Boolean).length,
    kept = button('Keep it', keep),
    has = holds(w)
      .map((what, i) => (on && !i ? `${what} on ${many(on, 'island')}` : what))
      .map(what => (/^Part/.test(what) ? `${holds(w).length > 1 ? 'a' : 'A'} part that can’t be read` : what)),
    box = el(
      'div',
      { className: 'sure-of' },
      el(
        'span',
        {},
        el('strong', {}, `Delete ${w.name}?`),
        el(
          'small',
          {},
          has.length
            ? `${new Intl.ListFormat('en-US').format(has)}, gone for good.`
            : w.bare
              ? 'Nothing is built there yet.'
              : 'Nothing stands there now.',
        ),
      ),
      el('span', { className: 'sure' }, kept, button('Delete it', gone, 'danger')),
    )
  // A second click where the first one was must not delete anything.
  guarded(box)()
  return { box, kept }
}

/** Asks before a world goes back to how it was before others came. */
function backOf(w: WorldRow, keeper: WorldKeeper, back: () => void) {
  const all = keeper.changes(w.id),
    which = new Intl.ListFormat('en-US').format(
      all.map(
        ({ island, was, now }) =>
          islandOf(island).name + (was || now ? ` (${many(was, 'piece')}, now ${now.toLocaleString('en-US')})` : ''),
      ),
    ),
    kept = button('Cancel', back),
    then = (does: (id: string) => void) => () => {
      does(w.id)
      back()
    },
    box = el(
      'div',
      { className: 'sure-of going-back' },
      el(
        'span',
        {},
        el('strong', {}, `Restore ${w.name}?`),
        el(
          'small',
          {},
          `${which} ${all.length > 1 ? 'go' : 'goes'} back to ${w.before ? moment(w.before) : `how ${all.length > 1 ? 'they were' : 'it was'} before a visit`}. Whatever anyone built, changed or solved there since then is gone for good.`,
          ...(keeper.closes(w.id)
            ? [' This closes your game, and everyone playing with you will be disconnected.']
            : []),
        ),
      ),
      el(
        'span',
        { className: 'sure' },
        button('Delete the copy', then(keeper.forget)),
        kept,
        button('Restore', then(keeper.restore), 'danger'),
      ),
    )
  guarded(box)()
  return { box, kept }
}

/** The player's worlds: open another, make one, name one, delete one. */
export class WorldsWindow {
  private readonly sheet: HTMLElement
  private readonly keeper: WorldKeeper
  private readonly leaves: (name: string, go: () => void) => void
  private readonly closed: () => void
  private box: HTMLDialogElement | null = null
  /** What is asked in it: another name for a world, or its end, or a name for a new one. */
  private asked: { what: 'rename' | 'delete' | 'restore' | 'new'; id?: string } | null = null
  /** `leaves` asks about those who play in the world that we have open, and then goes. */
  constructor(
    sheet: HTMLElement,
    keeper: WorldKeeper,
    leaves: (name: string, go: () => void) => void,
    closed: () => void,
  ) {
    this.closed = closed
    this.sheet = sheet
    this.keeper = keeper
    this.leaves = leaves
  }
  open() {
    this.asked = null
    const box = (this.box = el('dialog', { className: 'menu-pages own-worlds', ariaLabel: 'Worlds' }))
    box.onclose = () => {
      box.remove()
      this.closed()
    }
    box.oncancel = e => {
      if (!this.asked) return
      e.preventDefault()
      this.ask(null)
    }
    box.onclick = e => {
      if (e.target !== box) return
      const b = box.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) box.close()
    }
    this.sheet.append(box)
    this.fill()
    box.showModal()
  }
  private ask(asked: WorldsWindow['asked']) {
    const was = this.asked?.id
    this.asked = asked
    this.fill()
    if (asked) return
    const row = [...this.box!.querySelectorAll('li')].find(li => li.dataset.world === was)
    ;(row ?? this.box!).querySelector<HTMLElement>('.pick')?.focus()
  }
  private fill() {
    const { keeper, asked } = this,
      rows = keeper.list(),
      full = keeper.full(),
      foot = el('footer')
    let focus: HTMLElement | null = null
    const list = el('ul', {}, ...rows.map(w => this.row(w, !!full, f => (focus = f))))
    if (asked?.what === 'new') {
      const { input, kids } = naming(
        keeper.unused(),
        'Create',
        name => this.leaves(name, () => keeper.make(name)),
        () => this.ask(null),
      )
      foot.append(...kids)
      focus = input
    } else
      foot.append(
        ...(full ? [el('span', { className: 'no-more' }, full)] : []),
        el(
          'button',
          { className: 'quiet yes make', disabled: !!full, onclick: () => this.ask({ what: 'new' }) },
          icon('plus'),
          'New world',
        ),
      )
    this.box!.replaceChildren(
      el(
        'header',
        {},
        el('h2', {}, 'Worlds'),
        el('button', { className: 'shut', ariaLabel: 'Close', onclick: () => this.box!.close() }, icon('close')),
      ),
      el('div', { className: 'pages' }, list),
      foot,
    )
    if (!focus) return
    const at = focus as HTMLElement
    at.scrollIntoView({ block: 'nearest' })
    at.focus({ preventScroll: true })
    if (at instanceof HTMLInputElement) at.select()
  }
  private row(w: WorldRow, full: boolean, focus: (on: HTMLElement) => void) {
    const { keeper, asked } = this,
      here = w.id === keeper.here(),
      li = el('li', { className: here ? 'here' : '' }),
      back = () => this.ask(null)
    li.dataset.world = w.id
    if (asked?.id === w.id && asked.what === 'rename') {
      const { input, kids } = naming(
        w.name,
        'Rename',
        name => {
          keeper.rename(w.id, name)
          back()
        },
        back,
      )
      li.append(el('div', { className: 'naming' }, ...kids))
      focus(input)
      return li
    }
    if (asked?.id === w.id && asked.what === 'delete') {
      const { box, kept } = sureOf(w, back, () => {
        keeper.remove(w.id)
        back()
      })
      li.append(box)
      focus(kept)
      return li
    }
    if (asked?.id === w.id && asked.what === 'restore') {
      const { box, kept } = backOf(w, keeper, back)
      li.append(box)
      focus(kept)
      return li
    }
    const where = Object.entries(w.pieces)
      .filter(([, n]) => n)
      .map(([id, n]) => el('span', {}, `${islandOf(id).name} `, el('b', {}, n.toLocaleString('en-US'))))
    if (w.jobs) where.push(el('span', {}, 'Jobs ', el('b', {}, String(w.jobs))))
    const tool = (what: 'rename' | 'delete', word: string) =>
      // Where a world has to go before there can be another, the way to do it says what it is.
      full && what === 'delete'
        ? el('button', {
            className: 'quiet trash-word',
            textContent: word,
            ariaLabel: `${word} ${w.name}`,
            onclick: () => this.ask({ what, id: w.id }),
          })
        : el(
            'button',
            {
              className: what === 'delete' ? 'tool trash' : 'tool',
              title: `${word} ${w.name}`,
              ariaLabel: `${word} ${w.name}`,
              onclick: () => this.ask({ what, id: w.id }),
            },
            icon(what === 'delete' ? 'trash' : 'edit'),
          )
    li.append(
      el(
        'button',
        {
          className: 'pick',
          onclick: () => (here ? this.box!.close() : this.leaves(w.name, () => keeper.open(w.id))),
        },
        el('span', { className: 'shot' }, shot(w), ...(here ? [icon('check')] : [])),
        el(
          'span',
          { className: 'about' },
          el('strong', {}, w.name),
          el('small', {}, facts(w)),
          ...(where.length ? [el('span', { className: 'where' }, ...where)] : []),
        ),
      ),
      // The one that is open is never deleted, so there is always one left.
      el('span', { className: 'tools-of' }, tool('rename', 'Rename'), ...(here ? [] : [tool('delete', 'Delete')])),
      ...(w.before !== null
        ? [
            button(
              w.before ? `Restore to before the visit that began ${moment(w.before)}` : 'Restore to before a visit',
              () => this.ask({ what: 'restore', id: w.id }),
              'quiet before',
            ),
          ]
        : []),
    )
    return li
  }
}
