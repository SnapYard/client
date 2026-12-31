/** How close to the edge the pointer has to be to go on turning, as a share of the frame, and how fast it then turns at most, in pixels a second. */
const EDGE = 0.1,
  FAST = 1100

/** How far the view goes on turning by itself, from -1 to 1, for a pointer at `at` in a frame this long. */
export function push(at: number, size: number) {
  const band = size * EDGE,
    near = Math.min(at, size - at)
  if (near >= band) return 0
  return (at < size / 2 ? -1 : 1) * Math.min(1, 1 - Math.max(0, near) / band)
}

/** Some browsers only answer with an event. */
const ask = (view: HTMLElement, options?: PointerLockOptions) =>
  new Promise<void>((yes, no) => {
    document.addEventListener('pointerlockchange', () => yes(), { once: true })
    document.addEventListener('pointerlockerror', () => no(new Error('The mouse was refused')), { once: true })
    const answer = Element.prototype.requestPointerLock.call(view, options) as Promise<void> | undefined
    answer?.then(yes, no)
  })

export interface Mouse {
  readonly state: string
}
/**
 * Discord does not say whether an Activity may capture the mouse. Where it may, nothing changes. Where the frame refuses, this takes the
 * browser's place: the game is told that it has the mouse, the pointer is hidden over the picture, and at the edges the view goes on turning.
 */
export function standIn(view: HTMLElement): Mouse {
  let state = 'not tried',
    held: Element | null = null,
    standing = false,
    x = 0,
    y = 0,
    inside = false,
    last = 0
  const change = (to: Element | null) =>
    // Later, as a browser does it. The game counts on that.
    setTimeout(() => {
      if (held === to) return
      held = to
      document.body.classList.toggle('aiming', !!to)
      document.dispatchEvent(new Event('pointerlockchange'))
      if (to) requestAnimationFrame(turn)
    }, 0)
  const turn = (now: number) => {
    if (!held) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const movementX = inside ? push(x, innerWidth) * FAST * dt : 0,
      movementY = inside ? push(y, innerHeight) * FAST * 0.5 * dt : 0
    if (movementX || movementY) dispatchEvent(new MouseEvent('mousemove', { movementX, movementY }))
    requestAnimationFrame(turn)
  }
  const stand = () => {
    standing = true
    state = 'refused, stand-in'
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => held })
    document.exitPointerLock = () => void change(null)
    addEventListener('mousemove', e => {
      if (!e.isTrusted) return
      x = e.clientX
      y = e.clientY
      inside = true
    })
    document.documentElement.addEventListener('mouseleave', () => (inside = false))
    addEventListener('blur', () => change(null))
  }
  document.addEventListener('pointerlockchange', () => {
    if (!standing && document.pointerLockElement) state = 'captured'
  })
  // The canvas may have been replaced by another since: it is whichever is asked.
  view.requestPointerLock = async function (options?: PointerLockOptions) {
    // Browsers also refuse without a click or a key, which says nothing about the frame.
    const fair = navigator.userActivation?.isActive ?? true
    if (!standing) {
      try {
        await ask(this, options)
        return
      } catch (e) {
        if (state === 'captured' || !fair || !document.hasFocus()) throw e
        stand()
      }
    }
    change(this)
  }
  return {
    get state() {
      return state
    },
  }
}
