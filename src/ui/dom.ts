export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  Object.assign(e, props)
  e.append(...kids)
  return e
}
/** Puts drawn shapes in an svg element. Our own, always: nothing that a player or another computer wrote may come here. */
export const draw = (into: Element, shapes: string) => {
  into.innerHTML = shapes
}
/** A drawing in lines, 24 by 24. Everything else goes on the page as text, with `el`. */
export function svg(shapes: string, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [k, v] of Object.entries({
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2.6,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': true,
  }))
    s.setAttribute(k, String(v))
  draw(s, shapes)
  return s
}
export function copy(c: HTMLCanvasElement) {
  const n = el('canvas', { width: c.width, height: c.height })
  n.getContext('2d')!.drawImage(c, 0, 0)
  return n
}
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Whether a key still belongs to an input method, as Enter does when it ends a Japanese word. Safari only says so with the old code. */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229
/** Whether a key pressed beside a text box may go to that box: not a shortcut, and not a button being pressed. */
export const wandering = (e: KeyboardEvent) =>
  !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key))

/** For a screen that opens under a finger: the touch that opened it must not press what appears there. Call what it returns on opening. */
export function guarded(root: HTMLElement) {
  let opened = -1e9
  root.addEventListener(
    'click',
    e => {
      if (performance.now() - opened > 350) return
      e.stopPropagation()
      e.preventDefault()
    },
    true,
  )
  return () => (opened = performance.now())
}
