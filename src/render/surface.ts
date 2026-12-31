import * as THREE from 'three'

/** Whatever the game is drawn on. The browser can take that away at any moment, even before it is first handed over: a tablet does so when
 * its memory runs short. While it is gone the graphics card answers every question with nothing, which three.js does not expect. */

/** How the main surface is asked for. Three.js asks in the same words, and so is given the one that is there. */
const FULL: WebGLContextAttributes = {
    antialias: false,
    stencil: false,
    depth: false,
    powerPreference: 'high-performance',
  },
  /** How the lighter one is, for a device that did not give the other: as plainly as can be. The world is drawn straight on it, so it
   * needs a depth of its own. */
  LIGHT: WebGLContextAttributes = { antialias: false, stencil: false, depth: true }
/** What is asked for, one after another, and how long the device is left alone before each, in milliseconds. */
const TRIES: [light: boolean, wait: number][] = [
  [false, 0],
  [false, 500],
  [false, 1000],
  [true, 1000],
  [true, 2500],
]
/** How long a lost surface has to come back, in milliseconds. */
const PATIENCE = 2000

/** What a player is told when none of them came to anything. */
export const BUSY =
  'This device has no room to draw the game right now. Close your other tabs and apps, then try again. If that doesn’t help, turn the device off and on again. Everything you have built is safe.'

/** What the game is drawn with, and whether it had to be the lighter kind. */
export interface Surface {
  renderer: THREE.WebGLRenderer
  light: boolean
}
let latest: WebGL2RenderingContext | null = null
/** Whether a start failed for want of a surface, whichever browser put it into words. */
export const surfaceLost = (said: string) =>
  !!latest?.isContextLost() || /getShaderPrecisionFormat|reading 'precision'/.test(said)

/** What a developer needs to know of a start without a surface. It goes with a bug report and is never on the screen, so it is short. */
export function surfaceFacts(what: string) {
  let most: unknown = null,
    how = ''
  try {
    most = latest?.getParameter(latest.MAX_TEXTURE_SIZE)
    how = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type ?? ''
  } catch {
    // Then it stays unknown.
  }
  const { deviceMemory } = navigator as { deviceMemory?: number }
  return [
    `Graphics at the start: ${what}`,
    `lost now: ${latest ? latest.isContextLost() : 'none'}`,
    `${innerWidth}x${innerHeight} at ${globalThis.devicePixelRatio}`,
    `largest texture ${most ?? '?'}`,
    `memory ${deviceMemory ?? '?'}`,
    `page ${how || '?'}, ${Math.round(performance.now() / 100) / 10} s old`,
  ].join('; ')
}

const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms))
/** Resolves once the page is in sight. Out of sight, a phone may give it nothing to draw on for as long as it likes. */
const inSight = () =>
  new Promise<void>(done => {
    if (document.hidden) document.addEventListener('visibilitychange', () => done(), { once: true })
    else done()
  })

/** Does something with a surface, and says whether it was there to the end. What goes wrong because it was not is nobody's fault. */
export function holds(gl: WebGLRenderingContext | WebGL2RenderingContext, work: () => void) {
  if (gl.isContextLost()) return false
  try {
    work()
  } catch (e) {
    if (!gl.isContextLost()) throw e
  }
  return !gl.isContextLost()
}

/** Waits for a lost surface to come back, and says whether it did. */
function back(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  return new Promise<boolean>(done => {
    // Only a page that asks for it is given its surface back.
    const ask = (e: Event) => e.preventDefault(),
      end = () => {
        clearTimeout(late)
        canvas.removeEventListener('webglcontextlost', ask)
        canvas.removeEventListener('webglcontextrestored', restored)
        done(!gl.isContextLost())
      },
      restored = () => {
        if (!gl.isContextLost()) end()
      },
      late = setTimeout(end, PATIENCE)
    canvas.addEventListener('webglcontextlost', ask)
    canvas.addEventListener('webglcontextrestored', restored)
  })
}

/** Makes a renderer that can lose its surface again while it is being given back. By itself three.js would throw then, with nobody to
 * catch it. This way it is still lost, and the next time is as good as the first. */
export function steady(
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
  options: THREE.WebGLRendererParameters,
): THREE.WebGLRenderer {
  // The chain of effects asks how the surface was made, and does not expect that it is gone. The answer is always the same.
  const made = gl.getContextAttributes(),
    now = gl.getContextAttributes
  gl.getContextAttributes = () => now.call(gl) ?? made
  const listen = canvas.addEventListener
  canvas.addEventListener = (type: string, heard: EventListener, how?: AddEventListenerOptions | boolean) => {
    const careful = (e: Event) => {
      // One that was given up is no longer on the page.
      if (canvas.isConnected) holds(gl, () => heard(e))
    }
    listen.call(canvas, type, type === 'webglcontextrestored' ? careful : heard, how)
  }
  try {
    return new THREE.WebGLRenderer({ canvas, ...options })
  } finally {
    canvas.addEventListener = listen
  }
}

/** An untouched canvas in the place of one that is no use any more. */
function replace(old: HTMLCanvasElement) {
  const canvas = old.cloneNode(false) as HTMLCanvasElement
  // Inside Discord the canvas has its own way to capture the mouse.
  if (Object.hasOwn(old, 'requestPointerLock')) canvas.requestPointerLock = old.requestPointerLock
  old.replaceWith(canvas)
  return canvas
}

/** What the game is drawn with, on the page's canvas or on another in its place. It gives a device several seconds to find room for it,
 * and then asks for something lighter. Where it was not there at once, `tell` hears what happened, whether or not it came in the end.
 * `gone` says what became of an earlier one. */
export async function openSurface(
  canvas: HTMLCanvasElement,
  tell: (facts: string) => void = () => {},
  gone = '',
): Promise<Surface> {
  const past = gone ? [gone] : []
  for (const [n, [light, wait]] of TRIES.entries()) {
    if (wait) {
      await pause(wait)
      await inSight()
      canvas = replace(canvas)
    }
    const ask = light ? LIGHT : FULL,
      kind = light ? 'light' : 'full',
      gl = (latest = canvas.getContext('webgl2', ask))
    // Nothing at all the first time means a browser that cannot, and three.js says so. After a loss, it means not yet.
    if (!gl && !past.length) return { renderer: new THREE.WebGLRenderer({ canvas, ...ask }), light }
    const there = !!gl && !gl.isContextLost()
    if (!there) past.push(`${kind} ${gl ? 'lost' : 'null'}`)
    if (!gl || !(there || (await back(canvas, gl)))) continue
    try {
      // Far things keep their order as well as near ones do, so faces a hair apart do not flicker through one another.
      const renderer = steady(canvas, gl, { ...ask, reversedDepthBuffer: true })
      if (past.length) tell(surfaceFacts(`${past.join(', ')}, then ${kind} came at try ${n + 1}`))
      return { renderer, light }
    } catch (e) {
      // The browser may take a moment to say that it was lost.
      await pause(100)
      if (!gl.isContextLost()) throw e
      past.push(`${kind} lost while made`)
    }
  }
  tell(surfaceFacts(past.join(', ')))
  throw new Error(BUSY)
}

/** The same one, or another if that was lost while the game loaded. */
export async function stillThere(surface: Surface, tell?: (facts: string) => void) {
  const { renderer } = surface
  if (!renderer.getContext().isContextLost()) return surface
  renderer.dispose()
  return openSurface(replace(renderer.domElement), tell, 'lost while loading')
}
