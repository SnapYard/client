import { carried } from '../core/person.ts'
import { hideCodes, type Report, sendReport } from '../net/report.ts'
import { device } from '../ui/device.ts'
import { ReportWindow } from '../ui/report.ts'
import type { Game } from './game.ts'
import { dropNote, readNote } from './start-note.ts'

/** What a report says of the game. */
type Needs = Readonly<Pick<Game, 'building' | 'fps' | 'sim' | 'stage'>>

/** The build that is running, for telling which one a bug was in. */
export const BUILD = __BUILD__

const errors: string[] = []
const note = (what: unknown) => {
  const e = what instanceof Error ? (what.stack ?? what.message) : String(what)
  if (errors.length < 5) errors.push(hideCodes(e).slice(0, 700))
}
addEventListener('error', e => note(e.error ?? e.message))
addEventListener('unhandledrejection', e => note(e.reason))

let picture = ''
/** Keeps a small picture of the game as it is now, for a report from the menu that is about to cover it. */
export function photograph(game: Pick<Game, 'stage'>) {
  const from = game.stage.canvas,
    k = Math.min(1, 960 / Math.max(from.width, from.height)),
    to = document.createElement('canvas')
  to.width = Math.round(from.width * k)
  to.height = Math.round(from.height * k)
  game.stage.render(0) // what was drawn before is already gone
  to.getContext('2d')!.drawImage(from, 0, 0, to.width, to.height)
  to.toBlob(
    b => {
      if (!b) return
      const r = new FileReader()
      r.onload = () => (picture = String(r.result))
      r.readAsDataURL(b)
    },
    'image/jpeg',
    0.6,
  )
  return to
}

function about(game: Needs | null, island: string, text: string): Report {
  // A start that went wrong comes first, or the rest could crowd it out.
  const start = readNote()
  const c = game?.sim.character,
    { football, battle, match } = game?.sim ?? {}
  return {
    text,
    build: BUILD,
    island,
    at: c ? c.pos.toArray().map(v => Math.round(v * 10) / 10) : [],
    doing: !c
      ? 'loading'
      : football
        ? `football: ${football.field.phase} ${football.field.unit} #${football.field.snap}`
        : battle
          ? `battle: ${battle.phase}`
          : match
            ? `match: ${match.phase}`
            : c.seat
              ? 'driving'
              : carried(c)
                ? 'riding'
                : c.gliding
                  ? 'gliding'
                  : game!.building
                    ? 'building'
                    : 'walking',
    players: 1 + (game?.sim.others.size ?? 0),
    screen: `${innerWidth}x${innerHeight} at ${devicePixelRatio}${device.touch ? ', touch' : ''}`,
    browser: navigator.userAgent.slice(0, 300),
    quality: game?.stage.detail ?? '',
    fps: game ? Math.round(game.fps) : 0,
    errors: [...(start ? [start] : []), ...errors].slice(0, 5),
  }
}
/** The window for reports, wherever there is a relay to keep them. */
export function reporting(relay: string, island: string, game: () => Needs | null, thanks: () => void) {
  if (!relay) return null
  const w = new ReportWindow(BUILD, async (text, shown) => {
    const r = about(game(), island, text)
    if (shown) r.picture = shown
    await sendReport(relay, r)
    dropNote()
    thanks()
  })
  return { window: w.window, open: () => w.open(picture) }
}
