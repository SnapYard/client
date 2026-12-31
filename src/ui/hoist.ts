import { el } from './dom.ts'

/** What the card of a hoist says: all of it is read from what stands on the rail. */
export interface Reading {
  name: string
  /** What it weighs, and what is on its rail, in kilograms. */
  load: number
  lift: number
  /** Whether that is enough and not too much, in words, and whether it is. */
  verdict: string
  enough: boolean
  /** How level it is, in words, where that matters and something is on the rail. */
  balance: string
  level: boolean
  /** The pieces of its tray: what each is called, how many are left, and which is in hand. */
  tray: { name: string; left: number; held: boolean }[]
}

/** The read-out of the hoist that somebody is at: its weight, the lift on its rail, and what is left in its tray. */
export class HoistCard {
  private readonly name = el('b')
  private readonly load = el('span')
  private readonly lift = el('strong')
  private readonly verdict = el('em')
  private readonly balance = el('em')
  private readonly tray = el('ul')
  private shown = ''
  readonly root = el(
    'div',
    { className: 'hoist', hidden: true },
    el('header', {}, this.name, this.load),
    el('p', {}, this.lift, this.verdict),
    el('p', { className: 'balance' }, 'Balance', this.balance),
    this.tray,
  )
  show(r: Reading | null) {
    this.root.hidden = !r
    const key = JSON.stringify(r)
    if (!r || key === this.shown) return
    this.shown = key
    this.name.textContent = r.name
    this.load.textContent = `weighs ${r.load} kg`
    this.lift.textContent = `${r.lift} kg lift`
    this.verdict.textContent = r.verdict
    this.verdict.className = r.enough ? 'fine' : ''
    this.balance.textContent = r.balance
    this.balance.className = r.level ? 'fine' : ''
    this.balance.parentElement!.hidden = !r.balance
    this.tray.replaceChildren(
      ...r.tray.map(t =>
        el('li', { className: `${t.left ? '' : 'none'}${t.held ? ' held' : ''}` }, el('i', {}, String(t.left)), t.name),
      ),
    )
  }
}
