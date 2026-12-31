import { blockedKick } from '../core/football/blocked.ts'
import { caughtKick, grazes } from '../core/football/kicking.ts'
import { atPosts, type Kick } from '../core/football/match.ts'
import { control, distance, snapLimit, touchdown, type Field, type Moment } from '../core/football/field.ts'
import { recording } from './recordings.ts'
import { ambience, CROWD, duration, reaction, stakes, type Cue } from './stands.ts'

export interface ReviewSound {
  field: Field
  moment: Moment
  start: boolean
  opening?: boolean
  result?: Field['result']
  offset: number
}
/** Good, but off a post or the bar on the way. */
const doinked = (s: Field) => !!s.kick && (s.result === 'Field goal' || s.result === 'Extra point') && grazes(s.kick)
/** React to transitions in the authoritative scoreboard, including guest reports. */
export class StadiumAudio {
  private readonly ctx: AudioContext
  private readonly noise: AudioBuffer
  private readonly mix: GainNode
  private readonly stands: GainNode
  private packed?: AudioBuffer
  private last = ''
  private active?: { cue: Cue; source: AudioBufferSourceNode; gain: GainNode }
  private readonly lastPick = new Map<string, Cue>()
  private readonly live = new Set<AudioBufferSourceNode>()
  private lastCheer = -10
  private score = -10
  private foot = 0
  private action = ''
  private pass = false
  private turnover = false
  private pads = false
  private low = false
  private exchange = false
  private breakaway = false
  private level = -1
  private down = -1
  private boot?: Kick['stage']
  private tipped = false
  private wrapped = 0
  private spill = false
  private gathered = false
  private flattened = 0
  private deflection = false
  private notice = ''
  private film: number | undefined
  private paused = false
  /** `file` is the recording of the crowd, where this copy of the game has it. */
  constructor(ctx: AudioContext, out: GainNode, noise: AudioBuffer, file?: string) {
    this.ctx = ctx
    this.noise = noise
    this.mix = ctx.createGain()
    this.mix.gain.value = 0
    this.mix.connect(out)
    this.stands = ctx.createGain()
    this.stands.gain.value = 0
    this.stands.connect(this.mix)
    if (file)
      void recording(ctx, file)
        .then(b => this.loop(Math.abs(b.duration - duration) < 0.18 ? b : undefined))
        .catch(() => this.loop())
    else this.loop()
  }
  private loop(buffer?: AudioBuffer) {
    this.packed = buffer
    if (buffer) return
    // Source-only builds keep a quiet wash when the optional recordings are absent.
    const c = this.ctx
    for (const [pitch, rate] of [
      [467, 0.81],
      [940, 1.04],
      [1670, 0.79],
    ]) {
      const b = c.createBufferSource(),
        f = c.createBiquadFilter()
      b.buffer = this.noise
      b.loop = true
      b.playbackRate.value = rate
      f.type = 'bandpass'
      f.frequency.value = pitch
      f.Q.value = 3.2
      b.connect(f).connect(this.stands)
      b.start(c.currentTime, Math.random())
    }
  }
  private bed(cue: Cue) {
    if (this.active?.cue === cue || !this.packed) return
    const c = this.ctx,
      now = c.currentTime
    if (this.active) {
      this.active.gain.gain.setTargetAtTime(0, now, 0.42)
      this.active.source.stop(now + 2.3)
    }
    const source = c.createBufferSource(),
      gain = c.createGain(),
      cut = CROWD[cue]
    source.buffer = this.packed
    source.loop = true
    source.loopStart = cut.start
    source.loopEnd = cut.start + cut.length
    source.playbackRate.value = 0.967 + Math.random() * 0.066
    gain.gain.value = 0
    gain.gain.setTargetAtTime(1, now, 0.29)
    source.connect(gain).connect(this.stands)
    source.start(now, cut.start + Math.random() * cut.length * 0.72)
    this.active = { cue, source, gain }
  }
  private choose(pool: Cue[]) {
    const last = this.lastPick.get(pool[0])
    const fresh = pool.length < 2 ? pool : pool.filter(cue => cue !== last)
    const cue = fresh[Math.floor(Math.random() * fresh.length)]
    this.lastPick.set(pool[0], cue)
    return cue
  }
  /** Use the short attack of the recorded center snap for playbook buttons. */
  select() {
    if (!this.packed || this.paused) return false
    this.play('snap', 0.105, 0, 1.56, 0.106)
    return true
  }
  private play(cue: Cue, volume: number, delay = 0, rate = 1, length = CROWD[cue].length) {
    const c = this.ctx,
      now = c.currentTime + delay,
      source = c.createBufferSource(),
      g = c.createGain()
    const cut = CROWD[cue]
    if (this.packed) {
      source.buffer = this.packed
      source.playbackRate.value = ((cue === 'whistle' ? 0.81 : 0.967) + Math.random() * 0.063) * rate
      source.connect(g)
      g.gain.value = volume
      if (length < cut.length) g.gain.setTargetAtTime(0, now + 0.032, 0.006)
    } else {
      const f = c.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = cut.length > 1.5 ? 650 : cue === 'release' ? 1370 : 170
      f.Q.value = 0.79
      source.buffer = this.noise
      source.connect(f).connect(g)
      g.gain.setValueAtTime(volume * 0.48, now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(1, cut.length * 0.64))
    }
    g.connect(this.mix)
    this.live.add(source)
    source.onended = () => this.live.delete(source)
    if (this.packed) source.start(now, cut.start, length)
    else source.start(now, 0, Math.min(1, cut.length))
  }
  private cheer(pool: Cue[], strength: number, wait = 0) {
    const now = this.ctx.currentTime
    if (now - this.lastCheer < wait) return
    this.lastCheer = now
    this.play(this.choose(pool), strength)
  }
  private impact(s: Field, din: number) {
    const k = s.kick
    if (k && k.stage !== this.boot) {
      if (k.stage === 'air') {
        this.play(s.unit === 'punt' ? 'punt' : 'placekick', s.unit === 'onside' ? 0.44 : 0.71)
        if (atPosts(s.unit)) this.cheer(['flight', 'pulse'], 0.122 + din * 0.09, 1.9)
      } else if (k.stage === 'return') {
        if (!blockedKick(s)) this.play('catch', 0.52)
        if (!k.fair && !blockedKick(s)) this.cheer(['claps', 'rising'], 0.132, 1.81)
      }
      this.boot = k.stage
    }
    if (s.flight?.tip && !this.tipped) {
      this.tipped = true
      this.play('swat', 0.56)
      this.cheer(['flight', 'miss'], 0.18, 1.29)
    }
    if (s.fumble && !this.spill) {
      this.spill = true
      this.flattened |= 1 << s.fumble.by
      this.play(blockedKick(s) ? 'swat' : 'drive', 0.64)
      this.cheer(['hit', 'pulse'], 0.38)
    }
    if (s.fumble && s.fumble.won >= 0 && !this.gathered) {
      this.gathered = true
      this.play('catch', 0.59)
      this.cheer(['pick', 'rising'], 0.43)
    }
    for (let n = 0; n < s.players.length; n++) {
      if (s.players[n].move !== 'pancake' || this.flattened & (1 << n)) continue
      this.flattened |= 1 << n
      this.play('pancake', 0.48)
    }
    // Pads on the turf: a runner slides, or a diver lands with the ball.
    const low = !s.flight && ['slide', 'grounded', 'rise'].includes(s.players[s.carrier].move)
    if (low && !this.low) this.play(s.players[s.carrier].move === 'slide' ? 'cut' : 'drive', 0.42)
    this.low = low
    const h = s.hold
    const contact = h ? (h.third >= 0 ? 3 : h.second >= 0 ? 2 : 1) : 0
    if (contact > this.wrapped) {
      if (!this.wrapped) this.play(h?.kind === 'hit' ? 'drive' : 'pads', 0.49)
      else this.play('scrum', 0.25, 0.027, 0.91)
    }
    this.wrapped = contact
  }
  private steps(s: Field, i: number, din: number) {
    this.impact(s, din)
    const now = this.ctx.currentTime,
      p = s.players[control(s, i)]
    if (!this.pads && s.players.some(q => q.move === 'engaged')) {
      this.pads = true
      this.play(this.choose(['pads', 'scrum']), 0.34)
    }
    if (s.flight && !this.pass) {
      this.play('release', 0.46)
      if (distance(s.flight.from, s.flight.to) > 23) this.cheer(['flight', 'pulse'], 0.125 + 0.045 * din, 2.5)
    }
    if (!s.flight && this.pass && !s.fumble) {
      this.play('catch', 0.61)
      if (s.picked) this.cheer(['pick', 'hit'], 0.39, 0)
      else this.cheer(['gain', 'claps', 'break'], 0.16 + 0.07 * din, 2.4)
    }
    if (this.exchange && !s.exchange) this.play('catch', 0.26)
    this.exchange = s.exchange
    this.pass = !!s.flight
    this.turnover = s.picked
    const y = s.players[s.carrier].y
    const gain = s.kick
      ? s.kick.stage === 'return'
        ? s.kick.caught - y
        : 0
      : s.picked
        ? (s.catch?.yard ?? y) - y
        : y - s.spot
    if (!s.flight && gain > 19 && !this.breakaway) {
      this.breakaway = true
      this.cheer(['pulse', 'chains', 'rising'], 0.32, 1.7)
    }
    if (p.move !== this.action) {
      if (p.move === 'juke' || p.move === 'shed' || p.move === 'jump') this.play('cut', 0.29)
      if (p.move === 'engaged' || p.move === 'block') this.play('pads', 0.23)
      this.action = p.move
    }
    if (now >= this.foot && p.move === 'idle' && Math.hypot(p.vx, p.vy) > 4) {
      this.foot = now + 0.38 + Math.random() * 0.06
      this.play('cut', 0.042)
    }
  }
  private whistle(s: Field, drives: number) {
    const now = this.ctx.currentTime
    const td = touchdown(s)
    if (s.result === 'Blocked kick') this.play('pads', 0.52, 0, 0.91)
    if (caughtKick(s)) this.play('catch', 0.47)
    if (s.result === 'Off the post' || doinked(s)) this.play('upright', 0.72)
    if (s.players[s.carrier].move === 'down') this.play('drive', 0.55)
    if (this.pass && !s.flight && !this.turnover && !s.kick) this.play('catch', 0.49)
    if (!td && (s.ended || s.down >= 3 || s.result === 'Sack' || s.result === 'Intentional grounding'))
      this.play('whistle', 0.085, 0.24)
    if (td) this.score = now
    const { pool, volume } = reaction(s, drives)
    this.cheer(pool, volume, td || s.ended || s.result === 'First down' ? 0 : 0.91)
  }
  private replay(shot: ReviewSound) {
    const { field: s, moment, offset } = shot
    const kind = moment.kind,
      result = shot.result ?? s.result
    if (shot.start) {
      this.deflection = false
      this.play('release', 0.15, 0, 0.72)
    }
    if (!this.deflection && s.flight?.tip) {
      this.deflection = true
      this.play('swat', 0.43, 0, 0.72)
    }
    if (this.film === undefined || this.film >= 0 || offset < 0) return
    const kick = kind === 'Long field goal' || kind === 'Field goal' || kind === 'Extra point'
    if (kick && shot.opening) {
      this.play('placekick', 0.6, 0, 0.78)
      return
    }
    if (kick) {
      if (result === 'Off the post' || doinked(s)) this.play('upright', 0.55, 0, 0.79)
      if (result !== 'Field goal' && result !== 'Extra point') {
        this.cheer(['miss', 'denied'], 0.22, 1.4)
        return
      }
    } else if (kind === 'Kickoff' || kind === 'Punt') this.play(kind === 'Punt' ? 'punt' : 'placekick', 0.44, 0, 0.78)
    else if (kind === 'Fumble') this.play('drive', 0.68, 0, 0.76)
    else if (kind === 'Pancake') this.play('pancake', 0.55, 0, 0.89)
    else if (kind === 'Pass breakup' || kind === 'Blocked kick') this.play('swat', 0.51, 0, 0.83)
    else if (
      [
        'Interception',
        'High point',
        'Diving catch',
        'One-handed catch',
        'Toe tap',
        'Tipped catch',
        'Contested catch',
        'Completion',
        'Kick return',
      ].includes(kind)
    )
      this.play('catch', 0.43, 0, 0.74)
    else if (['Breakaway', 'Touchdown', 'Pick six', 'Return TD', 'First down', 'Big gain', 'Run'].includes(kind))
      this.play('cut', 0.23, 0, 0.8)
    else if (kind !== 'Pass attempt') this.play('drive', 0.42, 0, 0.71)
    const score = kick || kind === 'Touchdown' || kind === 'Pick six' || kind === 'Return TD'
    this.cheer(
      score
        ? ['score', 'convert', 'rising']
        : kind === 'Interception'
          ? ['pick', 'hit']
          : s.flight
            ? ['flight', 'denied']
            : ['hit', 'gain', 'claps'],
      score ? 0.37 : 0.22,
      1.8,
    )
  }
  frame(s: Field | null, i: number, tour = false, drives = 2, shot?: ReviewSound) {
    const now = this.ctx.currentTime
    if (!s) {
      if (!this.paused) {
        this.mix.gain.setTargetAtTime(0, now, 0.015)
        for (const source of this.live) source.stop(now + 0.085)
        this.paused = true
      }
      return
    }
    if (!this.last || this.paused) this.mix.gain.setTargetAtTime(1, now, 0.052)
    this.paused = false
    const { din } = stakes(s, drives)
    const phase = s.phase
    if (this.down !== s.snap) {
      this.down = s.snap
      this.boot = undefined
      this.tipped = false
      this.spill = this.gathered = this.low = false
      this.wrapped = 0
      this.flattened = 0
      this.pads = this.breakaway = this.turnover = this.pass = false
      this.exchange = s.exchange
    }
    if (this.notice !== s.clock.notice) {
      this.notice = s.clock.notice
      if (this.last && phase === 'huddle' && ['Timeout', 'Two-minute warning', 'Delay of game'].includes(this.notice)) {
        this.play('whistle', 0.12, 0, 1.04)
        this.play('whistle', 0.075, 0.31, 0.91)
      }
      if (this.last && this.notice === 'Overtime') this.cheer(['overtime', 'rising'], 0.4, 1.16)
    }
    if (this.last && this.last !== phase) {
      if (phase === 'live' && s.left > snapLimit(s) - 1 && s.unit !== 'kickoff' && s.unit !== 'onside') {
        this.play('snap', 0.59)
        this.exchange = s.exchange
      }
      if (phase === 'dead') this.whistle(s, drives)
      if (phase === 'over' && now - this.score > 4.4) this.cheer(['winner', 'overtime', 'paydirt'], 0.64)
    }
    if (phase === 'live') this.steps(s, i, din)
    if (shot) this.replay(shot)
    this.film = shot?.offset
    this.last = phase
    this.bed(ambience(s, drives))
    const level = tour
      ? 0.064
      : phase === 'lobby'
        ? 0.137
        : phase === 'huddle'
          ? 0.094 + din * 0.045
          : phase === 'set'
            ? 0.139 + din * 0.19
            : phase === 'live'
              ? 0.119 + din * 0.092 + (s.flight ? 0.033 : 0)
              : 0.081
    if (level !== this.level) {
      this.level = level
      this.stands.gain.setTargetAtTime(level * (this.packed ? 1 : 0.38), now, 0.27)
    }
  }
}
