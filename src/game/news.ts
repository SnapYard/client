import * as THREE from 'three'
import type { BattleNews, Fighter } from '../core/battle.ts'
import type { ArenaCue } from '../audio/arena.ts'
import { nearby, type Cue } from '../audio/forts.ts'
import { hintOf } from '../core/horde.ts'
import { beaten, fallen } from '../ui/battle.ts'
import type { Game } from './game.ts'
import { fray, music, sound, tags, ui } from './page.ts'
import { learn } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<Game, 'clock' | 'dust' | 'effects' | 'fighting' | 'playing' | 'sim' | 'stage' | 'target' | 'together' | 'war'>
> &
  Pick<Game, 'pitch' | 'yaw'>

const _v3 = new THREE.Vector3(),
  _v4 = new THREE.Vector3(),
  _puffDark = new THREE.Color(0x4b4560),
  _flare = new THREE.Color(0xff8a2a),
  _puffGray = new THREE.Color(0xe9e4d6)

/** What has happened in the battle since the last frame, as sound, light and words. */
export class News {
  readonly game: Needs
  private told = 0
  private readonly heard = new Map<string, number>()
  /** Which of the arena's gates were already on their way up. */
  private readonly rising = new Set<number>()

  constructor(game: Needs) {
    this.game = game
  }

  /** Everything that has happened in the battle since the last frame, as sound and light. */
  update(dt: number) {
    const b = this.game.sim.battle,
      me = this.game.fighting.me
    if (!b || !me || !fray || !this.game.war) return
    b.entrances?.gates.forEach((g, i) => {
      if (!g.open) this.rising.delete(i)
      else if (!this.rising.has(i)) {
        this.rising.add(i)
        sound.own('gate', 0.4 + 0.6 * this.near(g.position))
      }
    })
    for (const n of b.news.splice(0)) {
      if (n.type === 'phase') {
        this.onPhase()
      } else if (n.type === 'flag') {
        this.onFlag(n)
      } else if (n.type === 'back') {
        this.game.effects.sparks(_v3.copy(n.who.pos).setY(n.who.pos.y + 1), 20)
        if (n.who === me) {
          if (b.contest) sound.forts?.play('respawn')
          else if (!sound.own('rise')) sound.bell(2)
          this.game.yaw = me.yaw
          this.game.pitch = -0.08
        }
      } else if (n.type === 'swing') {
        if (n.who.hero) {
          this.game.war!.slash(n.who)
          if (b.contest) this.arena((n.who.deed?.n ?? 0) >= 2 ? 'heavy' : 'swing', n.who.pos, n.who === me)
          else if (this.may(`s${n.who.id}`, 0.05)) this.swung(n.who, n.who === me ? 1 : this.near(n.who.pos) * 0.4)
        } else if (n.who.foe!.big && this.may('big', 0.2)) this.swung(n.who, this.near(n.who.pos))
      } else if (n.type === 'shoot') {
        const v = n.who === me ? 1 : this.near(n.who.pos) * 0.35
        if (this.may(`f${n.who === me}`, 0.06)) {
          const magic = n.who.hero?.id === 'wizard' || n.who.foe?.ward,
            cue = n.who.foe ? (magic ? 'hex' : 'dart') : magic ? 'bolt' : 'bow'
          if (sound.own(n.who === b.maker ? 'ballista' : cue, n.who === b.maker ? this.near(n.who.pos) : v)) continue
          if (magic) sound.bolt(v)
          else sound.twang(v)
        }
      } else if (n.type === 'draw') {
        if (n.who === me) sound.own('draw')
      } else if (n.type === 'dodge') {
        if (b.contest) this.arena('dodge', n.who.pos, n.who === me)
        else if (n.who === me && !sound.own('dodge')) sound.swing(false, 0.8)
        this.game.effects.puff(n.who.pos, 6, 1.2, this.game.dust, 0.35, 0.6)
      } else if (n.type === 'hit') {
        this.onHit(n)
      } else if (n.type === 'crack') {
        this.game.effects.sparks(_v3.copy(n.who.pos).setY(n.who.pos.y + n.who.tall * 0.6), 40)
        this.game.effects.puff(n.who.pos, 24, 3, _puffGray, 1, 3)
        if (!sound.own('crack', this.near(n.who.pos))) sound.crack()
        if (n.who.foe!.stone) ui.toast(`The ${n.who.foe!.name.toLowerCase()} is cracked. Hit it now!`)
      } else if (n.type === 'fresh') {
        const hint = hintOf(n.who.foe!, !!b.gate)
        if (hint) ui.toast(hint)
      } else if (n.type === 'built') {
        this.game.war!.castle?.built(n.site, this.game.effects)
        const v = n.who === me ? 1 : this.near(n.site.pos) * 0.6
        if (sound.own('built', v)) continue
        if (n.who === me) sound.bell(3)
        else if (v > 0.12) sound.tick()
      } else if (n.type === 'ladder') {
        if (!sound.own('ladder', this.near(n.at))) sound.thud(0.8, this.near(n.at))
        if (this.may('ladders', 60)) ui.toast('Ladders! They’re coming over the wall')
      } else if (n.type === 'fall' && n.who.thing) {
        if (n.who.thing === 'gate') {
          this.game.war!.castle?.smash(this.game.effects)
          if (!sound.own('gateDown')) {
            sound.crack()
            sound.boom(1)
          }
          ui.toast('The gate is down! Hold the courtyard')
        }
      } else if (n.type === 'fall') {
        this.onFall(n)
      } else if (n.type === 'rise') {
        if (!sound.own('rise')) sound.bell(2)
        this.game.effects.sparks(_v3.copy(n.who.pos).setY(n.who.pos.y + 1), 24)
      } else if (n.type === 'skill') {
        this.onSkill(n)
      } else if (n.type === 'boom') {
        this.onBoom(n)
      }
    }
    if (this.game.fighting.on && !b.contest && me.pos.y < 0.3) {
      this.game.sim.character.teleport(
        new THREE.Vector3(b.spec.start[0], this.game.sim.terrain.heightAt(...b.spec.start) + 0.1, b.spec.start[1]),
      )
    }
    if (b.contest)
      b.heroes.forEach((f, n) => {
        if (f !== me) tags.health(200 + n, f.health / f.max)
      })
    fray.show(b, me, this.game.stage.camera, this.game.together.sharing)
    const { who, seen } = this.game.target
    this.game.war!.target = seen && this.game.playing ? who : null
    fray.advise(this.game.fighting.advice)
    this.game.war!.update(
      this.game.playing || this.game.together.shared ? dt : 0,
      this.game.effects,
      this.game.stage.camera,
    )
  }
  /** A weapon through the air. */
  private swung(who: Fighter, v: number) {
    const heavy = !!who.deed?.blow?.heavy,
      id = who.hero?.id,
      cue = who.foe ? 'club' : id === 'rogue' ? 'dagger' : id !== 'berserker' ? 'sword' : heavy ? 'axeHeavy' : 'axe'
    if (!sound.own(cue, v)) sound.swing(heavy || !!who.foe, v)
  }
  /** How loud something there should be, from 0 to 1. */
  private arena(cue: Cue, p: THREE.Vector3, personal: boolean) {
    if (personal) {
      sound.forts?.play(cue)
      return
    }
    const { pos } = this.game.fighting.me!
    const { gain, pan } = nearby(p.x - pos.x, p.y - pos.y, p.z - pos.z, this.game.yaw)
    sound.forts?.play(cue, gain, pan, true)
  }
  private near(p: THREE.Vector3) {
    return Math.max(0, 1 - p.distanceTo(this.game.fighting.me!.pos) / 38)
  }
  /** The same sound many times at once is only louder, so each kind has to wait its turn. */
  private may(k: string, gap: number) {
    const t = this.heard.get(k) ?? -9
    if (this.game.clock - t < gap) return false
    this.heard.set(k, this.game.clock)
    return true
  }
  /** Another part of the battle begins. */
  private onPhase() {
    const b = this.game.sim.battle!
    if (b.phase === 'wave' || b.phase === 'play') music?.turn('hold-the-wall')
    else if (b.phase !== 'lost') music?.turn('the-last-beacon')
    if (b.phase === 'wave') {
      if (!sound.own('horn')) sound.horn()
      ui.toast(b.round === b.spec.waves ? 'The last wave!' : `Wave ${b.round}`)
    }
    if (b.phase === 'play') {
      sound.forts?.play('start')
      ui.toast(b.contest!.sudden ? 'Tied! First to lead wins' : 'Go!')
    }
    if (b.phase === 'rest') {
      this.game.yaw = b.round ? this.game.yaw : 0
      if (b.round) {
        if (!sound.own('beaten')) sound.chord(true)
        ui.toast(beaten(!this.game.together.guest, !!b.sites.length))
      }
    }
    if (b.phase === 'won' || b.phase === 'lost') {
      if (b.contest) sound.forts?.play(b.phase === 'won' ? 'win' : 'loss')
      else if (!sound.own(b.phase)) sound.chord(b.phase === 'won')
    }
    const anew = b.phase === 'rest' && !b.round
    if (anew || b.phase === 'lobby' || b.phase === 'won' || b.phase === 'lost' || b.phase === 'drawn') ui.hush()
    ui.matchOn(this.game.fighting.on)
  }
  /** The flag was taken, dropped, brought back or scored. */
  private onFlag(n: Extract<BattleNews, { type: 'flag' }>) {
    const b = this.game.sim.battle!,
      me = this.game.fighting.me!
    const mine = n.who === me,
      name = n.who ? b.names[n.who.side] : ''
    this.game.effects.sparks(_v3.copy(n.at).setY(n.at.y + 1.6), n.what === 'scored' ? 60 : 24)
    if (n.what === 'taken') {
      sound.forts?.play(mine ? 'taken' : 'stolen')
      ui.toast(mine ? 'You have the flag! Take it to your fort' : `${name} has the flag. Stop them!`)
    }
    if (n.what === 'dropped') {
      sound.forts?.play('dropped', mine ? 1 : 0.62)
      ui.toast(mine ? 'You dropped the flag' : `${name} dropped the flag`)
    }
    if (n.what === 'returned') ui.toast('The flag is back in the middle')
    if (n.what === 'returned' || n.what === 'fresh') sound.forts?.play('fresh')
    if (n.what === 'fresh') {
      ui.toast('A new flag is in the middle')
    }
    if (n.what === 'scored') {
      sound.forts?.play(mine ? 'scored' : 'conceded')
      ui.toast(mine ? 'You brought the flag home!' : `${name} brought the flag home`)
      if (mine)
        for (let i = 0; i < 40; i++) {
          const a = i * 0.157
          this.game.effects.mote(
            _v4.set(n.at.x + Math.cos(a) * 1.7, n.at.y + 0.2, n.at.z + Math.sin(a) * 1.7),
            _v3.set(Math.cos(a) * 1.5, 3 + Math.random() * 5, Math.sin(a) * 1.5),
            _flare,
            0.14,
            1,
          )
        }
    }
  }
  /** Somebody was hit, or their guard took it. */
  private onHit(n: Extract<BattleNews, { type: 'hit' }>) {
    const me = this.game.fighting.me!
    const v = this.near(n.at),
      mine = n.by === me,
      big = n.amount > 28
    if (mine && n.who !== me)
      fray!.landed(
        n,
        n.how === 'critical' ||
          (n.how === 'hit' && ((me.deed?.do === 'swing' && me.deed.n! >= me.hero!.blows.length - 1) || n.amount > 45)),
      )
    const contest = this.game.sim.battle!.contest
    if (n.how === 'hit' || n.how === 'critical') {
      this.game.effects.sparks(n.at, n.how === 'critical' ? 14 : (big ? 8 : 4) + (mine ? 8 : 0))
      if (mine) this.game.effects.mote(n.at, _v3.set(0, 0, 0), _flare, 0.9, 0.12)
      if (contest)
        this.arena(
          n.who === me ? 'hurt' : n.amount >= 28 || n.how === 'critical' ? 'finish' : 'hit',
          n.at,
          mine || n.who === me,
        )
      else if (this.may(mine ? 'hit' : 'other', mine ? 0.03 : 0.09)) {
        const near = v * (mine || n.who === me ? 1 : 0.4),
          cue = n.who.thing
            ? n.who.thing === 'gate'
              ? 'gateHit'
              : 'beaconHit'
            : n.who === me
              ? 'hurt'
              : n.how === 'critical'
                ? 'critical'
                : n.amount > 45
                  ? 'heavy'
                  : 'hit'
        if (!sound.own(cue, near))
          sound.thud(Math.min(1, Math.max(mine ? 0.45 : 0, n.amount / 60)), v * (mine ? 1 : 0.4))
      }
    } else {
      this.game.effects.sparks(n.at, 5)
      if (contest)
        this.arena(n.how === 'parried' ? 'parry' : n.how === 'broke' ? 'break' : 'block', n.at, mine || n.who === me)
      else if (this.may('clang', 0.07)) {
        const near = v * (mine || n.who === me ? 1 : 0.35),
          cue = { broke: 'guardBreak', parried: 'parry', stone: 'stone', warded: 'warded', blocked: 'block' } as const
        if (!sound.own(cue[n.how], near)) sound.clang(near)
      }
    }
    if (n.who === me && n.amount > 0.5) fray!.sting(n.amount / 60)
    if (n.who === me && n.how === 'broke') ui.toast('Your guard is broken')
    if (n.who === me && n.how === 'parried') {
      this.game.effects.sparks(n.at, 20)
      if (!contest && !sound.own('parry', 0)) sound.bell(4)
    }
    if (mine && (n.how === 'warded' || n.how === 'stone') && this.game.clock - this.told > 14) {
      this.told = this.game.clock
      ui.toast(
        n.how === 'warded'
          ? 'A shaman is warding them. The rogue can cut through'
          : me.hero!.id === 'berserker'
            ? 'Stone skin. Your third swing or leap will crack it'
            : 'Stone skin. Wait for the berserker to crack it, or use magic',
      )
    }
  }
  /** Somebody is down. */
  private onFall(n: { who: Fighter }) {
    const b = this.game.sim.battle!,
      me = this.game.fighting.me!
    if (n.who.foe) {
      this.game.war!.foes.burst(n.who)
      const v = this.near(n.who.pos)
      if (this.may('scatter', 0.07) && !sound.own('scatter', v)) sound.scatter(v)
      if (n.who.foe.big) {
        if (!sound.own('collapse', v)) sound.boom(1, v)
        this.game.effects.puff(n.who.pos, 40, 4, this.game.dust, 1.4, 2.5)
      }
    } else if (b.contest) {
      this.arena('down', n.who.pos, n.who === me)
      this.game.effects.puff(n.who.pos, 18, 2, this.game.dust, 0.7, 1.4)
    } else {
      if (!sound.own('down', n.who === me ? 1 : 0.7)) sound.chord(false)
      if (n.who !== me) ui.toast(fallen(b.names[b.heroes.indexOf(n.who)]))
    }
  }
  /** A hero used a skill. */
  private onSkill(n: Extract<BattleNews, { type: 'skill' }>) {
    const me = this.game.fighting.me!
    if (n.who === me) learn(`skill-${n.skill}`)
    const v = n.who === me ? 1 : this.near(n.at) * 0.6
    if (this.game.sim.battle!.contest) {
      const skill = n.skill
      if (skill === 'grapple' || skill === 'shield' || skill === 'snare' || skill === 'wave')
        this.arena(skill, skill === 'snare' ? n.at : n.who.pos, n.who === me)
      return
    }
    if (['vanish', 'smoke'].includes(n.skill)) this.game.effects.puff(n.at, 26, 2.2, _puffDark, 0.9, 1.8)
    if (sound.own(n.skill as ArenaCue, v)) return
    if (['vanish', 'smoke'].includes(n.skill)) sound.flap()
    else if (n.skill === 'taunt' || n.skill === 'rage') sound.roar(v)
    else if (n.skill === 'grapple') sound.harpoons()
    else if (n.skill === 'wave') sound.boom(0.6, v)
    else if (n.skill === 'volley') sound.twang(v)
    else sound.bell(n.skill === 'dome' || n.skill === 'shield' ? 0 : 3)
  }
  /** Something went off. */
  private onBoom(n: Extract<BattleNews, { type: 'boom' }>) {
    const v = this.near(n.at),
      b = this.game.sim.battle!,
      poured = b.sites.some(s => s.kind === 'cauldron' && Math.hypot(s.pos.x - n.at.x, s.pos.z - n.at.z) < 0.5)
    if (n.r > 2 && v && !b.contest && !sound.own(poured ? 'pour' : n.r > 5 ? 'bomb' : 'slam', v))
      sound.boom(Math.min(1, n.r / 7), v)
    if (n.r > 2) {
      this.game.effects.puff(n.at, Math.round(n.r * 7), n.r * 1.5, this.game.dust, 0.9, 2.4)
      this.game.effects.sparks(n.at, Math.round(n.r * 5))
      if (n.r > 5)
        for (let i = 0; i < 50; i++)
          this.game.effects.mote(
            n.at,
            _v3.set((Math.random() - 0.5) * 18, Math.random() * 14, (Math.random() - 0.5) * 18),
            _flare,
            1.6,
            0.7,
          )
    } else this.game.effects.sparks(n.at, 5)
  }
}
