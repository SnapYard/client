import { blockedKick } from '../core/football/blocked.ts'
import { special, kickBar, kickInPlay, readout } from './football/special.ts'
import { kickOption, touchbackSpot } from '../core/football/kicking.ts'
import type { Football } from '../core/football.ts'
import {
  actionFor,
  skillFor,
  control,
  distance,
  jumpNow,
  loose,
  carriedIn,
  LENGTH,
  mayKneel,
  takenAt,
  snapLimit,
  team,
  TEAMS,
  type Field,
} from '../core/football/field.ts'
import type { Stadium } from '../render/football.ts'
import { mayBlock } from '../core/football/downfield.ts'
import { yieldFor } from '../core/football/yield.ts'
import { lying } from '../core/football/ground.ts'
import { catchCue } from '../core/football/receiver.ts'
import { pressure, shortPass } from '../core/football/passing.ts'
import { call } from '../core/football/plays.ts'
import { box, recap } from './football/box.ts'
import { replay } from './football/review.ts'
import { Fan } from './football/fan.ts'
import { Targets } from './football/targets.ts'
import { positions } from './football/positions.ts'
import { device, words } from './device.ts'
import { el, svg } from './dom.ts'
import { icon } from './icons.ts'
import { signOf, type Sharing } from './lobby.ts'
import { button, final, guide, kbd, lineup, nav } from './football/lineup.ts'
import { score, huddle, outcome, type Selection } from './football/playbook.ts'

/** Release movement to follow the route or track an incoming pass. */
export class FootballHud {
  readonly root = el('div', { className: 'gridiron', hidden: true })
  readonly restoring = el('div', { className: 'bay-restoring', hidden: true, role: 'status' }, 'Restoring the field…')
  private readonly page = el('div', { className: 'bay-page' })
  private readonly keys = nav()
  private readonly watch = button(
    'KeyV',
    'bay-btn bay-watch',
    'Replay last play',
    kbd('V'),
    svg('<path d="M12 6L3 12L12 18ZM21 6L12 12L21 18Z" fill="currentColor" stroke="none"/>'),
    el('span', {}, 'Replay'),
  )
  private readonly stick = el('span')
  private readonly pad = el('div', { className: 'bay-stick' }, this.stick)
  private readonly caption = el('span')
  private readonly burst = button(
    'ShiftLeft',
    'bay-burst',
    'Burst',
    icon('crash'),
    el('span', {}, 'Burst'),
    kbd('Shift'),
  )
  private readonly main = button('Space', 'bay-action', 'Action', this.caption, kbd('Space'))
  private readonly swap = button('Tab', 'bay-switch', 'Switch player', kbd('Tab'), 'Switch')
  private readonly away = button('KeyX', 'bay-switch', 'Throw away', kbd('X'), el('span'))
  private readonly special = button('KeyF', 'bay-skill', 'Skill', el('span'), kbd('F'))
  private readonly prompt = el('div', { className: 'bay-coach' })
  private readonly panel = el(
    'div',
    { className: 'bay-pad' },
    el('span', { className: 'bay-walk' }, kbd('WASD'), 'Move'),
    this.pad,
    this.swap,
    this.away,
    this.prompt,
    this.burst,
    this.special,
    this.main,
  )
  private readonly clock = el('div', { className: 'bay-clock' })
  private readonly targets: Targets
  private readonly fan: Fan
  private stamp = ''
  private size = ''
  private help?: HTMLDialogElement
  private helpTouch = false
  private stats?: HTMLDialogElement
  showStats(game: Football, view: Stadium) {
    this.stats?.close()
    this.stats = box(game.field, game.stats, view.film)
    this.root.append(this.stats)
    this.stats.showModal()
  }
  get helpOpen() {
    return !!this.help?.open || this.reading
  }
  get reading() {
    return !!this.stats?.open
  }
  private finger = -1
  x = 0
  y = 0
  constructor(key: (k: string) => void) {
    this.root.append(this.watch)
    this.root.append(this.page, this.keys, this.panel, this.clock, this.restoring)
    this.targets = new Targets(this.root, key)
    this.fan = new Fan(this.root, this.main, this.targets, key)
    this.root.onmousedown = e => {
      if ((e.target as Element).closest('button')) e.preventDefault()
    }
    this.page.onpointerdown = e => {
      const b = (e.target as Element).closest('button')
      if (b?.classList.contains('bay-timing') && !b.disabled) {
        e.preventDefault()
        key(b.dataset.code!)
      }
    }
    this.root.onclick = e => {
      const b = (e.target as Element).closest('button'),
        code = b?.dataset.code
      if (!code || !b) return
      if (code === 'Help' && this.help) {
        this.help.showModal()
        this.help.scrollTop = 0
      } else if (
        e.detail === 0 ||
        (!this.panel.contains(b) && !b.classList.contains('bay-target') && !b.classList.contains('bay-timing'))
      )
        key(code)
    }
    for (const b of [this.burst, this.main, this.special, this.swap, this.away])
      b.onpointerdown = e => {
        e.preventDefault()
        if (b.disabled) return
        if (b === this.main && device.touch && this.targets.ready) this.fan.start(e)
        else key(b.dataset.code!)
      }
    this.pad.onpointerdown = e => {
      if (this.finger >= 0) return
      this.finger = e.pointerId
      this.pad.setPointerCapture(this.finger)
      this.joystick(e)
    }
    this.pad.onpointermove = e => this.joystick(e)
    this.pad.onlostpointercapture =
      this.pad.onpointercancel =
      this.pad.onpointerup =
        e => {
          if (e.pointerId === this.finger) this.drop()
        }
    window.addEventListener('blur', () => {
      this.drop()
      this.fan.close()
    })
  }
  private joystick(e: PointerEvent) {
    if (e.pointerId !== this.finger) return
    const box = this.pad.getBoundingClientRect(),
      r = box.width * 0.34
    const x = e.clientX - box.x - box.width / 2,
      y = e.clientY - box.y - box.height / 2,
      d = Math.max(Math.hypot(x, y), r)
    this.x = x / d
    this.y = -y / d
    this.stick.style.transform = 'translate(' + this.x * r + 'px,' + -this.y * r + 'px)'
  }
  private drop() {
    this.finger = -1
    this.x = this.y = 0
    this.stick.style.transform = ''
  }
  hide() {
    this.size = ''
    this.root.hidden = true
    this.help?.close()
    this.stats?.close()
    this.drop()
    this.targets.ready = false
    this.fan.close()
  }
  private refresh(content: HTMLElement[]) {
    const active = document.activeElement,
      key = active instanceof HTMLElement && this.page.contains(active) ? active.dataset.code : null
    this.page.replaceChildren(...content)
    if (key)
      Array.from(this.page.querySelectorAll('button'))
        .find(b => b.dataset.code === key && !b.disabled)
        ?.focus({ preventScroll: true })
  }
  show(game: Football, s: Field, i: number, names: string[], share: Sharing, choice: Selection, view: Stadium) {
    const station = control(s, i),
      shot = view.film.current
    this.root.hidden = false
    if (!this.help || (!this.help.open && this.helpTouch !== device.touch)) {
      this.help?.remove()
      this.helpTouch = device.touch
      this.help = guide(game.spec)
      this.root.append(this.help)
    }
    const stamp = [
      device.touch,
      s.snap,
      s.phase,
      i,
      s.level,
      s.unit,
      s.lane,
      s.clock.size,
      s.clock.period,
      s.clock.notice,
      s.clock.caller,
      s.clock.running,
      ...s.clock.breaks,
      s.kick?.stage,
      s.kick?.fair,
      kickOption(s, i),
      choice.special,
      choice.unit,
      choice.own,
      choice.page,
      view.tour,
      view.shots.angle,
      signOf(share),
      ...names,
      ...s.seats.flatMap(p => [p.owner, p.trade, p.attack, p.defend, p.swap, p.change, p.ready]),
      ...s.wing,
      ...s.calls,
      ...s.points,
      station,
      shot?.moment.kind,
      shot?.moment.kind === 'Fumble' ? (shot.field.fumble?.won ?? -1) : null,
      shot?.reel?.order,
      view.film.available(s),
      view.film.upcoming,
    ].join('|')
    if (stamp !== this.stamp) {
      this.stamp = stamp
      this.root.dataset.phase = s.phase
      const play = s.phase === 'live' || s.phase === 'set'
      this.clock.hidden = !play || !!shot
      this.panel.hidden = this.clock.hidden || kickInPlay(s) || s.unit === 'kneel' || s.unit === 'spike'
      this.keys.hidden = !!(choice.unit || shot)
      this.keys.firstElementChild!.toggleAttribute('hidden', play)
      if (play || s.phase === 'lobby' || s.phase === 'dead' || shot) this.stats?.close()
      if (!play) this.drop()
      else if (this.help.open) this.help.close()
      this.watch.lastElementChild!.textContent = view.film.upcoming ? 'Replay next' : 'Replay'
      this.watch.hidden = !!(shot || choice.unit || !view.film.available(s))
      if (shot) this.refresh([replay(shot.field, shot.moment, shot.reel)])
      else if (choice.unit) this.refresh([positions(s, i, names, choice.unit)])
      else if (s.phase === 'lobby')
        this.refresh([lineup(s, i, names, share, view.tour ? view.shots.angle : -1, this.root.dataset.title!)])
      else if (s.phase === 'over') this.refresh([recap(final(s, i, names, share), s, game.stats, view.film.highlights)])
      else {
        const top = score(s, i, game.spec)
        if (s.phase === 'huddle')
          this.refresh([top, huddle(s, i, names, choice, game.newPlayers.has(s.seats[i].owner))])
        else if (s.phase === 'dead') this.refresh([top, outcome(s, game.spec, view.film.upcoming)])
        else this.refresh([top, ...(kickInPlay(s) ? [kickBar(s, i)] : [])])
      }
    }
    if (s.phase === 'huddle') {
      const label = this.page.querySelector('.bay-time span:not(.glyph)')
      label?.classList.toggle('bay-urgent', s.left <= 5)
      if (label && label.textContent !== String(Math.ceil(s.left))) label.textContent = String(Math.ceil(s.left))
    }
    if (shot) {
      const bar = this.page.querySelector<HTMLElement>('.bay-timeline i')
      if (bar) bar.style.transform = 'scaleX(' + shot.progress + ')'
    }
    if (!shot && s.phase !== 'over' && s.phase !== 'lobby') readout(this.page, s, i)
    if (!this.panel.hidden) this.controls(s, i)
    else if (!this.clock.hidden) {
      const t =
        s.phase === 'set' && s.unit === 'kneel'
          ? 'Kneel'
          : s.phase === 'set' && s.kick
            ? Math.ceil(s.left) + 's'
            : s.kick
              ? s.kick.stage === 'air'
                ? 'Kick'
                : 'Set'
              : 'Snap'
      if (this.clock.textContent !== t) this.clock.textContent = t
      this.clock.classList.toggle('rush', !!s.kick && s.phase === 'set' && s.left < 3)
    }
    const size = [
      innerWidth,
      innerHeight,
      s.phase,
      s.unit,
      s.kick?.stage,
      choice.special,
      special(s),
      choice.unit,
      choice.own,
      choice.page,
      s.seats.filter(p => p.owner >= 0).length,
      view.tour,
    ].join()
    if (this.size !== size && innerWidth >= 2 && innerHeight >= 2) {
      this.size = size
      const y = (sel: string, edge: 'top' | 'bottom', fallback: number) =>
        this.root.querySelector(sel)?.getBoundingClientRect()[edge] || fallback
      const live = s.phase === 'live' || s.phase === 'set'
      const top =
        s.phase === 'huddle' || live || s.phase === 'dead'
          ? Math.max(y('.bay-score', 'bottom', 40), y('.bay-job', 'bottom', 0)) + Math.min(35, innerHeight * 0.057)
          : 0
      const bottom = live
        ? Math.min(y('.bay-coach', 'top', innerHeight), innerHeight - 65)
        : y('.bay-seats,.bay-huddle,.bay-totals,.bay-result', 'top', innerHeight * 0.84)
      view.shots.frame = {
        top: Math.min(0.28, top / innerHeight),
        bottom: Math.max(0.47, Math.min(0.91, (bottom - 6) / innerHeight)),
      }
    }
  }
  halos(s: Field, i: number, view: Stadium) {
    this.targets.update(view.film.current ? { ...s, phase: 'dead' } : s, i, view)
    this.fan.update()
  }
  private controls(s: Field, i: number) {
    const n = control(s, i),
      p = s.players[n],
      airborne = s.players[s.carrier].move === 'layout' && !s.flight && !s.hold,
      low = n === s.carrier && (lying(s) || airborne),
      main = !low ? actionFor(s, n) : s.players[n].move === 'slide' ? 'Slide' : 'Get up',
      ready = s.phase === 'set',
      skill = skillFor(s, n),
      caption = main === 'Throw' ? words('Throw ' + call(s).primary, main) : main
    const free = loose(s)
    this.swap.hidden = !free && team(n) === team(s.carrier)
    this.special.hidden = (!skill && !free) || low
    const over = yieldFor(s, n),
      name = this.away.querySelector('span')!
    this.away.hidden = !over
    // The knee has one button, and it is that one.
    this.main.hidden = main === 'Take a knee'
    this.away.disabled = ready
    if (over && name.textContent !== over) {
      name.textContent = over
      this.away.ariaLabel = this.away.title = over
    }
    const sub = this.special.querySelector('span')!
    if (sub.textContent !== skill) {
      sub.textContent = skill
      this.special.ariaLabel = this.special.title = skill
    }
    this.special.setAttribute('aria-pressed', String(skill === 'Lob' && s.lob))
    const wrap = main === 'Push' || main === 'Finish'
    const held = s.hold
    const drive =
      held &&
      wrap &&
      held.age < held.span - 0.1 &&
      (main === 'Push' ? held.kind !== 'hit' && held.kind !== 'sack' && !held.drive : !held.finish)
    this.main.disabled =
      !this.fan.open &&
      (ready ||
        (main === 'Block' && !mayBlock(s, n)) ||
        (low
          ? p.move !== 'grounded'
          : wrap
            ? !drive
            : p.cool > 0 || p.move === 'down' || p.move === 'spin' || p.move === 'pancake' || p.move === 'toes'))
    this.special.disabled = this.main.disabled
    this.burst.disabled = wrap || low || ready || p.rest > 0 || p.move === 'engaged' || p.move === 'down'
    if (this.caption.textContent !== caption) {
      this.caption.textContent = caption
      this.main.ariaLabel = main
      this.main.title = main
    }
    const tag = this.burst.querySelector('span:not(.glyph)')!,
      timer = p.rest > 0 ? Math.ceil(p.rest) + 's' : 'Burst'
    if (tag.textContent !== timer) tag.textContent = timer
    const clock = ready ? 'Set' : s.kick ? 'Run' : !s.left ? 'Run' : s.left > 14.47 ? 'Snap!' : Math.ceil(s.left) + 's'
    if (this.clock.textContent !== clock) this.clock.textContent = clock
    this.clock.classList.toggle('rush', s.left < 4 && !ready)
    const rush = main === 'Throw' && !ready && pressure(s) > 0.07
    this.prompt.classList.toggle('bay-pressure', rush || !!free)
    const cue = catchCue(s, n)
    const leap = !!drive || (main === 'Jump' ? cue === 'Jump' : jumpNow(s, n))
    const dive = cue === 'Dive'
    const f = s.flight
    const routine = main === 'Jump' && f && !f.high && !f.tip && !cue && distance(f.from, f.to) <= shortPass
    this.panel.classList.toggle('bay-automatic', !!routine || !!free)
    this.panel.classList.toggle('bay-catching', main === 'Jump')
    this.prompt.classList.toggle('bay-leap', leap || dive)
    this.special.classList.toggle('bay-leap', dive)
    this.main.classList.toggle('bay-leap', leap)
    const tip = wrap
      ? drive
        ? main === 'Push'
          ? 'Push for extra yards!'
          : 'Finish the tackle!'
        : 'Wrapped up'
      : s.picked
        ? team(n) === team(s.carrier)
          ? main === 'Take a knee'
            ? kneeTip(s) + ' or run ↓'
            : carriedIn(s)
              ? carriedTip(s) + ' or run ↓'
              : 'Return it ↓'
          : 'Stop the return ↓'
        : s.flight
          ? flightTip(s, n, main, leap, dive)
          : rush
            ? 'Pressure! Throw now'
            : main === 'Throw'
              ? s.lob
                ? 'Lob on · Choose a target'
                : words('Pass to a number · 1–5', 'Slide 1–5 · Tap throws away')
              : main === 'Keep'
                ? 'Auto handoff · Keep to run'
                : main === 'Juke'
                  ? 'Hit the open lane ↑'
                  : main === 'Call pass'
                    ? p.ask > 0
                      ? 'Pass requested'
                      : 'Get open · Call for it'
                    : main === 'Tackle'
                      ? skill === 'Swim'
                        ? 'Beat the block with Swim'
                        : skill === 'Press'
                          ? 'Jam within five yards'
                          : skill === 'Fill gap'
                            ? 'Read the run'
                            : skill === 'Break'
                              ? 'Break on the receiver'
                              : 'Get close or dive'
                      : main === 'Shed'
                        ? 'Push through or swim around'
                        : main === 'Drive'
                          ? 'Push the defender back'
                          : main === 'Take a knee'
                            ? kneeTip(s) + ' or run ↑'
                            : 'Open a lane'
    let message = tip
    if (lying(s) || airborne) message = lyingTip(s, n)
    else if (free) message = blockedKick(s) ? 'Blocked! Get the ball' : 'Fumble! Get the ball'
    else if (
      s.fumble &&
      s.fumble.won >= 0 &&
      s.moment &&
      !wrap &&
      snapLimit(s) - s.left - s.moment.at - s.fumble.age < 1.2
    )
      message = TEAMS[team(s.carrier)] + ' recover ' + (s.picked ? '↓' : '↑')
    if (this.prompt.textContent !== message) this.prompt.textContent = message
  }
}

/** In a quick game every drive starts from the same yard, and after a try there is a kickoff. */
const kneeTip = (s: Field) => (s.clock.size && s.unit !== 'two' ? 'Knee for the ' + touchbackSpot(s) : 'Take a knee')

/** Momentum took him in there, and the ball is his side's where he got it. */
const carriedTip = (s: Field) =>
  'Go down for the ' + Math.max(1, Math.floor(s.picked ? LENGTH - takenAt(s)! : takenAt(s)!))

/** Nobody has touched the runner yet, and he is on the ground. */
function lyingTip(s: Field, n: number) {
  const c = s.players[s.carrier]
  if (n === s.carrier)
    return c.move === 'grounded'
      ? mayKneel(s)
        ? kneeTip(s) + ' or get up'
        : 'Untouched! Move to get up'
      : c.move === 'rise'
        ? 'Getting up'
        : c.move === 'layout'
          ? 'Diving'
          : 'Sliding'
  if (team(n) === team(s.carrier)) return 'Open a lane'
  return c.move === 'slide' ? 'The runner gave up' : 'Touch the runner!'
}

function flightTip(s: Field, n: number, main: string, leap: boolean, dive: boolean) {
  const f = s.flight!,
    p = s.players[n]
  if (f.away && team(n) === team(s.carrier)) return 'Thrown away'
  if (p.move === 'setDive') return 'Dive set'
  if (p.move === 'setJump') return 'Going up'
  if (p.move === 'layout') return 'Diving'
  if (p.move === 'jump' || p.move === 'swat') return 'In the air'
  if (dive) return 'Dive now!'
  if (main === 'Jump') {
    if (leap) return f.high ? 'Jump now!' : 'Jump helps in traffic'
    return f.high ? 'Jump on green' : 'Catch is automatic'
  }
  if (main === 'Intercept') return leap ? 'Pick or swat!' : 'Break on the ball'
  return mayBlock(s, n) ? 'Lead the block' : 'Block once the ball is caught'
}
