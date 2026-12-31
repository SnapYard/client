import { copy } from '../dom.ts'
import { div, text, type WorkshopUIEvents } from './labels.ts'

/**
 * A press still fits the part, even on a small phone. Once the pointer
 * travels, let the player try it in place, then commit only on the bench.
 * No pointer moves are sent to the other builders.
 */
export function offer(item: HTMLButtonElement, choice: number, on: WorkshopUIEvents) {
  let press: { x: number; y: number; id: number } | undefined
  let lifted: HTMLDivElement | undefined
  let target: HTMLElement | undefined
  let moved = false
  let shown = false
  const show = (over: boolean) => {
    if (shown === over) return
    shown = over
    if (!item.isConnected) return
    item.classList.toggle('trying', over)
    on.preview(over ? choice : 0)
  }
  const clear = () => {
    press = undefined
    target = undefined
    lifted?.remove()
    lifted = undefined
    show(false)
  }
  item.classList.add('can-fit')
  item.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    moved = false
    item.setPointerCapture(e.pointerId)
    press = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  item.onpointermove = e => {
    const { clientX: x, clientY: y } = e
    if (!press) {
      if (!e.buttons && e.pointerType === 'mouse') show(true)
      return
    }
    if (e.pointerId !== press.id) return
    if (!moved && Math.hypot(press.x - x, press.y - y) < 8) return
    if (!lifted) {
      const parent = item.closest('.rw')!
      target = parent.querySelector<HTMLElement>('.rw-orbit')!
      const c = copy(item.querySelector('canvas')!)
      moved = true
      lifted = div('rw-carried', c, text('Release to fit'))
      parent.append(lifted)
    }
    const over = !!target && !!document.elementFromPoint(x, y)?.closest('.rw-orbit,.rw-stud')
    lifted.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    lifted.classList.toggle('on-jig', over)
    show(over)
  }
  item.addEventListener('pointerleave', () => {
    if (!press) show(false)
  })
  item.onpointerup = e => {
    if (press?.id !== e.pointerId) return
    const drop = moved && shown && document.elementFromPoint(e.clientX, e.clientY)?.closest('.rw-orbit,.rw-stud')
    clear()
    if (drop) on.fit(choice)
  }
  item.onlostpointercapture = item.onpointercancel = clear
  item.addEventListener(
    'click',
    e => {
      // Pointer capture delivers a synthetic click even after dropping outside.
      if (moved && e.detail) {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
    },
    true,
  )
}
