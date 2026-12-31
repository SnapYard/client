import { offer } from './hands.ts'
import { inTray } from '../../render/engineering/parts.ts'
import { contracts, cost, needed, mainSlots, type Choice } from '../../core/engineering/contracts.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { copy, el } from '../dom.ts'
import { click, div, heading, icon, tool, text, type WorkshopUIEvents, type Images } from './labels.ts'

function slots(j: Job, d: number[], selected: number, on: WorkshopUIEvents) {
  const grid = div('rw-sockets')
  const tray = contracts[j].tray
  const required = needed(j, d) < 0 ? 0 : mainSlots(j)
  let active: HTMLButtonElement | undefined
  for (const [index, s] of tray.entries()) {
    const picked = s.picks[d[index] - 1]
    const b = click(
      'rw-socket' + (picked ? ' fitted' : ''),
      () => on.select(index),
      div('rw-num', picked ? icon('check', 16) : text(String(index + 1))),
      div('rw-fitting', text(s.name), text(picked?.name ?? (index >= required ? 'Optional' : 'Choose'))),
    )
    b.dataset.socket = String(index)
    if (index === selected) {
      active = b
      b.classList.add('current')
    }
    b.setAttribute('aria-pressed', String(index === selected))
    grid.append(b)
  }
  requestAnimationFrame(() => {
    if (active && active.isConnected && grid.scrollWidth > grid.clientWidth + 1)
      grid.scrollLeft = active.offsetLeft - grid.offsetLeft - (grid.clientWidth - active.offsetWidth) / 2
  })
  return grid
}

function shelf(a: Images, j: Job, d: number[], index: number, on: WorkshopUIEvents) {
  const spec = contracts[j],
    s = spec.tray[index],
    old = s.picks[d[index] - 1]
  const info = div(
    'rw-sub',
    text(s.name),
    old ? click('rw-unfit', () => on.fit(0), icon('less', 16), 'Remove') : text('Choose one'),
  )
  const tiles = div('rw-picks')
  const help = div('rw-hint')
  const spare = spec.max - cost(j, d) + (old?.cost ?? 0)
  const explain = (p?: Choice) => {
    help.textContent = p
      ? p.cost > spare
        ? 'Free up ' + (p.cost - spare) + ' more pieces to fit this.'
        : p.tip
      : 'Tap a part or drag it onto the build.'
  }
  for (const [i, p] of s.picks.entries()) {
    const fitted = p === old,
      unaffordable = p.cost > spare
    const item = click(
      'rw-choice' + (fitted ? ' current' : '') + (unaffordable ? ' over' : ''),
      () => {
        if (unaffordable) explain(p)
        else on.fit(i + 1)
      },
      div('rw-swatch', copy(inTray(a.thumbs, j, index, i + 1)), div('rw-price', icon('kit', 14), String(p.cost))),
      text(p.name),
    )
    item.dataset.pick = String(i + 1)
    item.title = p.tip
    if (!fitted && !unaffordable) offer(item, i + 1, on)
    item.setAttribute('aria-pressed', String(fitted))
    item.onfocus = item.onpointerenter = () => explain(p)
    item.onpointerleave = item.onblur = () => explain(old)
    tiles.append(item)
  }
  explain(old)
  return div('rw-tray', info, tiles, help)
}
export function edit(a: Images, j: Job, d: number[], index: number, on: WorkshopUIEvents) {
  const spec = contracts[j],
    used = cost(j, d)
  const usedBar = el('i')
  usedBar.style.width = (100 * used) / spec.max + '%'
  const number = div('rw-count', icon('kit', 20), text(used + ' / ' + spec.max), text('pieces'))
  const panel = div(
    'rw-card rw-editor',
    div('rw-line', heading(spec.name), number),
    div('rw-meter', usedBar),
    div('rw-goal', icon('flag', 20), text(spec.goal), tool('Rivet’s notes', 'info', on.notes)),
  )
  const wait = needed(j, d)
  const start =
    wait < 0
      ? click('rw-primary', on.test, icon('play', 19), 'Test build')
      : wait === index
        ? click('rw-primary rw-next', on.notes, icon('info', 20), 'Rivet’s notes')
        : click(
            'rw-primary rw-next',
            () => on.select(wait),
            'Fit ' + spec.tray[wait].name.toLowerCase(),
            icon('arrow', 18),
          )
  const buttons = div('rw-actions', tool('Undo', 'undo', on.undo), tool('Start over', 'reset', on.clear), start)
  panel.append(slots(j, d, index, on), shelf(a, j, d, index, on), buttons)
  return panel
}

/** One-finger turn, two-finger zoom. The blueprint buttons and the rest of the HUD never capture gestures here. */
export function turning(on: WorkshopUIEvents) {
  const pane = div('rw-orbit')
  const fingers = new Map<number, [number, number]>()
  const cancel = () => {
    for (const id of fingers.keys()) if (pane.hasPointerCapture(id)) pane.releasePointerCapture(id)
    fingers.clear()
  }
  window.addEventListener('blur', cancel)
  document.addEventListener('visibilitychange', cancel)
  const space = () => {
    const q = [...fingers.values()]
    return q.length === 2 ? Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) : 0
  }
  pane.onpointerdown = e => {
    if ((e.target as Element).closest('button') || e.button !== 0) return
    if (e.isPrimary) cancel()
    if (fingers.size >= 2) return
    pane.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, [e.clientX, e.clientY])
  }
  pane.onpointermove = e => {
    const was = fingers.get(e.pointerId)
    if (!was) return
    if (!e.buttons && e.pointerType === 'mouse') return cancel()
    const old = space()
    fingers.set(e.pointerId, [e.clientX, e.clientY])
    if (fingers.size === 1) on.orbit(e.clientX - was[0], e.clientY - was[1])
    else if (old > 0) on.zoom((space() - old) * -0.006)
  }
  pane.onpointercancel =
    pane.onlostpointercapture =
    pane.onpointerup =
      e => {
        fingers.delete(e.pointerId)
      }
  pane.onwheel = e => {
    e.preventDefault()
    on.zoom(e.deltaY * 0.0015)
  }
  return { pane, cancel }
}
