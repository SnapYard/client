import { isKick, lengths, packages } from '../core/football/match.ts'
import { meters, receiving } from '../core/football/kicking.ts'
import { canHurry, timeOutAllowed } from '../core/football/clock.ts'
import type { Request } from '../core/football.ts'
import {
  BOTS,
  loose,
  slot,
  side,
  team,
  shared,
  ownerSeat,
  control,
  throwing,
  solo,
  captain,
  job,
} from '../core/football/field.ts'
import { openPage, preview } from '../core/football/view.ts'
import { teamChoices, special } from '../ui/football/special.ts'
import { selection, type Selection } from '../ui/football/playbook.ts'
import { LEVELS } from '../core/levels.ts'
import type { Assets } from '../render/assets.ts'
import { ANGLES } from '../render/football/camera.ts'
import { Stadium } from '../render/football.ts'
import { FootballHud } from '../ui/football.ts'
import type { Game } from './game.ts'
import { page, visit, sound, ui, wardrobe } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'clock'
    | 'endMatch'
    | 'escape'
    | 'eye'
    | 'figure'
    | 'inLobby'
    | 'input'
    | 'pause'
    | 'playing'
    | 'sim'
    | 'stage'
    | 'together'
    | 'world'
  >
>

export class FootballGame {
  private readonly game: Needs
  readonly view: Stadium
  private readonly hud = new FootballHud(code => this.key(code))
  private next = 0
  private last = ''
  private lastSnap = -1
  private readonly choice: Selection = { page: 0, own: false, unit: null }
  private lastSeat = ''
  /** The page of own assignments last used on defense and on offense. */
  private readonly ownPage = [0, 0]
  constructor(g: Needs, a: Assets) {
    this.game = g
    this.view = new Stadium(a, g.sim, g.stage)
    g.figure.root.visible = false
    g.figure.rest_()
    document.body.classList.add('at-stadium')
    this.hud.root.dataset.title = g.sim.terrain.island.name
    ui.add(this.hud.root)
  }
  get ball() {
    return this.game.sim.football!
  }
  private get me() {
    return slot(this.ball.field, this.game.together.myId)
  }
  private send(request: Request) {
    this.game.together.do({ do: 'football', request })
  }
  private book(code: string, digit: number, enter: boolean, i: number) {
    const s = this.ball.field,
      t = side(i),
      snap = s.snap,
      c = this.choice
    const { groups, lead, own, locked, n, off } = selection(s, i, c)
    if (lead && off && digit >= 0 && (special(s) || c.special)) {
      const unit = teamChoices(s)[digit]
      if (unit) code = 'Team' + unit
    }
    if (code === 'KeyK' && lead && off && s.unit === 'two') code = 'Teampoint'
    if (code === 'KeyK' && lead && off && s.clock.size && s.unit === 'regular') {
      c.special = !c.special
      c.own = false
      return sound.tick()
    }
    if (code.startsWith('Team')) {
      const unit = packages.find(x => x === code.slice(4))
      c.special = false
      if (unit && unit !== s.unit) this.send({ do: 'team', snap, unit })
      if (unit) sound.tick()
      return
    }
    if (c.special && s.unit === 'regular') {
      if (code === 'Space' || enter) c.special = false
      return
    }
    if (receiving(s) && !off && lead) {
      const lane = code.startsWith('Lane') ? Number(code.slice(4)) : digit
      if (lane >= 0 && lane <= (s.unit === 'punt' ? 3 : 2)) {
        this.send({ do: 'return', snap, lane: lane - 1 })
        sound.tick()
        return
      }
    }
    if (code === 'KeyB' && lead && !locked && (!off || n !== 0)) {
      c.own = !own
      c.page = openPage(s, i, this.ownPage[+off], c.own)
    } else if (enter || code === 'Space') this.send({ do: 'lock', snap })
    else if (code === 'KeyT' && this.ball.newPlayers.has(this.game.together.myId)) {
      const seat = s.seats.findIndex((p, j) => side(j) !== t && p.owner < 0)
      if (seat >= 0) this.send({ do: 'position', seat })
    } else if (code === 'KeyF' && lead) this.send({ do: 'call', snap, play: s.calls[t], flip: true })
    else if (own && locked) return
    else if ((code === 'PickRun' || code === 'PickPass' || code === 'KeyX') && !own && off) {
      const run = code === 'KeyX' ? c.page < 4 : code === 'PickRun'
      const now = s.calls[t]
      const target = now >= 16 === run ? now : run ? 16 : 0
      c.page = Math.floor(target / 4)
      if (target !== now) this.send({ do: 'call', snap, play: target })
    } else if (code === 'KeyQ' || code === 'KeyE') {
      const from = off && !own && c.page >= 4 ? 4 : 0
      const count = off && !own ? (from ? 2 : 4) : groups.length
      c.page = from + ((c.page - from + count + (code === 'KeyQ' ? -1 : 1)) % count)
    } else if (/^Page[0-5]$/.test(code) && +code[4] < groups.length) c.page = +code[4]
    else if (digit >= 0 && digit < 4) {
      const play = c.page * 4 + digit
      if (own) this.send({ do: 'adjust', snap, choice: play })
      else this.send({ do: 'call', snap, play })
    } else return
    if (own && code !== 'KeyB') this.ownPage[+off] = c.page
    sound.tick()
  }
  private position(code: string, i: number, enter: boolean) {
    const s = this.ball.field,
      c = this.choice,
      t = side(i),
      lobby = s.phase === 'lobby'
    if (!lobby && s.phase !== 'huddle') return false
    if (!c.unit) {
      if (code !== 'KeyR' || this.view.tour) return false
      c.unit = lobby
        ? s.seats[i ^ 1].swap === 0
          ? 'attack'
          : solo(s, i) || s.seats[i ^ 1].swap === 1
            ? 'defend'
            : 'attack'
        : t === s.offense
          ? 'attack'
          : 'defend'
    } else if (code === 'Escape' || code === 'KeyR' || enter) c.unit = null
    else if (lobby && (code === 'UnitOffense' || code === 'UnitDefense'))
      c.unit = code === 'UnitOffense' ? 'attack' : 'defend'
    else if (/^Role([0-9]|10)$/.test(code))
      this.send({ do: 'role', role: Number(code.slice(4)), unit: c.unit, snap: s.snap })
    else return true
    sound.tick()
    return true
  }
  get canSwitch() {
    const s = this.ball.field,
      i = this.me
    if (i < 0 || this.view.film.current || this.view.film.manual || this.choice.unit || this.hud.helpOpen) return false
    if (isKick(s.unit) && s.kick?.stage !== 'return') return false
    if (s.phase === 'huddle') return s.offense !== side(i)
    return (s.phase === 'live' || s.phase === 'set') && (!!loose(s) || team(s.carrier) !== side(i))
  }
  key(code: string) {
    const g = this.game,
      s = this.ball.field,
      i = this.me,
      { snap } = s
    if (!g.playing || i < 0) return
    const enter = code === 'Enter' || code === 'NumpadEnter'
    const film = this.view.film
    if (!this.choice.unit && !this.hud.helpOpen) {
      if (code === 'KeyY' && timeOutAllowed(s, i)) {
        film.dismiss()
        this.send({ do: 'timeout', snap })
        return
      }
      if (code === 'KeyH' && canHurry(s, i)) {
        film.dismiss()
        this.send({ do: 'hurry', snap })
        return
      }
    }
    if (film.playingReel) {
      const index = Number(/^Digit([1-5])$/.exec(code)?.[1])
      if (index && index <= film.highlights && film.current?.reel) film.next(index - film.current.reel.order)
      else if (code === 'ArrowRight' || enter) film.next(1)
      else if (code === 'ArrowLeft') film.next(-1)
      else if (code === 'KeyJ' || code === 'Escape' || code === 'KeyV') film.dismiss()
      return
    }
    if (!film.current && !film.manual && !this.choice.unit && !this.hud.helpOpen) {
      if (code === 'KeyJ' && s.phase === 'over') return film.showHighlights(s)
      if (code === 'KeyG' && (s.phase === 'huddle' || s.phase === 'over' || s.phase === 'dead'))
        return this.hud.showStats(this.ball, this.view)
    }
    if (film.current || film.manual) {
      if (enter || code === 'Escape' || code === 'KeyV') {
        const manual = film.manual
        film.dismiss()
        if (enter && !manual && s.phase === 'dead' && !shared(s) && !visit) this.send({ do: 'huddle', snap })
      }
      return
    }
    if (code === 'KeyV' && film.available(s) && !this.choice.unit) {
      film.watch(s)
      return
    }
    if ((code === 'Tab' || code === 'NextDefender') && this.canSwitch) {
      this.send({ do: 'switch', snap })
      return
    }
    if (this.choice.special && s.phase === 'huddle' && code === 'Escape') {
      this.choice.special = false
      return
    }
    if (this.position(code, i, enter)) return
    if (code === 'Escape') return g.escape()
    if (code === 'Home' && g.inLobby) return g.pause('home')
    const digit = /^Digit[1-5]$/.test(code) ? Number(code[5]) - 1 : -1
    if (s.phase === 'lobby' || s.phase === 'over') {
      if (g.together.shareKey(code)) return
      if (enter && !visit) this.send({ do: 'kickoff' })
      else if (s.phase === 'lobby') {
        if (code === 'KeyM' && !visit)
          this.send({
            do: 'format',
            seconds: lengths[(lengths.indexOf(s.clock.size) + lengths.length - 1) % lengths.length],
          })
        else if (code === 'KeyV') {
          this.view.shots.angle = 0
          this.view.tour = !this.view.tour
        } else if (this.view.tour && (code === 'ArrowLeft' || code === 'ArrowRight')) {
          const { shots } = this.view
          shots.angle = (shots.angle + ANGLES.length + (code === 'ArrowLeft' ? -1 : 1)) % ANGLES.length
        } else if (digit !== -1 && digit < 4) this.send({ do: 'position', seat: digit })
        else if (!visit && (code === 'KeyQ' || code === 'KeyE'))
          this.send({ do: 'difficulty', level: LEVELS[(LEVELS.indexOf(s.level) + (code === 'KeyQ' ? 2 : 1)) % 3] })
        else return
      } else if (code === 'KeyH' && !visit) g.endMatch()
      else return
      sound.tick()
      return
    }
    if (s.phase === 'set' && meters(s) && s.kick && captain(s, s.offense) === i) {
      if (code === 'ArrowLeft' || code === 'KeyA') this.send({ do: 'aim', by: -1, snap })
      else if (code === 'ArrowRight' || code === 'KeyD') this.send({ do: 'aim', by: 1, snap })
      else if (code === 'Space' || enter) {
        this.send({ do: 'kick', snap, phase: s.kick.stage === 'power' ? 'power' : 'accuracy', elapsed: s.kick.elapsed })
        sound.tick()
      }
      return
    }
    if (s.phase === 'huddle') this.book(code, digit, enter, i)
    else if (s.phase === 'live') {
      if (digit >= 0 && throwing(s, control(s, i)) && !s.exchange) this.send({ do: 'pass', snap, target: digit + 1 })
      else if (code === 'KeyX') this.send({ do: 'action', snap, button: 'yield' })
      else if (code === 'KeyF' || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')
        this.send({ do: 'action', snap, button: code === 'KeyF' ? 'skill' : code === 'Space' ? 'main' : 'burst' })
    } else if (s.phase === 'dead' && enter && !visit && !shared(s)) this.send({ do: 'huddle', snap })
  }
  pause() {
    this.choice.unit = null
    this.hud.hide()
    sound.football(null)
    this.last = ''
    this.next = 0
  }
  private steer(dt: number) {
    const s = this.ball.field
    if (s.phase !== 'live' && s.phase !== 'set') return
    if (s.kick && s.kick.stage !== 'return') return
    const { keys } = this.game.input,
      down = (a: string, b: string) => +(keys.has(a) || keys.has(b))
    const x = this.hud.x || down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
      y = this.hud.y || down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown')
    this.next -= dt
    const now = x + ',' + y
    if (this.next > 0.073 || (this.last === now && (this.next > 0 || (!x && !y)))) return
    this.send({ do: 'steer', snap: s.snap, x, y })
    this.last = now
    this.next = 0.138
  }
  draw(dt: number) {
    const g = this.game,
      t = g.together,
      i = this.me
    if (i < 0) return
    const s = preview(this.ball.field, side(i))
    const names = s.seats.map((p, j) => {
      const local = p.owner === t.myId
      const other = t.guest?.people.get(p.owner) ?? t.host?.guests.get(p.owner)?.who
      return p.owner < 0
        ? BOTS[j]
        : local
          ? visit?.name || page.name || 'You'
          : other?.name || 'Player ' + (p.owner + 1)
    })
    for (const [n, shirt] of this.view.shirts.players.entries()) {
      const pos = ownerSeat(s, n)
      if (pos < 0) {
        shirt.dress(undefined)
        continue
      }
      const id = s.seats[pos].owner
      shirt.dress(id === t.myId ? wardrobe.look : (t.guest?.people.get(id) ?? t.host?.guests.get(id)?.who)?.look)
    }
    if (this.lastSnap !== s.snap) {
      this.choice.unit = null
      this.choice.special = false
      this.view.tour = false
      this.lastSnap = s.snap
      this.last = ''
      this.next = 0
    }
    const ident = [s.snap, s.unit, i, job(s, i), captain(s, side(i)), s.phase].join('|')
    if (this.lastSeat !== ident) {
      this.choice.own = false
      this.choice.page = openPage(s, i, this.ownPage[+(side(i) === s.offense)])
      this.lastSeat = ident
      if (s.phase !== 'lobby' && s.phase !== 'huddle') this.choice.unit = null
    }
    this.view.prepare(s, dt)
    if (g.playing) this.hud.show(this.ball, s, i, names, t.sharing, this.choice, this.view)
    this.hud.restoring.toggleAttribute('hidden', !g.stage.interrupted)
    if (g.stage.interrupted) return
    sound.football(g.playing ? s : null, i, this.view.tour, this.ball.spec.drives, this.view.film.current ?? undefined)
    this.view.update(s, i, dt)
    if (g.playing) this.hud.halos(s, i, this.view)
    g.eye.copy(g.stage.camera.position)
    g.world.update(g.clock, dt, g.stage.camera, !this.view.tour)
    g.stage.render(dt)
  }
  frame(dt: number) {
    const g = this.game
    if (g.playing && g.stage.interrupted) g.stage.recover()
    const waiting = g.stage.interrupted && !g.together.shared
    if (g.playing && !waiting) this.steer(dt)
    if (g.together.shared || (g.playing && !waiting && !this.view.film.manual && !this.hud.helpOpen))
      g.together.advance(dt)
    if (g.playing && !ui.menuOpen) this.draw(waiting ? 0 : dt)
  }
}
