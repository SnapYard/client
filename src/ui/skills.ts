import type { Battle, Fighter } from '../core/battle.ts'
import type { SkillId } from '../core/heroes.ts'
import { device } from './device.ts'
import { el, svg } from './dom.ts'

export const ICONS: Record<SkillId, string> = {
  vanish: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M4 20 20 4"/>',
  grapple: '<path d="M12 21v-9M12 12a5 5 0 1 0-5-5M12 12l5-1M7 7 5 9M7 7l2.6 1.4"/>',
  smoke: '<path d="M7 19a4 4 0 0 1-1-7.8A5 5 0 0 1 15.5 9 4.5 4.5 0 1 1 17 19zM9 4l1 2M14 3v2"/>',
  taunt: '<path d="M4 10v4h4l6 5V5l-6 5zM18 8a6 6 0 0 1 0 8"/>',
  leap: '<path d="M4 9c4-6 9-6 11 3M15 16v-6M11.5 12.5 15 16l3.5-3.5M5 20h15"/>',
  rage: '<path d="M12 21c-4 0-7-2.5-7-6.5C5 10 9 9 9 3c4 2 5 5 4.5 7.5C15 10 16 9 16 7.5c2 2 3 4.5 3 7C19 18.5 16 21 12 21z"/>',
  volley: '<path d="M6 3v13M3.5 13 6 16l2.5-3M12 6v13M9.5 16l2.5 3 2.5-3M18 3v13M15.5 13l2.5 3 2.5-3"/>',
  snare: '<path d="M3 16a9 6 0 0 0 18 0M3 16l3-6 3 5 3-6 3 6 3-5 3 6"/>',
  hawkeye: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  wave: '<circle cx="12" cy="12" r="2.5"/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16"/>',
  dome: '<path d="M3 18a9 11 0 0 1 18 0zM8 18a4 11 0 0 1 8 0M5 11h14"/>',
  meteor: '<circle cx="9" cy="15" r="5.5"/><path d="M13 11 21 3M9 7l4-4M17 15l4-4"/>',
}
export const bar = (cls: string) => {
  const fill = el('i')
  return { root: el('div', { className: `gauge ${cls}` }, fill), fill }
}
export const scale = (e: HTMLElement, k: number) => {
  const value = `scaleX(${Math.round(Math.max(0, Math.min(1, k)) * 1000) / 1000})`
  if (e.style.transform !== value) e.style.transform = value
}

/** What a skill leaves you with for a while. */
const LASTS: Partial<Record<SkillId, keyof Fighter['until']>> = {
  vanish: 'unseen',
  taunt: 'cry',
  rage: 'rage',
  hawkeye: 'hawk',
}
/** A finger on a skill: 0 to 2, and 3 for the shield. How far it has slid is in pixels. */
export interface SkillTouch {
  down(skill: number): void
  move(skill: number, dx: number, dy: number): void
  up(skill: number, cut: boolean): void
}
/** Your own health, guard and skills, along the bottom. */
export class Skills {
  private readonly health = bar('health')
  private readonly guard = bar('guard')
  private readonly figure = el('b')
  private readonly slots = [0, 1, 2].map(() => {
    const icon = el('span', { className: 'icon' }),
      wait = el('em'),
      name = el('small'),
      key = el('kbd')
    return { root: el('button', { className: 'skill', tabIndex: -1 }, icon, wait, key, name), icon, wait, name, key }
  })
  /** The wizard's shield, which is on the mouse and not on a key. */
  private readonly ward = (() => {
    const wait = el('em'),
      icon = el('span', { className: 'icon' })
    icon.replaceChildren(
      svg('<path d="M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6z"/><path d="m9 12 2 2 4-4"/>', 34),
    )
    return {
      root: el(
        'button',
        { className: 'skill mouse', hidden: true, tabIndex: -1 },
        icon,
        wait,
        el('kbd', { textContent: 'Right click' }),
        el('small', { textContent: 'Shield' }),
      ),
      wait,
    }
  })()
  /** Each works under a finger, which may slide off it to aim. */
  touched(does: SkillTouch) {
    ;[...this.slots.map(s => s.root), this.ward.root].forEach((b, i) => {
      let at: { id: number; x: number; y: number } | null = null
      b.onpointerdown = e => {
        if (e.pointerType !== 'touch' || at) return
        e.preventDefault()
        at = { id: e.pointerId, x: e.clientX, y: e.clientY }
        does.down(i)
      }
      b.onpointermove = e => {
        if (at?.id === e.pointerId) does.move(i, e.clientX - at.x, e.clientY - at.y)
      }
      b.onpointerup = b.onpointercancel = e => {
        if (at?.id !== e.pointerId) return
        at = null
        does.up(i, e.type === 'pointercancel')
      }
    })
  }
  private readonly told = el('p', { className: 'advice', hidden: true })
  /** Says what a skill does to somebody who has not used it yet. */
  advise(a: { n: number; text: string } | null) {
    const text = a ? a.text : ''
    this.told.hidden = !a || device.touch
    if (this.told.textContent === text) return
    this.told.textContent = text
    this.slots.forEach((s, i) => s.root.classList.toggle('try', i === a?.n))
  }
  readonly root = el(
    'div',
    { className: 'me' },
    this.told,
    el('div', { className: 'vitals' }, this.figure, this.health.root, this.guard.root),
    el('div', { className: 'skills' }, this.ward.root, ...this.slots.map(s => s.root)),
  )
  private worn = -1
  private charge(root: HTMLElement, k: number) {
    const left = Math.round(Math.min(1, Math.max(0, k)) * 100) + '%'
    if (root.style.getPropertyValue('--k') !== left) root.style.setProperty('--k', left)
  }
  /** `n` says which of the heroes you are. */
  show(b: Battle, me: Fighter, n: number) {
    const h = me.hero!,
      barred = (skill: string) => !!b.contest?.bars(me, skill)
    if (this.worn !== n) {
      this.worn = n
      this.slots.forEach((s, i) => {
        s.icon.replaceChildren(svg(ICONS[h.skills[i].id], 34))
        s.key.textContent = ['Q', 'E', 'R'][i]
      })
    }
    scale(this.health.fill, me.health / me.max)
    this.health.root.classList.toggle('low', me.health < me.max * 0.3)
    scale(this.guard.fill, me.guard / 100)
    const hp = String(Math.ceil(me.health))
    if (this.figure.textContent !== hp) this.figure.textContent = hp
    this.slots.forEach((s, i) => {
      const { id, during, name, short } = h.skills[i],
        lasts = LASTS[id],
        left = during && lasts && b.on(me, lasts) ? me.until[lasts] - b.time : 0,
        says = left > 0 ? during! : (device.touch && short) || name
      if (s.name.textContent !== says) s.name.textContent = says
      s.root.classList.toggle('up', left > 0)
      if (left > 0) {
        s.root.classList.remove('ready')
        this.charge(s.root, 0)
        const secs = String(Math.ceil(left))
        if (s.wait.textContent !== secs) s.wait.textContent = secs
        return
      }
      const full = i === 2 ? me.charge >= 1 : me.wait[i] <= 0,
        k = i === 2 ? 1 - me.charge : me.wait[i] / h.skills[i].wait
      s.root.classList.toggle('ready', full && !barred(id))
      this.charge(s.root, k)
      const t = full ? '' : i === 2 ? `${Math.floor(me.charge * 100)}%` : String(Math.ceil(me.wait[i]))
      if (s.wait.textContent !== t) s.wait.textContent = t
    })
    const wiz = !!h.shield,
      up = b.on(me, 'shield')
    this.ward.root.hidden = !wiz
    this.guard.root.hidden = wiz
    if (wiz) {
      const s = this.ward,
        t = me.recharge > 0 && !up ? String(Math.ceil(me.recharge)) : ''
      s.root.classList.toggle('ready', me.recharge <= 0 && !barred('shield'))
      s.root.classList.toggle('up', up)
      this.charge(s.root, up ? 0 : me.recharge / h.shield!.wait)
      if (s.wait.textContent !== t) s.wait.textContent = t
    }
  }
}
