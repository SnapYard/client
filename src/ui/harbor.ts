import { covers } from './clear.ts'
import type { PersonSpec } from '../core/destination.ts'
import type { QuestState } from '../core/people.ts'
import { device } from './device.ts'
import { el, svg } from './dom.ts'
import { icon } from './icons.ts'

const anchor = () =>
  svg('<circle cx="12" cy="5" r="3"/><path d="M12 8v14M7 11h10M2 15q1 6 10 7 9-1 10-7M2 18v-4l4 2M22 18v-4l-4 2"/>')

/** What a quest about gold rings still asks for. */
export function ringsLeft(all: number, count = 0) {
  const left = all - count
  return (
    'Sail or swim through ' +
    (all === 1
      ? 'the gold ring'
      : left === all
        ? `all ${all} gold rings`
        : left === 1
          ? 'the last ring'
          : `the last ${left} rings`)
  )
}

/** What somebody on a destination says, and the tag over their head. The words are in the destination's file. */
export class Talk {
  readonly marker: HTMLElement
  readonly root: HTMLDialogElement
  private readonly spec: PersonSpec
  private readonly portrait = el('div', { className: 'harbor-face' })
  private readonly title = el('h2')
  private readonly line = el('p')
  private readonly task = el('strong')
  private readonly how = el('ul', { className: 'harbor-how', ariaLabel: 'How to do it' })
  private readonly label = el('span')
  private readonly next = el('button', { className: 'harbor-yes' }, this.label, el('kbd', {}, 'F'))
  private readonly later = el('button', { className: 'harbor-later' })
  private readonly prize = el('div', { className: 'harbor-prize' })
  private readonly badge: HTMLElement
  private current = ''
  constructor(spec: PersonSpec, act: (yes: boolean) => void) {
    this.spec = spec
    this.marker = el(
      'div',
      { className: 'finn-tag', hidden: true, ariaHidden: 'true' },
      el('b'),
      el('span', {}, spec.name),
    )
    this.root = el('dialog', { className: 'harbor-talk', ariaLabel: spec.name })
    this.badge = el('span', { className: 'harbor-name' }, anchor(), spec.name)
    this.root.append(
      this.portrait,
      el('div', { className: 'harbor-lines' }, this.badge, this.title, this.line, this.task, this.how),
      this.prize,
      el('div', { className: 'harbor-choice' }, this.next, this.later),
    )
    this.next.onclick = () => act(true)
    this.later.onclick = () => act(false)
    this.root.oncancel = e => {
      e.preventDefault()
      act(false)
    }
    this.root.onkeydown = e => {
      e.stopPropagation()
      if (e.code === 'KeyF' || e.code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) act(e.code === 'KeyF')
      }
    }
  }

  /** `job` is what there is left to do for them, and `how` the steps of doing it: the key or the button of each, and what it does. */
  show(
    state: QuestState,
    job: string,
    portrait: HTMLCanvasElement,
    reward?: HTMLCanvasElement,
    how: [string, string][] = [],
  ) {
    const { name, greeting, quest } = this.spec,
      prize = quest?.reward.name ?? ''
    const [title, text, action] = !quest
      ? [name, greeting, 'Goodbye']
      : state === 'offer'
        ? [quest.title, quest.offer, 'Take quest']
        : state === 'helping'
          ? [quest.title, quest.helping, 'Got it']
          : state === 'ready'
            ? [quest.finished, quest.ready, 'Claim outfit']
            : [name, greeting, 'Wardrobe']
    const todo = !!quest && (state === 'offer' || state === 'helping')
    this.title.textContent = title
    this.line.textContent = text
    this.task.textContent = !quest
      ? ''
      : todo
        ? `${job}, then return to ${this.spec.short ?? name}.`
        : state === 'ready'
          ? `Your ${prize} outfit is ready.`
          : `Find your ${prize} outfit in Wardrobe.`
    this.task.hidden = !quest
    // A key on a computer. On a touch screen, where keys are not shown, the name of a button.
    this.how.replaceChildren(
      ...(todo ? how : []).map(([key, does]) => el('li', {}, el(device.touch ? 'b' : 'kbd', {}, key), does)),
    )
    this.how.hidden = !todo || !how.length
    this.badge.hidden = state === 'done'
    this.portrait.replaceChildren(portrait)
    this.prize.replaceChildren(...(reward ? [reward, el('span', {}, todo ? prize : 'Reward')] : []))
    this.prize.hidden = !reward
    this.label.textContent = action
    this.later.hidden = !quest || state === 'helping'
    this.later.textContent = state === 'done' ? 'Goodbye' : state === 'offer' ? 'Not now' : 'Later'
    this.marker.hidden = true
    this.root.showModal()
    this.next.focus({ preventScroll: true })
  }

  /** When to see again whether the tag is in the way of something. */
  private look = 0
  point(state: QuestState, x: number, y: number, distance: number) {
    const tag = this.marker
    tag.hidden = false
    const name = distance < 12
    if (this.current !== state + name) {
      this.current = state + name
      tag.dataset.state = state
      const badge = tag.firstElementChild!
      if (state === 'ready') badge.replaceChildren(icon('check'))
      else if (state === 'done') badge.replaceChildren(anchor())
      else badge.textContent = state === 'offer' ? '!' : '?'
      tag.lastElementChild!.toggleAttribute('hidden', !name)
    }
    tag.style.left = x.toFixed(2) + '%'
    tag.style.top = y.toFixed(2) + '%'
    // It gives way to messages, the compass and the buttons.
    const now = performance.now()
    if (now < this.look) return
    this.look = now + 100
    // Once the frame is done: until then the compass is put away and taken out again, and to measure it would show that.
    queueMicrotask(() => (tag.style.visibility = covers(tag) ? 'hidden' : ''))
  }
}
