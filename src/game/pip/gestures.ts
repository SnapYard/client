import type { Workbench } from './workbench.ts'

export function gestures(bench: Workbench) {
  const frame = bench.frame
  const fingers = new Map<number, { x: number; y: number; travel: number }>()
  frame.oncontextmenu = e => e.preventDefault()
  frame.onpointerdown = e => {
    if (![0, 2].includes(e.button)) return
    frame.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, travel: 0 })
    if (fingers.size > 1) for (const point of fingers.values()) point.travel = 100
    e.preventDefault()
  }
  frame.onpointermove = e => {
    const f = fingers.get(e.pointerId)
    if (!f) {
      if (e.pointerType === 'mouse' && fingers.size === 0) bench.place(e.clientX, e.clientY)
      return
    }
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    f.travel += Math.hypot(dx, dy)
    if (fingers.size > 1) {
      const other = [...fingers.values()].find(o => o !== f)!
      const n = Math.hypot(other.x - e.clientX, other.y - e.clientY)
      if (n > 14) bench.stand.zoom(Math.max(0.8, Math.min(1.25, Math.hypot(other.x - f.x, other.y - f.y) / n)))
    } else if (f.travel > 5) {
      const v = e.pointerType === 'touch' ? 0.008 : 0.0058
      bench.unhover()
      bench.stand.turn(-dx * v, -dy * v)
    }
    f.x = e.clientX
    f.y = e.clientY
  }
  frame.onpointerup = e => {
    const f = fingers.get(e.pointerId)
    fingers.delete(e.pointerId)
    if (f && f.travel <= 5) bench.place(e.clientX, e.clientY, true, e.button === 2 ? 'erase' : undefined)
  }
  frame.onlostpointercapture = frame.onpointercancel = e => {
    fingers.delete(e.pointerId)
  }
  frame.onpointerleave = () => bench.unhover()
  frame.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      bench.stand.zoom(Math.exp(Math.max(-0.36, Math.min(0.36, e.deltaY * 0.0018))))
      bench.unhover()
    },
    { passive: false },
  )
}
