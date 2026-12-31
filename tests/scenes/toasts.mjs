// A message never covers anything, and nothing covers it, down to the narrowest phone.
import { frames, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

const LONG = 'The Emberkeel has been towed out to the pier for you',
  SHORT = 'Boat launched',
  SHAPES = [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
  ]
/** What lies over the message, of all that is on the page over the picture. */
const over = () => {
  const note = document.querySelector('.toast').getBoundingClientRect(),
    shows = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const bad = [...document.querySelectorAll('#ui *')].filter(e => {
    if (
      e.closest('.toast') ||
      e.matches('.stick, .cross') ||
      e.closest('.stick') ||
      e.childElementCount > 9 ||
      !shows(e)
    )
      return false
    // Only what has something to it: a wrapper with nothing of its own covers nothing.
    const css = getComputedStyle(e),
      r = e.getBoundingClientRect()
    if (css.backgroundColor === 'rgba(0, 0, 0, 0)' && css.backgroundImage === 'none') return false
    return r.width && r.left < note.right && r.right > note.left && r.top < note.bottom && r.bottom > note.top
  })
  return {
    bad: bad.map(e => e.className || e.tagName),
    off: note.left < 0 || note.right > innerWidth || note.bottom > innerHeight,
    top: Math.round(note.top),
    lines: Math.round((note.height - 8) / 20),
  }
}

export async function toasts({ page, log }) {
  const { p, press, shot, say, done } = await phone(page, log, 'island', { width: 320, height: 568 })
  await press('.go')
  await p.evaluate(() => {
    const { sim } = game,
      o = sim.terrain.offshore.find(o => o.spec.id === 'volcano-island')
    sim.terrain.ensure(o.x + 80, o.z - 8, 40)
    sim.character.teleport(sim.character.pos.clone().set(o.x + 70, 1.7, o.z - 10))
    game.yaw = -1.57
  })
  await wait(1500)
  for (const [mode, begin] of [
    ['on foot', () => game.setBuilding(false)],
    ['building', () => game.setBuilding(true)],
    [
      'aboard',
      async () => {
        game.setBuilding(false)
        const { sim } = game,
          key = 'volcano-island/emberkeel',
          { gangway: g } = sim.berths.of(key)
        sim.terrain.solve(['volcano-island/casting-floor'], true)
        sim.berths.want(0, key, true)
        sim.character.teleport(sim.character.pos.clone().set(g.x, g.y + 0.1, g.z))
        for (let i = 0; i < 40 && !sim.berths.of(key).ship; i++) await new Promise(r => setTimeout(r, 200))
        await new Promise(r => game.together.do({ do: 'take', find: key }, r))
        const seat = [...sim.build.parts.values()].filter(p => p.def.seat).at(-1)
        if (!seat) return false
        game.driver.enter(seat)
      },
    ],
    // The page of somebody with a keyboard, in a window as narrow.
    ['with keys', () => document.body.classList.remove('touch')],
  ]) {
    if ((await p.evaluate(begin)) === false) log('WRONG', 'nothing to sit in')
    await wait(800)
    for (const [width, height] of SHAPES) {
      await p.setViewportSize({ width, height })
      await wait(250)
      for (const text of [SHORT, LONG]) {
        // Any message will do: it is the words and the room for them that differ.
        await p.evaluate(t => {
          game.together.do({ do: 'take', find: 'nothing' })
          document.querySelector('.toast').textContent = t
        }, text)
        await wait(400)
        await frames(p, 2)
        const r = await p.evaluate(over)
        say(!r.bad.length && !r.off, `${mode} ${width}x${height}, ${text.length} letters`, r)
        if (text === LONG) await shot(`toast-${mode.replaceAll(' ', '-')}-${width}x${height}`)
      }
    }
  }
  await done()
}

export const SCENES = { toasts }
