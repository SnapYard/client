/** Whether the player is using their fingers. A tablet with a mouse can change its mind. */
export const device = {
  touch: matchMedia('(hover: none) and (pointer: coarse)').matches,
}
const tell = () => document.body.classList.toggle('touch', device.touch)
tell()
addEventListener(
  'pointerdown',
  e => {
    if (e.pointerType === 'pen') return
    const touch = e.pointerType === 'touch'
    if (touch === device.touch) return
    device.touch = touch
    tell()
  },
  true,
)
/** The same advice, for keys or for fingers. */
export const words = (keys: string, touch: string) => (device.touch ? touch : keys)

/** While the phone's keyboard is up, `body.typing`, `--seen` and `--up` say what is left of the screen, so that a window can move into it. */
const seen = window.visualViewport
if (seen) {
  const fit = () => {
    document.body.classList.toggle('typing', device.touch && seen.scale < 1.05 && seen.height < innerHeight * 0.78)
    document.body.style.setProperty('--seen', `${seen.height}px`)
    document.body.style.setProperty('--up', `${seen.offsetTop}px`)
  }
  seen.addEventListener('resize', fit)
  seen.addEventListener('scroll', fit)
}
// An iPhone would zoom the page under two fingers, wherever they are.
document.addEventListener('gesturestart', e => e.preventDefault())
