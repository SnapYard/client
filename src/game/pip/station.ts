import type { Vector3 } from 'three'
import { Homes } from './homes.ts'
import type { Game } from '../game.ts'
import { el } from '../../ui/dom.ts'
import { type Reunion, type Passport, type BodyPlan, stamp, yardScenes } from '../../../heart/facade.mjs'
import { line, reinsHint, mount, spareWheel, dismount, type Needs as MountNeeds } from '../companion.ts'
import { button, small, ruby, sign, alertLine, sheetPage } from './tools.ts'
import { teach, brain } from './lessons.ts'
import { shelf } from './shelf.ts'
import { Workbench } from './workbench.ts'
import './station.css'

/** What this needs of the game, with the pages it opens: homes, lessons, the shelf and the workbench. */
export type Needs = Readonly<
  Pick<Game, 'building' | 'clock' | 'eye' | 'figure' | 'parts' | 'setBuilding' | 'sim' | 'stage' | 'together' | 'yaw'>
> &
  MountNeeds

type Commands = {
  watching: boolean
  watch(seconds?: number): void
  back(): void
  toss(spare: boolean): void
  create(book: Passport): void
  placed(at: Vector3, title: string): void
  note(why: string): void
}
export class Panel {
  readonly g: Needs
  readonly book: Passport
  readonly friend: Reunion
  readonly sheet: HTMLDialogElement
  readonly commands: Commands
  bench?: Workbench
  homes?: Homes
  back: () => void
  constructor(g: Needs, book: Passport, friend: Reunion, sheet: HTMLDialogElement, commands: Commands) {
    this.g = g
    this.book = book
    this.friend = friend
    this.sheet = sheet
    this.commands = commands
    this.back = this.close
  }
  show(mode: string, child: HTMLElement, back: () => void) {
    this.back = back
    const d = this.sheet
    d.className = 'pip-sheet pip-' + mode
    d.replaceChildren(child)
    if (!d.open) d.showModal()
    const title = child.querySelector('h2')
    if (title) {
      title.tabIndex = -1
      title.title = title.textContent || ''
      title.focus({ preventScroll: true })
    }
  }
  dispose() {
    this.homes?.dispose()
    this.homes = undefined
    this.bench?.dispose()
    this.bench = undefined
    this.sheet.className = 'pip-sheet'
  }
  close = () => {
    this.dispose()
    this.sheet.close()
  }
  escape() {
    if (this.bench) this.bench.close()
    else this.back()
  }
  rebuild = (body?: BodyPlan, back = this.home) => {
    this.bench = new Workbench(this, body, () => {
      this.dispose()
      back()
    })
  }
  wear(id: string, issue: HTMLElement, wake = false) {
    const { book, friend } = this
    const changed = book.forms[book.pick].id !== id
    const error = book.select(id) || (wake && book.log.away ? friend.putAway(false) : '')
    if (error) {
      issue.textContent = error
      return
    }
    this.close()
    if (changed) this.commands.create(book)
    if (book.log.away) {
      this.commands.note(book.forms[book.pick].name + ' selected. Open the Heart to summon ' + book.who.name + '.')
    } else if (wake) {
      if (this.g.building) this.g.setBuilding(false)
      this.commands.watch(3.7)
    }
  }
  private rack(why: HTMLElement) {
    const book = this.book
    const rack = el('div', { className: 'pip-rack' })
    const first = [book.pick, ...book.forms.map((_, i) => i).filter(i => i !== book.pick)].slice(0, 3)
    if (book.forms.length <= 3) first.sort((a, b) => a - b)
    for (const i of first) {
      const b = book.forms[i]
      const option = button(b.name, () => this.wear(b.id, why), undefined, i === book.pick ? 'pip-current' : '')
      option.prepend(stamp(book, i, this.g.stage))
      option.setAttribute('aria-pressed', String(i === book.pick))
      rack.append(option)
    }
    return rack
  }
  private homeButtons() {
    const { g, book, friend: f, commands: c } = this,
      who = g.sim.character,
      s = f.status
    const called = () => f.call(who.pos, who.yaw)
    const still = f.waiting || s.nap || f.settled
    const use = (act: () => void) => () => {
      this.close()
      act()
    }
    const row = el('div', { className: 'pip-actions pip-row' })
    row.append(
      button(
        'Throw wheel',
        use(() => c.toss(false)),
        'wheel',
        'pip-call',
      ),
      button(
        'Pet ' + book.who.name,
        use(() => {
          const error = f.pat(who.pos)
          if (error) c.note(error)
          else c.watch(3.6)
        }),
        'heart',
        'pip-pat',
      ),
      button(
        'Call over',
        use(() => {
          c.back()
          called()
        }),
        'call',
      ),
      button(
        still ? 'Follow me' : 'Stay here',
        use(() => {
          c.back()
          if (still) called()
          else f.stay()
        }),
        still ? 'follow' : 'pause',
      ),
      button(
        f.roaming ? 'Follow me' : 'Free roam',
        use(() => {
          if (f.roaming) {
            c.back()
            called()
          } else {
            f.roam()
            c.watch()
          }
        }),
        f.roaming ? 'follow' : 'roam',
      ),
      button(c.watching ? 'Back to me' : 'Watch ' + book.who.name, use(c.watching ? c.back : () => c.watch()), 'eye'),
    )
    if (s.canRide)
      row.append(
        button(
          s.flies ? 'Ride & fly' : 'Ride',
          use(() => {
            const why = mount(g, f)
            if (why) c.note(why)
            else c.back()
          }),
          'ride',
          'pip-ride pip-wide',
        ),
      )
    if (spareWheel(g))
      row.append(
        button(
          'Fetch loose wheel',
          use(() => c.toss(true)),
          'wheel',
          'pip-wide',
        ),
      )
    return row
  }
  private lower(why: HTMLElement) {
    const { book, friend: f, g, commands: c } = this
    const s = f.status,
      who = g.sim.character
    const nav = el(
      'div',
      { className: 'pip-section-title' },
      button('My creatures', () => shelf(this), 'shelf', 'pip-link'),
      button('Rebuild', () => this.rebuild(book.forms[book.pick]), 'build', 'pip-rebuild'),
    )
    nav.firstElementChild?.append(sign('forward'))
    const row = el(
      'div',
      { className: 'pip-bottom' },
      button(
        'Starter homes',
        () => {
          this.homes = new Homes(this)
        },
        'castle',
        'pip-link',
      ),
    )
    const distant = f.settled && f.stowed
    // One button for a home: where Pip can live in it, Stay home stands in for the nap he would leave to follow.
    const lives = s.bed && f.canSettle
    if (!book.log.away && !f.needsSpace && !distant && !lives && !(f.settled && s.bed))
      row.append(
        button(
          s.bed ? 'Nap at home' : 'Set home',
          () => {
            const error = f.bed(who.pos, g.yaw, !s.bed)
            if (error) {
              why.textContent = error
              return
            }
            this.close()
            c.watch(28)
          },
          'den',
          'pip-link',
        ),
      )
    if (!book.log.away && !f.needsSpace && f.canSettle)
      row.append(
        button(
          'Stay home',
          () => {
            const error = f.settle()
            if (error) {
              why.textContent = error
              return
            }
            c.back()
            this.close()
            c.note(book.who.name + ' stays at home now.')
          },
          'pause',
          'pip-link',
        ),
      )
    if (!book.log.away)
      row.append(
        button(
          'Put away',
          () => {
            const error = f.putAway(true)
            if (error) {
              why.textContent = error
              return
            }
            c.back()
            this.close()
            c.note(book.who.name + ' is put away. Open the Heart to summon again.')
          },
          'away',
          'pip-link',
        ),
      )
    const section = el('section', {}, nav, this.rack(why), row)
    if (!book.log.away && !f.needsSpace && s.canRide && s.advice) section.append(el('footer', {}, s.advice))
    return section
  }
  home = () => {
    const { book, friend: f, g } = this
    const name = book.who.name,
      s = f.status
    const why = alertLine()
    const away = book.log.away
    const status = el(
      'div',
      { className: 'pip-details' },
      el('h2', { className: name.length > 10 ? 'pip-long' : '' }, name),
      el('span', {}, away ? 'Put away' : f.needsSpace ? 'Needs space' : line(s)),
    )
    const top = el('header', {}, ruby(), status)
    if (!s.riding) top.append(button('Brain', () => brain(this), 'brain', 'pip-brain-button'))
    top.append(small('Close', this.close, 'close'))
    const page: Node[] = []
    if (s.riding) {
      const off = (force = false) => {
        this.close()
        dismount(g, f, force)
      }
      page.push(button('Hop off', () => off(), 'dismount', 'pip-new pip-call'))
      if (s.wet) page.push(button('Back to shore', () => off(true), 'roam', 'pip-new'))
      page.push(el('footer', {}, reinsHint(s)))
      return this.show('main', sheetPage(top, page), this.close)
    }
    if (away) {
      const wake = () => this.wear(book.forms[book.pick].id, why, true)
      page.push(
        el('p', {}, name + ' is safe in the Heart. Your bodies and lessons are saved.'),
        button('Summon ' + name, wake, 'heart', 'pip-new pip-call'),
      )
    } else if (f.needsSpace) {
      page.push(el('p', {}, name + ' needs room to come out. Try a smaller body or walk into the open.'))
    } else if (f.settled && f.stowed) {
      const call = () => {
        this.close()
        f.call(g.sim.character.pos, g.yaw)
      }
      page.push(
        el('p', {}, name + ' stays at home until you call.'),
        button('Call over', call, 'call', 'pip-new pip-call'),
      )
    } else {
      page.push(this.homeButtons())
      const lesson = button('Teach ' + name, () => teach(this), 'teach', 'pip-advice')
      const recent = f.moments.recent[0]
      lesson.ariaLabel = 'Teach ' + name
      if (recent) {
        lesson.ariaDescription = yardScenes[recent.site].place
        lesson.append(el('small', {}, yardScenes[recent.site].place))
      }
      lesson.append(sign('forward'))
      page.push(lesson)
    }
    page.push(this.lower(why))
    this.show('main', sheetPage(top, page, [why]), this.close)
  }
}
