import type { PerspectiveCamera, Vector3 } from 'three'
import { HELP, type Battle, type Fighter } from '../core/battle.ts'
import { HEROES } from '../core/heroes.ts'
import { Blows } from './blows.ts'
import { battleResult, battleLobby, flagResult, SHADES } from './cards.ts'
import { words } from './device.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'
import { FlagHud, time } from './flag.ts'
import { resultActions, refreshLobby, signOf, type Sharing } from './lobby.ts'
import { bar, scale, Skills, type SkillTouch } from './skills.ts'

export { SHADES } from './cards.ts'
/** What is said once a wave is beaten. Only whose game it is can have the next one sooner. With fingers a button does it: on the plan of the castle, or by itself where there is nothing to buy. */
export const beaten = (owner: boolean, planned: boolean) =>
  !owner
    ? 'Wave beaten'
    : `Wave beaten. ${words('Enter to start the next one early', `Tap ${planned ? 'Start wave' : 'Start now'} to go on early`)}`
/** What is said when a friend falls. Beside them, fingers get a yellow button. */
export const fallen = (name: string) =>
  `${name} is down. ${words('Hold F', 'Hold the yellow button')} beside them to help`
/** Everything on screen that belongs to a battle: choosing a hero, your health and skills, your friends and the wave. */
export class BattleHud {
  readonly root = el('div', { className: 'battle' })
  private readonly task = el('span')
  private readonly clock = el('strong')
  private readonly symbols = { timer: icon('timer'), flag: icon('flag'), wave: icon('rogue') }
  private readonly top = el('div', { className: 'clock tray' }, this.symbols.timer, this.task, this.clock)
  private readonly holds = [
    ['Gate', bar('health')],
    ['Beacon', bar('beacon')],
  ].map(([name, b]) => {
    const g = b as ReturnType<typeof bar>
    return { root: el('div', {}, el('b', { textContent: name as string }), g.root), bar: g }
  })
  private readonly hold = el('div', { className: 'hold' }, ...this.holds.map(h => h.root))
  private readonly purse = el(
    'div',
    { className: 'coins', title: 'Coins to spend on defenses between waves' },
    el('i'),
    el('b'),
  )
  private readonly mine = new Skills()
  private readonly crew = HEROES.map((_, i) => {
    const hp = bar('health'),
      name = el('b'),
      note = el('span'),
      score = el('strong'),
      root = el('li', {}, el('div', {}, el('i', { className: 'dot' }), name, note, score), hp.root)
    root.style.setProperty('--c', SHADES[i])
    return { root, name, note, score, hp }
  })
  private readonly team = el('ol', { className: 'team' }, ...this.crew.map(c => c.root))
  private readonly boss = { name: el('b'), hp: bar('health') }
  private readonly foe = el('div', { className: 'boss' }, this.boss.name, this.boss.hp.root)
  private readonly down = el('div', { className: 'downed' }, el('b', { textContent: 'You’re down' }), el('span'))
  /** How long until somebody is back on their feet: a friend you are helping, or you. */
  private readonly lift = { left: el('b'), who: el('span'), root: el('div', { className: 'lift', role: 'status' }) }
  private readonly pick = el('div', { className: 'pick setup' })
  private readonly island: string
  private readonly observer = new ResizeObserver(() => {
    this.frame = null
  })
  private frame: { width: number; top: number; bottom: number } | null = null
  private readonly result = el('div', { className: 'matchcard tray', role: 'status' })
  private readonly red = el('div', { className: 'sting' })
  private readonly blows = new Blows()
  private readonly flag = new FlagHud({
    task: this.task,
    clock: this.clock,
    top: this.top,
    crew: this.crew,
    down: this.down,
  })
  private key = ''
  constructor(island: string) {
    this.island = island
    this.lift.root.append(el('i', {}, this.lift.left), this.lift.who)
    this.mine.root.prepend(this.purse)
    this.root.append(
      this.red,
      this.blows.tick,
      ...this.blows.sums.map(s => s.root),
      ...this.flag.marks.map(m => m.root),
      this.lift.root,
      this.top,
      this.hold,
      this.team,
      this.foe,
      this.mine.root,
      this.down,
      this.pick,
      this.result,
    )
    document.body.classList.add('battling')
  }
  /** A flash at the edges when you are hit. */
  sting(k: number) {
    this.red.animate([{ opacity: Math.min(0.9, 0.25 + k) }, { opacity: 0 }], { duration: 420, easing: 'ease-out' })
  }
  /** Shows what your own blows did. */
  landed(n: { who: Fighter; at: Vector3; amount: number; how: string }, big: boolean) {
    this.blows.landed(n, big)
  }
  /** Hands on the fingers on the skills. */
  onSkill(does: SkillTouch) {
    this.mine.touched(does)
  }
  /** Hands the four cards' clicks on. */
  onPick: (n: number) => void = () => {}
  /** Who is being helped up, and how long it will take. */
  private helping(b: Battle, me: Fighter, fight: boolean) {
    const lifted = !fight ? null : me.down ? me : b.fallen(me),
      rising = !!lifted?.help
    this.lift.root.hidden = !rising
    if (rising) {
      const { left, who, root } = this.lift,
        t = ((1 - lifted!.help) * HELP.time).toFixed(1),
        slips = !b.heroes.some(
          o => o !== lifted && !o.down && o.intent.help && o.pos.distanceTo(lifted!.pos) < HELP.reach,
        ),
        name = slips
          ? lifted === me
            ? 'They let go'
            : words('Keep holding F', 'Keep holding')
          : lifted === me
            ? 'A friend is helping you up'
            : `Helping ${b.names[b.heroes.indexOf(lifted!)]} up`
      root.style.setProperty('--k', `${(lifted!.help * 100).toFixed(1)}%`)
      root.classList.toggle('slips', slips)
      if (left.textContent !== t) left.textContent = t
      if (who.textContent !== name) who.textContent = name
    }
  }
  /** The name and health of a big foe close by. */
  private menace(b: Battle, me: Fighter, fight: boolean) {
    const big = fight
      ? (b.foes.filter(f => f.foe!.id === 'giant')[0] ??
        b.foes.filter(f => f.foe!.big && f.pos.distanceTo(me.pos) < 28).sort((p, q) => q.max - p.max)[0])
      : undefined
    this.foe.hidden = !big
    if (big) {
      const name = b.on(big, 'crack') ? `${big.foe!.name}, cracked!` : big.foe!.name
      if (this.boss.name.textContent !== name) this.boss.name.textContent = name
      scale(this.boss.hp.fill, big.health / big.max)
    }
  }
  /** The gate and the beacon, and your coins. */
  private holding(b: Battle, me: Fighter) {
    const c = String(Math.floor(me.coins))
    if (this.purse.lastChild!.textContent !== c) this.purse.lastChild!.textContent = c
    ;[b.gate, b.beacon].forEach((t, i) => {
      if (!t) return
      const k = t.health / t.max
      scale(this.holds[i].bar.fill, k)
      this.holds[i].bar.root.classList.toggle('low', k < 0.35)
      this.holds[i].root.classList.toggle('hit', b.on(t, 'hurt'))
      this.holds[i].root.classList.toggle('gone', t.down)
    })
  }
  /** Fit the live figures in the space between the heading and their names. */
  get framing() {
    if (this.frame) return this.frame
    const space = this.pick.querySelector('.lineup')?.getBoundingClientRect()
    if (!space?.height) return null
    const width = Math.min(space.width, Math.max(530, space.height * 2.55), 1440)
    this.pick.style.setProperty('--line-width', width + 'px')
    this.pick.style.setProperty('--line-height', space.height + 'px')
    this.frame = { width, top: space.top, bottom: space.bottom }
    return this.frame
  }
  /** Says what a skill does to somebody who has not used it yet. */
  advise(tip: { n: number; text: string } | null) {
    this.mine.advise(tip)
  }
  show(b: Battle, me: Fighter, camera: PerspectiveCamera, s: Sharing) {
    this.blows.rise(camera)
    const { phase } = b,
      n = b.heroes.indexOf(me),
      fight = phase === 'rest' || phase === 'wave' || phase === 'play',
      lobby = phase === 'lobby',
      over = phase === 'won' || phase === 'lost' || phase === 'drawn'
    this.pick.hidden = !lobby
    this.result.hidden = !over
    this.mine.root.hidden = this.team.hidden = this.top.hidden = !fight
    this.hold.hidden = !fight || !b.beacon
    this.purse.hidden = !b.sites.length
    this.down.hidden = !fight || !me.down
    this.helping(b, me, fight)
    this.menace(b, me, fight)
    if (fight) {
      this.key = '' // the next results are new, even if they look alike from here
      const mark = b.contest ? this.symbols.flag : phase === 'wave' ? this.symbols.wave : this.symbols.timer
      if (this.top.firstChild !== mark) this.top.firstChild!.replaceWith(mark)
      this.crew.forEach((c, i) => c.root.classList.toggle('self', i === n))
      if (b.beacon) this.holding(b, me)
      this.mine.show(b, me, n)
      if (b.contest) {
        this.crew.forEach((c, i) => {
          const f = b.heroes[i]
          if (f) scale(c.hp.fill, f.health / f.max)
        })
        this.flag.show(b, me, camera)
        return
      }
      this.crew.forEach((c, i) => {
        const f = b.heroes[i]
        scale(c.hp.fill, f.down ? f.help : f.health / f.max)
        c.root.classList.toggle('down', f.down)
        const name = f === me ? 'You' : b.names[i],
          note = f.down ? 'Down!' : f.hero!.name
        if (c.name.textContent !== name) c.name.textContent = name
        if (c.note.textContent !== note) c.note.textContent = note
      })
      const t = phase === 'rest' ? time(b.left) : `${b.enemies} left`,
        w =
          phase === 'rest'
            ? b.round
              ? b.sites.length
                ? 'Mend and build'
                : 'Catch your breath'
              : b.sites.length
                ? 'Get ready'
                : 'They’re coming'
            : `Wave ${b.round} of ${b.spec.waves}`
      if (this.clock.textContent !== t) this.clock.textContent = t
      if (this.task.textContent !== w) this.task.textContent = w
      if (me.down) {
        const s = me.help ? '' : 'A friend can help you up. If not, you’re back when the wave ends'
        if (this.down.lastChild!.textContent !== s) this.down.lastChild!.textContent = s
      }
      return
    }
    for (const m of this.flag.marks) m.root.hidden = true
    const key = [phase, n, b.level, b.round, b.names, b.heroes.map(f => f.player), signOf(s)].join()
    if (key === this.key) return
    this.key = key
    if (lobby) {
      refreshLobby(this.pick, ...battleLobby(b, me, s, this.island, i => this.onPick(i)))
      this.observer.disconnect()
      this.observer.observe(this.pick.querySelector('.lineup')!)
      this.frame = null
    }
    if (over) {
      const victory = b.contest ? b.contest.winner === me : phase === 'won'
      this.result.classList.toggle('victory', victory)
      const owner = b.names[b.heroes.findIndex(f => f.player === 0)] ?? 'the owner'
      this.result.replaceChildren(
        icon(victory ? 'trophy' : b.contest ? 'flag' : 'armor'),
        ...(b.contest ? flagResult(b, me) : battleResult(b, me)),
        resultActions(s, b.contest ? 'Play again' : 'Fight again', owner, !b.contest),
      )
    }
  }
}
