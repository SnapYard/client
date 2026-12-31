import type { Studio } from '../render/showroom.ts'
import { el } from './dom.ts'

/** Single-finger orbit and two-finger zoom belong to the stage, never to the buttons over it. */
export function orbit(element: HTMLElement, studio: Studio, tap: () => void, changed: () => void) {
  const points = new Map<number, { x: number; y: number }>()
  let touch = false
  const distance = () => {
    const [a, b] = points.values()
    return Math.max(3, Math.hypot(a.x - b.x, a.y - b.y))
  }
  element.onpointerdown = e => {
    if (e.button !== 0) return
    element.setPointerCapture(e.pointerId)
    touch = !points.size
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    element.classList.add('dragging')
  }
  element.onpointermove = e => {
    const p = points.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (touch && Math.hypot(dx, dy) < 4) return
    touch = false
    const before = points.size >= 2 ? distance() : 0
    p.x = e.clientX
    p.y = e.clientY
    if (before) studio.orbit(0, 0, distance() / before)
    else studio.orbit((dx * 5.3) / Math.min(840, element.clientWidth), (dy * 2.2) / element.clientHeight)
    changed()
  }
  element.onpointerup = e => {
    if (touch && points.has(e.pointerId)) tap()
    end(e)
  }
  function end(e: PointerEvent) {
    points.delete(e.pointerId)
    touch = false
    if (!points.size) element.classList.remove('dragging')
  }
  element.onlostpointercapture = end
  element.onpointercancel = end
  element.onwheel = e => {
    e.preventDefault()
    studio.orbit(0, 0, Math.exp(-Math.max(-150, Math.min(e.deltaY, 150)) * 0.00185))
    changed()
  }
}

/** A tap selects a card. A swipe also changes the selection when every card already fits on screen. */
export function browse(element: HTMLElement, shift: (by: number) => void) {
  let start: { id: number; x: number; left: number } | null = null
  element.onpointerdown = e => {
    if (e.button || !e.isPrimary) return
    start = { id: e.pointerId, x: e.clientX, left: element.scrollLeft }
  }
  element.onpointermove = e => {
    if (!start || e.pointerId !== start.id) return
    const dx = start.x - e.clientX
    if (Math.abs(dx) > 8) {
      element.setPointerCapture(e.pointerId)
      element.scrollLeft = start.left + dx
    }
  }
  element.onpointercancel = () => {
    start = null
  }
  element.onpointerup = e => {
    if (!start || e.pointerId !== start.id) return
    const dx = start.x - e.clientX
    start = null
    if (Math.abs(dx) < 26 || element.children.length < 2) return
    const step = element.children[1].getBoundingClientRect().x - element.children[0].getBoundingClientRect().x
    const count = Math.min(element.children.length - 1, Math.max(1, Math.round(Math.abs(dx) / step)))
    shift(Math.sign(dx) * count)
  }
}

/** Encode a clean frame directly. Browser downloads also work offline and without sharing permissions. */
export async function downloadPhoto(studio: Studio, name: string) {
  const pixels = studio.capture()
  const canvas = el('canvas', { width: pixels.width, height: pixels.height })
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Cannot draw photo')
  context.putImageData(pixels, 0, 0)
  const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!png) throw new Error('Cannot encode photo')
  const url = URL.createObjectURL(png)
  const file = el('a', { download: 'Snapyard - ' + name.replace(/[^\p{L}\p{N}_ -]/gu, '_') + '.png', href: url })
  document.body.append(file)
  file.click()
  file.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return pixels.width + ' × ' + pixels.height
}
