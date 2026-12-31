// First of all: inside Discord it puts the address right before anything reads it.
import { FRAMED } from './discord/frame.ts'
import { Sim } from './core/sim.ts'
import { Terrain } from './core/terrain.ts'
import { loadAssets, type Assets } from './render/assets.ts'
import { BUSY, openSurface, stillThere, surfaceFacts, surfaceLost } from './render/surface.ts'
import { keepFullScreen } from './game/full-screen.ts'
import { Game } from './game/game.ts'
import {
  friends,
  held,
  ISLAND,
  visit,
  nextSong,
  page,
  earlyPhysics,
  preload,
  settings,
  sound,
  toggleScreen,
  toggleSound,
  ui,
  wardrobe,
} from './game/page.ts'
import { band } from './game/party.ts'
import { keptReady } from './kept-store.ts'
import { device } from './ui/device.ts'
import { el } from './ui/dom.ts'
import { notice } from './ui/notice.ts'
import { keepNote } from './game/start-note.ts'
import { takeHosting, takeStart } from './game/store.ts'

/** Starts the game and drives its frames. The game itself is in `game/`, and the page around it in `game/page.ts`. */

if (FRAMED) void import('./discord/activity.ts').then(a => a.start())

keepFullScreen(toggleScreen)

/** Whether a key is meant for a shortcut: pressed by itself, and not typed into something. */
const shortcut = (e: KeyboardEvent) =>
  !e.repeat &&
  !e.metaKey &&
  !e.ctrlKey &&
  !e.altKey &&
  !(e.target instanceof HTMLInputElement && ['text', 'search'].includes(e.target.type)) &&
  !(e.target instanceof HTMLTextAreaElement)
// An open window has the other keys to itself, and some let none past them. L is heard before they are.
addEventListener(
  'keydown',
  e => {
    if (e.code === 'KeyL' && shortcut(e) && document.querySelector('dialog[open]')) void toggleScreen()
  },
  true,
)
// Keys that work whether or not anybody is playing.
addEventListener('keydown', e => {
  if (!shortcut(e) || document.querySelector('dialog[open]')) return
  if (e.code === 'KeyK') {
    // In the stadium K is the captain's key for kicks, for as long as the button that says so is on the page.
    if (!document.querySelector('.bay-kicks')?.getClientRects().length) toggleSound()
  } else if (e.code === 'KeyN') nextSong()
  else if (e.code === 'KeyL') void toggleScreen()
  else if (e.code === 'Escape' && document.fullscreenElement && page.game && !page.game.playing && !wardrobe.isOpen)
    void toggleScreen()
})

async function boot() {
  const arriving = !visit && takeStart() === ISLAND.id
  // The brick that starts a round is there as soon as the lineup is.
  if (ISLAND.battle || ISLAND.match || ISLAND.football)
    el('img', { src: `${import.meta.env.BASE_URL}assets/ui/brick-red-6.webp` })
  // Dispatch all network fetches and Rapier dynamic import immediately (or reuse what a party guest preloaded),
  // paint once, then build Terrain while downloads run.
  const pre = preload(ISLAND)
  let assetsP: Promise<Assets>
  if (pre) {
    pre.watch(v => ui.progress(v * 0.9))
    assetsP = pre.assets
  } else {
    assetsP = loadAssets(ISLAND, v => ui.progress(v * 0.9), device.touch || settings.quality === 'low', wardrobe.look)
  }
  // Before all of that is here, so that a device short of memory still has some for the picture.
  const surfaceP = openSurface(document.getElementById('view') as HTMLCanvasElement, keepNote)
  // Whatever else fails first is what is said.
  surfaceP.catch(() => {})
  const rapierP =
    earlyPhysics() ??
    import('@dimforge/rapier3d-compat').then(async ({ default: rapier }) => {
      await rapier.init()
      return rapier
    })
  // The store of kept files says what it has first, so that what it lacks is on its way while the terrain is built.
  await keptReady()
  await new Promise(r => setTimeout(r, 0))
  const terrain = new Terrain(ISLAND)
  sound.prepare()
  const [assets, rapier] = await Promise.all([assetsP, rapierP])
  await new Promise(requestAnimationFrame)
  const surface = await stillThere(await surfaceP, keepNote),
    game = (page.game = new Game(assets, new Sim(rapier, terrain), surface))
  ;(window as unknown as { game: Game }).game = game
  // Welcome waiting party guests before shader warm-up so they construct and warm their Game in parallel.
  if (held) void game.together.openIsland(held)
  await game.together.enterWorld()
  game.bootFrame()
  ui.progress(1)
  ui.ready()
  if (surface.renderer.getContext().isContextLost()) keepNote(surfaceFacts('lost in the first pictures'))
  friends.arrive()
  const { together } = game,
    // Empty until the world has said who its owner is.
    leader = () => (visit ? together.nameOf(0) : page.name || 'Player 1'),
    follows = band?.arrive({ island: ISLAND, leader, stop: () => together.stop() }, (t, s) => ui.toast(t, s))
  if (!visit && !held && takeHosting() === ISLAND.id) void together.hostOn(ISLAND.id)
  else if (arriving || follows) {
    game.start()
    // Direct travel exposes the canvas immediately. Draw the game before the browser can paint
    // the shader warm-up or what is on the page but not filled in yet.
    game.frame(0.001)
  }
  // The start is over: what nobody here wears comes now.
  void assets.clothes.rest()
  let last = performance.now()
  game.stage.renderer.setAnimationLoop(now => {
    const dt = Math.min(0.25, Math.max(0.001, (now - last) / 1000))
    last = now
    game.frame(dt)
  })
}
boot().catch((e: unknown) => {
  console.error(e)
  // An island that closed while we loaded, or a party on its way elsewhere, has said so already.
  if (document.querySelector('.joining')) return
  // A picture that did not come says only that something happened.
  const said = e instanceof Error ? e.message : 'Some of its files did not come',
    // What three.js says of a browser that cannot draw is for programmers.
    why = said.includes('creating WebGL context')
      ? 'This browser can’t draw the game, because WebGL 2 is missing or turned off. Try another browser, or turn on graphics acceleration in this one’s settings.'
      : surfaceLost(said)
        ? BUSY
        : typeof WebAssembly === 'undefined'
          ? 'This browser can’t run the game, because WebAssembly is missing or turned off. On an iPhone, iPad or Mac, Lockdown Mode turns it off: you can leave it on and make an exception for this site.'
          : /failed to fetch|load failed|networkerror|did not load|imported module|importing a module/i.test(said)
            ? 'Some of the game’s files did not arrive. Check your connection and try again. Your saved islands are not affected.'
            : said
  // What was lost later than its first moment has told nobody yet.
  if (why === BUSY && said !== BUSY) keepNote(surfaceFacts(`lost while the game was made, ${said.slice(0, 60)}`))
  notice('Snapyard could not start', why, ['Try again', location.href])
})
