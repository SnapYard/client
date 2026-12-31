import { askForSound, Music, songsOf, Sound } from '../audio.ts'
import { FRAMED, pageWith, throughDiscord } from '../discord/frame.ts'
import { islandOf, type Island } from '../core/island.ts'
import { startLook } from '../core/look.ts'
import { price } from '../core/price.ts'
import { prizes } from '../core/prizes.ts'
import { isFull } from '../net/full.ts'
import { knock } from '../net/guest.ts'
import * as relay from '../net/relay.ts'
import * as tabs from '../net/tabs.ts'
import type { Wire } from '../net/wire.ts'
import { loadAssets, type Assets } from '../render/assets.ts'
import type { Thumbnails } from '../render/parts.ts'
import type { Portraits } from '../render/portraits.ts'
import { device } from '../ui/device.ts'
import { BattleHud } from '../ui/battle.ts'
import { CourseHud } from '../ui/course.ts'
import { farewell, full, HOME_WAY, notice, refused } from '../ui/notice.ts'
import { OpenGames } from '../ui/games.ts'
import { picture } from '../ui/islands.ts'
import { KeysWindow } from '../ui/keys.ts'
import { MapWindow } from '../ui/map.ts'
import { MatchHud } from '../ui/match.ts'
import { NameTags, TogetherPage } from '../ui/together.ts'
import { type Settings, Ui } from '../ui/ui.ts'
import { Wardrobe } from '../ui/wardrobe.ts'
import { Friends } from './friends.ts'
import type { Game } from './game.ts'
import { band, PARTY, PATIENCE, reach, seeking } from './party.ts'
import { adoptOld, kept, settle } from './realm-party.ts'
import { askWorld, worldsOf } from './realm-page.ts'
import { nameOf } from './realm.ts'
import { publicGames } from './rooms.ts'
import { reporting } from './reporting.ts'
import {
  browserName,
  found,
  openHere,
  type Place,
  readKits,
  readLook,
  readName,
  startSettings,
  stored,
} from './store.ts'

/** What the page makes once, before there is a game: the windows, the sound, and where we are. Things that change later are in `page`. */
const code = new URLSearchParams(location.search)
  .get('join')
  ?.toLowerCase()
  .replace(/[^a-z0-9]/g, '')
  .slice(0, 20)
/** The relay between computers. Without one, only tabs of this browser can play together. */
const line: string =
  import.meta.env.VITE_RELAY === 'local' ? `ws://${location.hostname}:5190` : (import.meta.env.VITE_RELAY ?? '')
export const RELAY = FRAMED ? throughDiscord(line, location) : line
/**
 * The Firebase project that keeps accounts: its settings as JSON, or `local` for the one in `accounts/`. Without it there are no accounts,
 * and inside Discord's frame there are none either: nothing there may talk to the hosts that signing in needs.
 */
export const ACCOUNTS: string = FRAMED ? '' : (import.meta.env.VITE_FIREBASE ?? '')
/** What changes while the page is open. */
export const page = {
  /** The game, once everything has loaded. */
  game: null as Game | null,
  /** Our own name, or nothing if we have not given one. */
  name: readName(),
  /** The island the next visit starts on: this one, unless we are traveling. */
  going: '',
  /** When the page last went in or out of full screen. */
  screenAt: -1e9,
  thumbs: null as Thumbnails | null,
  photos: null as Portraits | null,
}
/** Island assets and Rapier started early for party guests while they wait for the leader to welcome them. */
export interface Preload {
  island: Island
  assets: Promise<Assets>
  rapier: Promise<typeof import('@dimforge/rapier3d-compat').default>
  watch(on: (v: number) => void): void
}
/** What we wore last. */
const ownLook = () => (stored.look ? readLook(stored.look) : startLook())
let preloaded: Preload | null = null
let rapierPreload: Promise<typeof import('@dimforge/rapier3d-compat').default> | null = null
/**
 * What a party's guest began to load while waiting, if it is for this very island. The island we play on comes in the
 * leader's welcome, and what their page has under a name need not be what ours has.
 */
export const preload = (isl: Island) =>
  preloaded && JSON.stringify(preloaded.island) === JSON.stringify(isl) ? preloaded : null
/** The physics is the same wherever we go. */
export const earlyPhysics = () => rapierPreload
function startPreload(isl: Island) {
  if (preloaded?.island.id === isl.id) return
  let last = 0
  let listen: ((v: number) => void) | null = null
  const small = device.touch || (stored.settings?.quality ?? 'high') === 'low'
  const assets = loadAssets(
    isl,
    v => {
      last = v
      listen?.(v)
    },
    small,
    ownLook(),
  )
  // Avoid an unhandled rejection if arrive() stops on a notice before boot() awaits this.
  assets.catch(() => {})
  rapierPreload ??= import('@dimforge/rapier3d-compat').then(async ({ default: r }) => {
    await r.init()
    return r
  })
  rapierPreload.catch(() => {})
  preloaded = {
    island: isl,
    assets,
    rapier: rapierPreload,
    watch(on) {
      listen = on
      if (last > 0) on(last)
    },
  }
}
adoptOld(PARTY)
/** Where a link has brought us. Its island decides what this page loads, so it has to answer first. */
const came = code || PARTY ? await arrive() : null
/** The world we are visiting. */
export const visit = came && 'id' in came ? came : null
/** Our own world, if we are the first with a party's link: it is open, and others may be waiting. */
export const held = came && 'door' in came ? came : null
/** The code of the world we came to. */
export const CODE = came?.code
async function arrive() {
  if (code) notice('Joining', 'Looking for that island')
  else seeking()
  try {
    const look = ownLook(),
      enter = async (wire: Wire) => {
        // Loading takes a while. Until there is a game to see to it, whoever leaves or is left hears of it here.
        addEventListener('pagehide', () => wire.close())
        const w = await knock(wire, page.name, look, code ? undefined : PATIENCE * 1000)
        wire.closed = (how = 'closed') => {
          if (!band?.adrift(how)) farewell(how, false)
        }
        return w
      },
      met = code
        ? { ...(await enter(await (RELAY ? relay.call(RELAY, code, browserName()) : tabs.call(code)))), code }
        : await reach(RELAY, enter, startPreload, async (isl, stays) => {
            if (!kept(isl)) return
            // It loads while the leader chooses, since the relay does not wait for long.
            startPreload(isl)
            await settle(PARTY!, askWorld, stays, async places => {
              const [{ untouched }, rapier] = await Promise.all([import('./fresh.ts'), rapierPreload!])
              return untouched(places, rapier)
            })
          })
    document.getElementById('ui')!.replaceChildren()
    return met
  } catch (e) {
    const why = e instanceof Error ? e.message : 'It did not answer'
    if (isFull(why)) full(why)
    else if (FRAMED && !code)
      // Nobody sent a link here, and the way home would only lead back to the same party.
      notice(
        'You can’t play together right now',
        `${why}. You can play on your own until it works again.`,
        ['Try again', location.href],
        ['Play on your own', pageWith({ alone: 'yes' })],
      )
    else notice('You can’t join right now', refused(why), ['Try again', location.href], HOME_WAY)
    return new Promise<never>(() => {}) // nothing more to do on this page
  }
}
export const ISLAND = visit?.island ?? islandOf(held?.island ?? stored.world),
  WORLD = ISLAND.id
export const here: Place = visit ? {} : (stored.places?.[WORLD] ?? {})
page.going = WORLD
export const settings: Settings = startSettings(stored.settings, device.touch)
export const sound = new Sound(
  [...(ISLAND.sound.wind ? ['dunes'] : []), ...(ISLAND.sound.water ? ['oasis'] : [])],
  !!ISLAND.battle?.contest,
  !!ISLAND.battle && !ISLAND.battle.contest,
)
sound.muted = !settings.sound
export const music = songsOf(ISLAND.sound.songs).length
  ? new Music(ISLAND.sound.songs!, settings.song, settings.sound && settings.music, id => {
      settings.song = id
      page.game?.save()
    })
  : null
/** Sound on or off, from its button or M. */
export function toggleSound() {
  settings.sound = !settings.sound
  hearSettings()
  sound.tick()
  ui.toast(settings.sound ? 'Sound on' : 'Sound off')
  page.game?.save()
}
export function nextSong() {
  if (!music || !settings.sound || !settings.music) return
  ui.toast(music.next())
  settings.song = music.song
  page.game?.save()
}
/** Full screen on or off, from its button or L. Esc stays the game's own key there where the browser allows it; holding it always leaves. */
export async function toggleScreen() {
  if (FRAMED) return // Discord decides how big its frame is
  page.screenAt = performance.now()
  const keys = (navigator as { keyboard?: { lock?(k: string[]): Promise<void>; unlock?(): void } }).keyboard
  try {
    if (document.fullscreenElement) {
      keys?.unlock?.()
      await document.exitFullscreen()
    } else {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      await keys?.lock?.(['Escape'])
    }
  } catch (e) {
    console.warn('No full screen', e)
  }
}
function hearSettings() {
  sound.mute(!settings.sound)
  music?.want(settings.sound && settings.music)
  ui.showSound()
}
askForSound(sound, music)
/** The worlds that anyone may join. What they say of themselves comes from strangers, so only a few plain words get through. */
async function openWorlds() {
  // Inside Discord nobody is shown this list: they play with their voice channel. Nor could the page ask for it there. A browser does
  // not say which page is asking when the question goes to the page's own host, and the relay answers only pages that it knows.
  if (FRAMED) return publicGames([], new Map(), undefined, () => false)
  const { open, more } = RELAY
    ? await relay.directory(RELAY)
    : { open: await tabs.list(400, true), more: new Map<string, number>() }
  return publicGames(open, more, page.game?.together.code, code => friends.hosts(code))
}
export const together = new TogetherPage(
  {
    open: () => page.game?.together.openIsland(),
    close: () => (band ? band.leave() : page.game?.together.closeIsland()),
    home: () => {
      if (band) band.leave()
      else location.href = pageWith()
    },
    name: n => page.game?.together.callMe(n),
    list: on => page.game?.together.setPublic(on),
    remove: id => page.game?.together.host?.remove(id),
    lead: async (id, name) => {
      const ask = () => page.game?.together.host?.guests.get(id)?.wire.lead?.()
      // What the party built stays in our world.
      if (page.game?.kept('you can’t make somebody else the leader') === false) return
      if (band?.leads && !(await band.hand(name, ask))) ui.toast(`${name} is in this game, but not in your party`)
    },
  },
  page.name,
  !!visit,
  !!RELAY,
  !!(ISLAND.match || ISLAND.battle || ISLAND.football || ISLAND.engineering),
)
export const friends = new Friends(ACCOUNTS, () => ({ CODE, ISLAND, page, RELAY, sound, together, ui }))
export const games = new OpenGames(
  {
    look: openWorlds,
    join: code => {
      location.href = `${location.pathname}?join=${encodeURIComponent(code)}`
    },
    host: id => page.game?.together.hostOn(id),
  },
  !!visit,
)
const reports = reporting(
  RELAY,
  WORLD,
  () => page.game,
  () => ui.toast('Thank you. Your report is on its way'),
)
export const ui = new Ui(
  together.root,
  ACCOUNTS ? friends.page : null,
  games,
  !!visit,
  ISLAND,
  {
    start: () => page.game?.start(),
    home: on => {
      music?.away(on)
      sound.away(on)
      page.game?.arrivals.away(on)
      together.home(on)
    },
    showroom: () => !ISLAND.engineering && page.game?.showroom.open(),
    pick: (p, c, stay) => page.game?.toolbox.pick(p, c, stay),
    comes: (p, c) => page.game?.toolbox.comes(p, c) ?? c,
    keep: (n, over) => page.game?.kits.keep(n, over),
    rename: (k, n) => page.game?.kits.rename(k, n),
    forget: k => page.game?.kits.forget(k),
    slot: i => page.game?.toolbox.choose(i),
    color: i => page.game?.toolbox.paint(i),
    settings: s => {
      hearSettings()
      sound.tick()
      page.game?.apply(s)
    },
    sound: toggleSound,
    song: nextSong,
    screen: toggleScreen,
    emotes: () => page.game?.emotes.open(),
    map: () => page.game?.showMap(),
    menu: () => page.game?.pause(),
    ...(reports && { report: reports.open }),
    toStart: () => page.game?.homeward.go(),
    goHome: asks => page.game?.homeward.key.press(asks),
    reset: () => page.game?.yard.reset(),
    copied: () => page.game?.yard.copy?.pieces ?? 0,
    swap: () => page.game?.yard.swap(),
    vehicles: () => page.game?.yard.vehicles(),
    tidy: () => page.game?.yard.tidy(),
    endMatch: () => page.game?.endMatch(),
    closePanel: () => page.game?.toolbox.togglePanel(false),
    dress: () => page.game?.dressing.dress(true),
    travel: w => page.game?.travel(w, true),
    portrait: () => page.photos?.outfit(wardrobe.look, 128, 164),
    worlds: worldsOf(
      () => page.game,
      (text, seconds) => ui.toast(text, seconds),
    ),
  },
  settings,
  () => (page.thumbs ? (d, c) => page.thumbs!.get(d, c) : null),
  (d, c, angle, into) => page.thumbs?.spin(d, c, angle, into),
)
ui.party = together.party = !!band
if (band && kept(ISLAND)) {
  together.world = { name: visit ? '' : nameOf(openHere()), picture: picture(ISLAND, 'thumb') }
  if (visit) together.met = name => ui.inWorldOf(name)
}
together.inDiscord = FRAMED
ui.add(games.window)
if (reports) ui.add(reports.window)
ui.kits = readKits()
export const wardrobe = new Wardrobe(
  ownLook(),
  Array.isArray(stored.outfits) ? stored.outfits.slice(0, 12).map(readLook) : [],
  {
    wear: l => page.game?.figure.wear(l),
    close: () => page.game?.dressing.dress(false),
    show: t => page.game?.dressing.pose(t),
    rotate: n => page.game?.dressing.rotate(n),
    tick: () => sound.tick(),
    outfits: () => page.game?.save(),
  },
  () => page.photos,
)
wardrobe.earned = prizes().filter(p => found(p.key))
wardrobe.desert = ISLAND.outfits === 'desert'
ui.hang(wardrobe)
export const hud = ISLAND.match ? new MatchHud(ISLAND) : null
if (hud) {
  ui.add(hud.root)
  ui.price = price
}
export const fray = ISLAND.battle ? new BattleHud(ISLAND.name) : null
if (fray) ui.add(fray.root)
export const lap = ISLAND.courses ? new CourseHud() : null
if (lap) ui.add(lap.root)
export const map = new MapWindow(ISLAND, () => page.game?.showMap(false))
ui.add(map.root)
export const keysWindow = new KeysWindow()
ui.add(keysWindow.root)
export const tags = new NameTags()
ui.add(tags.root)
