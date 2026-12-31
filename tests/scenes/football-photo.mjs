// Generate the four menu sizes from a staged run past midfield, using the same kit and animation as a live snap.
import { writeFileSync } from 'node:fs'
import { travel, begin, frames } from './help.mjs'

function photograph({ view }) {
  // Where the lens is and what it looks at, in meters from the back: across, along and up. The wide one leaves room for a headline.
  const [offset, distance, high, look, aim] =
      view === 'hero' ? [1.22, 2.72, 0.5, -0.56, 1.06] : [1.22, 2.72, 0.5, 0.12, 1],
    // The back is at an inbounds line, a few yards from the crest.
    across = 2.5,
    along = 7.5
  const g = game,
    v = g.stadium.view,
    c = g.stage.camera
  const h = v.height,
    s = g.sim.football.field,
    p = s.players
  v.tour = false
  g.stadium.frame = () => {}
  s.phase = 'live'
  s.left = 9.6
  s.passed = true
  s.carrier = 5
  s.spot = 49
  s.down = 2
  s.line = 53
  s.points = [7, 7]
  // Quick Play: the board has the down and the seconds left on it, and no quarter.
  s.clock.size = 0
  // Shirt index, meters across and behind the back, and heading.
  // The back has just eluded the corner while the front seven give chase.
  const runners = [
    [5, 0, 0, 0.35],
    [18, -1.87, 0.47, 1.06],
    [16, 2, 3.5, -0.29],
    [4, 4.46, 3.97, -0.32],
    [1, -3.24, 3.45, 0.39],
    [20, 5.02, 1.59, -0.72],
    [9, 2.33, 5.76, -0.11],
    [12, -1.04, 5.97, 0.19],
    [17, -4.12, 6.19, 0.39],
    [3, 0.48, 8.06, -0.21],
    [11, 3.87, 7.82, 0.68],
    [14, 6.55, 5.51, -0.34],
    [7, -1.43, 8.47, 0.33],
    [21, 7.35, 3.48, -0.74],
    [19, -6.51, 1.09, 0.83],
    [2, -5.87, 4.67, 0.64],
    [6, -6.62, 7.59, 0.07],
    [15, -3.62, 9.58, 0.32],
    [8, -0.78, 10.62, 0.16],
    [13, 2.01, 10.08, -0.17],
    [10, 6.98, 9.2, -0.54],
    [0, -2.86, 13.33, 0],
  ]
  // They run in from where they were a moment ago, so everybody's boots are where a run puts them.
  const RUN = 76,
    DIVE = 18
  v.shirts.lastSnap = -1
  for (const a of v.shirts.players) a.fig.nextBlink = 9
  v.shots.update = () => {
    c.position.set(across + offset, h + high, along + distance)
    c.lookAt(across + look, h + aim, along)
    c.updateMatrixWorld()
    return null
  }
  for (let left = RUN; left >= 0; left--) {
    const t = left / 60
    for (const [i, x, z, r] of runners) {
      const vx = 8 * Math.sin(r),
        vy = -8 * Math.cos(r),
        dives = i === 18 && left < DIVE
      Object.assign(p[i], {
        x: (across + x) / 0.9144 - vx * t,
        y: 50 + (z - along) / 0.9144 - vy * t,
        vx,
        vy,
        move: i === 5 ? 'through' : dives ? 'dive' : 'idle',
        action: i === 5 ? 0.13 : dives ? 0.233 + t : 0,
      })
    }
    v.update(s, 0, 1 / 60)
  }
  v.chalk.root.visible = false
  v.sideline.box.visible = v.sideline.chains.visible = false
  g.world.update(0, 0, c)
  g.stage.render(1 / 60)
  return g.stage.renderer.domElement
    .toDataURL(view === 'world' ? 'image/jpeg' : 'image/webp', view === 'hero' ? 0.9 : 0.88)
    .split(',')[1]
}
export async function footballCard(page, id) {
  await travel(page, id)
  await begin(page)
  await page.evaluate(async () => {
    await document.fonts.ready
    game.stage.setQuality('high')
  })
  await frames(page, 6)
  const files = []
  for (const [view, width, height] of [
    ['world', 1120, 630],
    ['hero', 1920, 1080],
    ['tall', 1320, 743],
    ['thumb', 700, 394],
  ]) {
    await page.setViewportSize({ width, height })
    await frames(page, 3)
    const output = view === 'world' ? `public/assets/ui/world-${id}.jpg` : `src/ui/previews/${view}-${id}.webp`
    files.push([output, Buffer.from(await page.evaluate(photograph, { view }), 'base64')])
  }
  // Changes to the pictures imported by the menu can reload the page on the dev server.
  for (const [key, data] of files) writeFileSync(new URL('../../' + key, import.meta.url), data)
}
