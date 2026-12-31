import { Vector3 } from 'three'
import type { Act } from './act.ts'
import { forget, think } from './ally.ts'
import { hurt, sweep, shoot, type Force } from './battle/blows.ts'
import { priceOf, siteNear, buy, workSite } from './battle/defending.ts'
import {
  newFighter,
  type BattleSpec,
  type BattlePhase,
  type Fighter,
  type Site,
  type Shot,
  type Zone,
  type BattleNews,
} from './battle/fighter.ts'
import { Entrances } from './battle/entrances.ts'
import { moveFoe } from './battle/foe-moves.ts'
import { holding, mend, shut } from './battle/holding.ts'
import { moveHero, nearestFallen } from './battle/hero-moves.ts'
import { flyShot, tendZone } from './battle/in-flight.ts'
import { camp, comeBack, gather, heal } from './battle/lineup.ts'
import { nameOf, Players } from './battle/players.ts'
import { flat, readyRay, sees, clamp } from './battle/space.ts'
import { callWave, spawn, stepWave } from './battle/waves.ts'
import { Ways } from './battle/ways.ts'
import { Character, type MoveInput } from './character.ts'
import { Contest } from './contest.ts'
import { HEROES, RAIDERS, type Hero } from './heroes.ts'
import type { FoeId } from './horde.ts'
import type { Level } from './levels.ts'
import { Nav } from './nav.ts'
import { rival } from './rival.ts'
import type { Sim } from './sim.ts'

export { HELP, TAP, idle } from './battle/fighter.ts'
export type {
  BattleNews,
  BattlePhase,
  BattleSpec,
  Deed,
  Fighter,
  Intent,
  Mind,
  Shot,
  Site,
  Zone,
} from './battle/fighter.ts'
export { facing } from './battle/space.ts'

export class Battle {
  // ---------------------------------------------------------------- what is going on
  // Everything here can be seen: whoever only watches a battle needs this, and nothing from further down, to draw it.
  readonly spec: BattleSpec & Required<Pick<BattleSpec, 'gates' | 'waves' | 'rest'>>
  /** The rules, when it is player against player. */
  readonly contest: Contest | null = null
  phase: BattlePhase = 'lobby'
  level: Level = 'medium'
  round = 0
  left = 0
  time = 0
  /** The four heroes, in the order of HEROES. In a contest, the players in the order of their forts, each a side of their own. */
  readonly heroes: Fighter[]
  readonly foes: Fighter[] = []
  readonly shots: Shot[] = []
  readonly zones: Zone[] = []
  readonly news: BattleNews[] = []
  /** What has to be kept standing. */
  readonly gate: Fighter | null = null
  readonly beacon: Fighter | null = null
  readonly sites: Site[] = []
  /** How far each ladder is up, from 0 to 1, and whether it is wanted. */
  readonly ladders: { foot: Vector3; top: Vector3; up: number; on: boolean }[] = []
  readonly names: string[]
  /** The number of whoever plays at this computer: 0, unless this is a copy of somebody else's battle. */
  me = 0
  /** A copy of a battle on another computer: only our own hero moves by itself here, and nobody can be hurt. */
  copied = false
  /** Those still to come in this wave. */
  coming: FoeId[] = []

  // ---------------------------------------------------------------- how it is worked out
  // Only for the files in battle/ and the bots, which move everybody.
  readonly sim: Sim
  readonly nav: Nav | null = null
  readonly entrances: Entrances | null = null
  /** How far everywhere is from the beacon. */
  readonly home: Float32Array | null = null
  /** Whose the machines' shots and fire are: on the heroes' side, but nobody in particular. */
  readonly maker: Fighter
  door: import('@dimforge/rapier3d-compat').Collider | null = null
  readonly things: Fighter[] = []
  /** Kinds of foe that have been seen, so that each is explained once. */
  readonly met = new Set<FoeId>()
  spawnIn = 0
  /** The first of a wave are still to come. */
  fresh = false
  /** The least health the whole horde has had left since everybody arrived, and when it last fell. */
  least = Infinity
  fell = 0
  /** When a foe was last hurt, or anybody at all while a big one is about. */
  struck = 0
  ids = 1
  private readonly still: MoveInput = { x: 0, y: 0, z: 0, jump: false, run: true }
  private readonly players: Players
  private readonly ways = new Ways(this)

  constructor(sim: Sim, spec: BattleSpec) {
    readyRay(sim.build.rapier)
    this.sim = sim
    this.spec = { gates: [], waves: 0, rest: 5, ...spec }
    if (spec.gatehouses && this.spec.gates.length) this.entrances = new Entrances(sim, this.spec.gates, spec.start)
    const cast = spec.contest ? RAIDERS.slice(0, spec.contest.homes.length) : HEROES
    this.names = cast.map((h, n) => nameOf(h.id, n))
    this.heroes = cast.map((h, n) => {
      const f = this.fighter(spec.contest ? n : 0, new Vector3(spec.start[0], 0, spec.start[1]))
      f.hero = h
      f.health = f.max = h.health
      f.mind = n * 0.03
      f.body = new Character(sim.build, new Vector3(0, -8, 0))
      return f
    })
    this.players = new Players(this)
    sim.character.joins()
    for (const f of this.heroes) f.body!.joins()
    this.maker = this.fighter(0, new Vector3())
    if (spec.contest) {
      this.nav = new Nav(sim.terrain, spec.field!)
      this.contest = new Contest(this, spec.contest)
    }
    if (this.entrances)
      this.nav = new Nav(
        sim.terrain,
        spec.field!,
        this.entrances.gates.flatMap(g => g.blocks),
      )
    if (spec.beacon)
      ({
        nav: this.nav,
        home: this.home,
        beacon: this.beacon,
        gate: this.gate,
        things: this.things,
        ladders: this.ladders,
        sites: this.sites,
      } = holding(this, spec.beacon))
    this.choose(spec.contest ? 'raider' : 'ranger')
    gather(this)
    mend(this)
  }
  fighter(side: number, at: Vector3) {
    return newFighter(this.ids++, side, at)
  }
  /** Whoever this player is, or null while they have not chosen. */
  of(player: number) {
    return this.players.of(player)
  }
  /** Takes a hero, if nobody else has. Bots play the rest. */
  choose(id: Hero['id'], player = this.me) {
    return this.players.choose(id, player)
  }
  /** Lets a player in, in place of the first bot. */
  join(player: number, name: string) {
    return this.players.join(player, name)
  }
  /** A player has gone, and a bot takes over where they stood. */
  leave(player: number) {
    this.players.leave(player)
  }
  /** What a player is called. */
  call(player: number, name: string) {
    this.players.call(player, name)
  }
  /** Changes who plays a hero: a player, or a bot for null. */
  give(f: Fighter, player: number | null) {
    this.players.give(f, player)
  }
  heal(f: Fighter) {
    heal(f)
  }
  /** Makes the way through solid while the gate stands. To the figures it is a sensor, so that heroes slip between the bars. */
  shut() {
    shut(this)
  }
  /** Which way a hero should walk to get somewhere, around walls and up stairs. */
  toward(f: Fighter, to: Vector3): [number, number] | null {
    return this.ways.toward(f, to)
  }
  /** Which way to go after a hero in the arena. Everybody after the same one shares the work of finding it. */
  after(f: Fighter, o: Fighter): [number, number] {
    return this.ways.after(f, o)
  }
  /** A gate has opened or shut, so every way has to be found again. */
  astray() {
    this.ways.astray()
  }
  /** Whether nothing solid is between a hero's eyes and somebody. */
  sees(f: Fighter, o: Fighter) {
    return sees(this, f, o)
  }
  /** Whether this is on the foes' side of a gate that still stands. */
  outside(p: Vector3) {
    return !!this.gate && p.z < this.gate.pos.z && p.y < this.gate.pos.y + 3
  }
  /** Why nobody may build now. */
  refuses(_id: number, a: Act) {
    return a.do === 'hero' || a.do === 'buy' ? '' : 'There is no building here yet'
  }
  get enemies() {
    return this.foes.length + this.coming.length
  }
  /** Begins, or begins again. */
  start() {
    if (this.phase === 'rest' || this.phase === 'wave' || this.phase === 'play') return
    if (this.phase !== 'lobby') this.end()
    if (this.contest) {
      this.contest.reset()
      this.phase = 'rest'
    }
    for (const f of this.heroes) forget(f)
    gather(this)
    mend(this)
    this.round = 0
    this.go('rest', this.sites.length ? 30 : 5)
  }
  end() {
    this.foes.length = this.shots.length = this.zones.length = 0
    this.coming = []
    this.contest?.reset()
    this.phase = 'lobby'
    gather(this)
    mend(this)
    this.round = 0
    this.go('lobby')
  }
  /** A contest is over, and this player has won it, or nobody. */
  decide(who: Fighter | null) {
    this.go(!who ? 'drawn' : who.player === this.me ? 'won' : 'lost')
  }
  /** Somebody who fell stands behind their own fort again, and cannot be hurt for a moment. */
  comeBack(f: Fighter) {
    comeBack(this, f)
  }
  /** Where somebody begins and comes back to in a contest. */
  camp(f: Fighter) {
    return camp(this, f)
  }
  go(to: BattlePhase, left = 0) {
    this.phase = to
    this.left = left
    if (to === 'lobby' || to === 'rest') this.entrances?.reset(this.round)
    if (to === 'wave') callWave(this)
    if (to === 'rest') {
      for (const f of this.heroes)
        if (f.down) {
          f.down = false
          f.help = 0
          f.health = f.max * 0.4
          this.news.push({ type: 'rise', who: f })
        }
      this.shots.length = 0
      if (this.round) for (const f of this.heroes) f.coins += 40 + Math.round(this.stage) * 5
      for (const l of this.ladders) l.on = false
    }
    this.news.push({ type: 'phase' })
  }
  /** How hard the wave is: the first of a gentle battle is 1. */
  get stage() {
    return this.steady + (this.spec.more?.[this.round - 1] ?? 0)
  }
  /** How hard it is without what `more` adds, which is how many come that no wall or tower can stop. */
  get steady() {
    return (this.spec.first ?? 1) + (this.round - 1) * (this.spec.climb ?? 1)
  }
  /** Brings in one foe. */
  spawn(id: FoeId, at?: Vector3) {
    return spawn(this, id, at)
  }
  all(): Fighter[] {
    return [...this.heroes, ...this.foes]
  }
  on(f: Fighter, k: keyof Fighter['until']) {
    return f.until[k] > this.time
  }
  alive(f: Fighter) {
    return !f.down && f.health > 0
  }
  *against(f: Fighter) {
    for (const o of this.heroes) if (o.side !== f.side && this.alive(o)) yield o
    for (const o of this.foes) if (o.side !== f.side && this.alive(o)) yield o
    for (const o of this.things) if (o.side !== f.side && this.alive(o)) yield o
  }
  /** Whether a fighter stands in a zone of this kind laid by `side`. */
  inside(p: Vector3, kind: Zone['kind'], side?: number) {
    return this.zones.find(
      z =>
        z.kind === kind &&
        (side === undefined || z.by.side === side) &&
        flat(z.at, p) < z.r &&
        Math.abs(z.at.y - p.y) < z.r,
    )
  }
  /** One hit. Everything that does damage comes through here, whoever does it to whomever. */
  hurt(o: Fighter, by: Fighter | null, amount: number, how?: Force) {
    return hurt(this, o, by, amount, how)
  }
  /** Everybody against `by` within a slice of a circle. */
  sweep(by: Fighter, reach: number, arc: number, yaw = by.yaw) {
    return sweep(this, by, reach, arc, yaw)
  }
  shoot(
    by: Fighter,
    kind: Shot['kind'],
    from: Vector3,
    to: Vector3,
    speed: number,
    damage: number,
    fall: number,
    through = false,
  ) {
    shoot(this, by, kind, from, to, speed, damage, fall, through)
  }
  /** Whoever is down close enough for this hero to help, the furthest along first. */
  fallen(f: Fighter): Fighter | null {
    return nearestFallen(this, f)
  }
  /** Coins it takes to put up, better or mend what is here, or null when there is nothing to do. */
  price(s: Site) {
    return priceOf(this, s)
  }
  /** The nearest place for a defense, if one is in reach. The cauldron is worked from under it. */
  siteBy(f: Fighter) {
    return siteNear(this, f)
  }
  /** Spends a hero's own coins. Says why not, or null. */
  buy(f: Fighter, s: Site): string | null {
    return buy(this, f, s)
  }
  step(dt: number) {
    this.time += dt
    if (this.news.length > 400) this.news.splice(0, 200) // nobody is looking
    const { heroes, foes, sim } = this
    for (const f of heroes) {
      if (f.player === null && f.body !== sim.character) {
        if (this.contest) rival(this, f, dt)
        else think(this, f, dt)
      }
      moveHero(this, f, dt)
      if (f.body !== sim.character) {
        const m = this.still
        m.x = f.intent.x
        m.z = f.intent.z
        m.jump = f.intent.jump
        f.body!.update(m, dt, sim.time)
        f.intent.jump = false
      }
    }
    for (let i = foes.length - 1; i >= 0; i--) moveFoe(this, foes[i], i, dt)
    for (let i = this.shots.length - 1; i >= 0; i--) if (!flyShot(this, this.shots[i], dt)) this.shots.splice(i, 1)
    for (const z of [...this.zones]) if (!tendZone(this, z, dt)) this.zones.splice(this.zones.indexOf(z), 1)
    for (const s of this.sites) workSite(this, s, dt)
    for (const l of this.ladders) {
      const was = l.up
      l.up = clamp(l.up + (l.on ? dt / 1.6 : -dt), 0, 1)
      if (l.up >= 1 && was < 1) this.news.push({ type: 'ladder', at: l.foot })
    }
    if (this.phase === 'rest') {
      this.left -= dt
      if (this.left <= 0) this.go(this.contest ? 'play' : 'wave')
    }
    if (this.phase === 'play') this.contest!.step(dt)
    this.entrances?.step(this, dt)
    if (this.phase === 'wave') stepWave(this, dt)
  }
}
