// Every source runs through the same master as the Heart. The clips are
// optional, project-owned recordings already used around Snapyard.
import { clips } from './sound-cuts.mjs'
import { library } from './recordings.mjs'
import { clamp, ease } from '../sim/parts.mjs'

import { asset } from '../../src/asset.ts'
export const sourcePath = name => (__RECORDED__.includes(library[name]) ? asset('sounds/' + library[name]) : null)
export function strike(
  ctx,
  bus,
  buffer,
  [, start, length],
  { time, gain, rate = 1, pan = 0, from = 0, duration = length - from, loop = false },
) {
  const source = ctx.createBufferSource(),
    amp = ctx.createGain()
  source.buffer = buffer
  source.playbackRate.value = rate
  const stereo = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : null
  if (stereo) {
    stereo.pan.value = pan
    amp.connect(stereo)
    stereo.connect(bus)
  } else amp.connect(bus)
  source.connect(amp)
  source.onended = () => {
    source.disconnect()
    amp.disconnect()
    stereo?.disconnect()
  }
  const offset = start + from
  const end = Math.min(start + length, offset + duration, buffer.duration - 0.003)
  const n = (end - offset) / rate
  if (n <= 0.021) return null
  if (loop) {
    source.loop = true
    source.loopStart = offset
    source.loopEnd = end
    amp.gain.value = 0
    amp.gain.setTargetAtTime(gain, time, 0.28)
    source.start(time, offset)
  } else {
    const t = Math.min(0.018, n * 0.16)
    amp.gain.setValueAtTime(0, time)
    amp.gain.linearRampToValueAtTime(gain, time + t)
    amp.gain.setValueAtTime(gain, time + n - Math.min(0.17, n * 0.29))
    amp.gain.linearRampToValueAtTime(0, time + n)
    source.start(time, offset, end - offset)
  }
  return { source, amp }
}

const near = (d, min, max) => 1 - ease(min, max, d)
const r = (a, b, x) => a + (b - a) * x
const light = ['first-light', 'still-water', 'morning-mist', 'sea-glass']
const ends = {
  forest: [0.43, 27.99],
  wind: [0.1, 27.99],
  fire: [0.1, 27.99],
  stone: [0.003, 28],
  breeze: [0.4, 26.99],
  sea: [0.4, 27.98],
  gears: [0.003, 9.773],
  waterfall: [0.002, 7.774],
}
const zero = { x: 0, z: 20 }
export class Soundscape {
  cache = new Map()
  tracks = new Map()
  loading = new Map()
  missing = new Set()
  heard = new Map()
  next = 0
  song = 0
  events = 0
  constructor(calls) {
    this.calls = calls
    this.reset = () => this.hide(document.hidden)
    document.addEventListener('visibilitychange', this.reset)
  }
  get live() {
    return !!(this.calls.on && !document.hidden && this.calls.ctx && this.calls.bus)
  }
  hide(hidden) {
    const { bus, ctx, on } = this.calls
    if (ctx && bus) bus.gain.setTargetAtTime(hidden || !on ? 0 : 0.6, ctx.currentTime, 0.042)
  }
  load(file) {
    if (this.cache.has(file)) return this.cache.get(file)
    if (!this.live || this.loading.has(file) || this.missing.has(file) || !sourcePath(file)) return
    const read = fetch(sourcePath(file))
      .then(response => {
        if (!response.ok) throw new Error('No local recording')
        return response.arrayBuffer()
      })
      .then(bytes => this.calls.ctx.decodeAudioData(bytes))
      .then(buffer => {
        this.cache.set(file, buffer)
      })
      .catch(() => this.missing.add(file))
      .finally(() => this.loading.delete(file))
    this.loading.set(file, read)
  }
  play(name, gain = 0.4, rate = 1, pan = 0, wait = 0, limit = 0) {
    if (!this.live || !clips[name]) return
    const clip = clips[name],
      buffer = this.load(clip[0])
    const { ctx, bus } = this.calls
    const time = ctx.currentTime + wait
    if (!buffer || time - (this.heard.get(name) ?? -10) < (limit || 0.092)) return
    this.heard.set(name, time)
    const event = { time, gain, rate, pan }
    this.capture?.(name, event)
    this.events++
    return strike(ctx, bus, buffer, clip, event)
  }
  event(e, own) {
    const k = own ? 1 : 0.35
    // Avoid masking the little chirp with a heavy door at exactly the same instant.
    switch (e.type) {
      case 'sleep':
        this.play('hinge', 0.26 * k, 0.76)
        break
      case 'woke':
        this.play('seat', 0.39 * k, 1.04)
        break
      case 'grab':
        this.play('click', 0.53 * k, 1.08)
        break
      case 'gate':
        this.play('latch', 0.52 * k, 0.88)
        break
      case 'unlock':
        this.play('release', 0.52, 0.85, 0, 0.36)
        this.play('gate', 0.35, 1.35, 0, 0.6)
        break
      case 'bolt':
        this.play('latch', 0.52, 1.08, 0.19)
        break
      case 'keeper':
        this.play('hinge', 0.28, 1.02, 0.38, 0.36)
        break
      case 'winch':
        this.play('hoist', 0.36, 1.27)
        break
      case 'crumble': {
        const n = Number(e.detail) || 0
        if (!n) this.play('break', 0.52, 1.01)
        else if (n % 3 === 1) this.play('crack', 0.28, 0.89 + 0.021 * n, n % 2 ? 0.36 : -0.36, 0, 0.48)
        if (n % 4 === 2) this.play('debris', 0.24, 0.97, -0.28, 0.6, 0.67)
        break
      }
      case 'slip':
        this.play('fall', 0.35, 1.05)
        break
      case 'splash':
        this.play('splash', 0.62, 1.05)
        this.play('scoop', 0.37, 1.28, 0.21, 0.53)
        break
      case 'spark':
        this.play('jewel', 0.28, 1.12)
        break
      case 'lock': {
        const cue = e.detail
        if (cue === 'coil') this.play('socket', 0.45, 1.05)
        if (cue === 'open') this.play('gate', 0.48, 1.5, 0, 0.08)
        if (cue === 'miss') this.play('latch', 0.36, 0.69)
        if (cue === 'half') this.play('click', 0.42, 0.78)
        break
      }
      case 'rise':
        this.stopMusic()
        this.play('under', 0.68, 0.74, 0, 2.38)
        break
    }
  }
  bed(name, value, wanted) {
    const existing = this.tracks.get(name)
    if (value < 0.001 && !existing) return
    const { ctx, bus } = this.calls,
      time = ctx.currentTime
    if (existing) {
      if (Math.abs(value - existing.level) > 0.003) {
        existing.amp.gain.setTargetAtTime(value, time, 0.19)
        existing.level = value
      }
      if (value > 0.001) existing.used = time
      if (time - existing.used > 0.98) {
        existing.source.stop(time + 0.05)
        this.tracks.delete(name)
      } else wanted.add(existing.group)
      return
    }
    const clip = clips[name]
    if (!clip) return
    const group = clip[0]
    wanted.add(group)
    const buffer = this.load(group)
    if (!buffer) return
    const [from, duration] = ends[name]
    const event = { time, gain: value, loop: true, from, duration }
    const got = strike(ctx, bus, buffer, clip, event)
    if (got) {
      this.capture?.(name, event)
      this.tracks.set(name, { ...got, level: value, used: time, group })
    }
  }
  stopMusic() {
    const t = this.calls.ctx?.currentTime || 0
    if (!this.piece) return
    const { amp, source } = this.piece
    amp.gain.cancelScheduledValues(t)
    amp.gain.setTargetAtTime(0, t, 0.31)
    source.stop(t + 1.35)
    this.piece = null
    this.after = t + 25
  }
  music(song, level, wanted) {
    const { ctx, bus } = this.calls
    const time = ctx.currentTime
    if (time < (this.after ?? 0)) return
    if (this.piece) {
      this.piece.amp.gain.setTargetAtTime(level, time, 0.29)
      return
    }
    wanted.add(song)
    const buf = this.load(song)
    if (!buf) return
    const source = ctx.createBufferSource(),
      amp = ctx.createGain()
    source.buffer = buf
    source.connect(amp)
    amp.connect(bus)
    amp.gain.value = 0
    amp.gain.setTargetAtTime(level, time, 0.67)
    source.start(time)
    this.piece = { source, amp }
    this.capture?.(song, { time, gain: level })
    this.song++
    source.onended = () => {
      amp.disconnect()
      source.disconnect()
      if (this.piece?.source !== source) return
      this.after = ctx.currentTime + 29 + 7 * (this.song % 3)
      this.piece = null
    }
  }

  update(app, s) {
    if (!this.live) return
    const t = this.calls.ctx.currentTime
    if (t < this.next) return
    this.next = t + 0.084
    const info = app.link.info,
      stage = info.stage
    const inCab = s.passage,
      waking = s.waking || info.waking
    const avatar = s.players?.[0]?.pet?.p || zero
    const editor = app.preview
    const visible = editor ? 0.46 : 1
    const count = editor?.model?.info?.design?.cells?.length
    if (count && this.lastCount && Math.abs(count - this.lastCount) === 1)
      this.play(count > this.lastCount ? 'place' : 'hinge', 0.39, 0.93 + (count % 4) * 0.042)
    this.lastCount = count
    const wanted = new Set(['companions'])
    this.load('companions')
    if (inCab && inCab !== this.cab) {
      this.play('hoist', 0.64, inCab === 2 ? 1.13 : 0.882)
      this.play('latch', 0.56, 0.92, 0.09, inCab === 2 ? 3.2 : 4.39)
    }
    this.cab = inCab
    const deck = info.room === 'titan'
    const outside = info.garden || info.echoWalk || stage === 0 || stage === 1
    const canyon = !deck && !outside && (stage === 2 || stage === 3)
    const deep = !outside && !deck && stage === 4
    const sounds = {}
    if (inCab) {
      sounds.gears = 0.174
      sounds.stone = 0.09
      sounds.wind = 0.048
    } else if (deck) {
      const reveal = info.arrival
      const emergence = reveal ? ease(1.63, 4.26, s.t) : 1
      const sea = app.view?.world?.sea
      for (const [id, hit] of (sea?.splashes || []).entries()) {
        if (!hit || hit.heard || s.age - hit.time > 0.28) continue
        hit.heard = true
        // The listener follows the camera around the deck. Keep distant
        // splashes quiet enough to hear the island's answer.
        const camera = app.view.camera,
          p = camera.position,
          u = camera.matrixWorld.elements
        const dx = hit.x - p.x,
          dz = hit.z - p.z,
          d = Math.hypot(dx, p.y, dz) || 1
        const pan = clamp((u[0] * dx + u[2] * dz) / d, -0.61, 0.61)
        const gain = (app.cam.bySea ? 0.26 : app.cam.wide ? 0.174 : 0.101) * visible
        const seed = (hit.cycle * 3 + id) % 5
        this.play(['tide', 'splash', 'scoop', 'deluge', 'splash'][seed], gain, 0.579 + seed * 0.057, pan)
        if ((hit.cycle + id) % 3 === 0) this.play('under', gain * 0.42, 0.667 + 0.047 * seed, pan * 0.62, 0.158)
      }
      sounds.sea = 0.19 * emergence
      sounds.breeze = 0.14 * emergence
      sounds.waterfall = 0.22 * emergence
      if (reveal && this.rise !== s.epoch && s.t < 1.22) {
        this.rise = s.epoch
        this.play('lift', 0.65, 1.17)
        this.play('rock', 0.34, 1.02, 0, 3.56)
        this.play('tide', 0.56, 0.62, 0.31, 2.61)
        this.play('deluge', 0.63, 0.72, -0.37, 3.81)
        this.play('gull', 0.136, 1.09, 0.39, 9.14)
      }
      if (!reveal || s.t > 5.97) {
        if (this.songOnDeck !== s.epoch) {
          this.songOnDeck = s.epoch
          this.song = 0
          if (reveal) this.after = 0
        }
        this.music(light[this.song % 4], 0.238 * visible, wanted)
      }
    } else if (outside) {
      const drain = stage === 0 && !info.echoWalk && !info.garden
      const close = drain ? near(Math.abs(avatar.z - 1.4), 2.5, 8.7) : 0
      sounds.forest = r(0.21, 0.055, close)
      sounds.gears = drain && s.brake == null ? r(0.021, 0.21, close) : 0
      if (info.echoWalk) sounds.sea = 0.13
      if (this.after == null) this.after = t + 2.5
      this.music(light[(this.song + 2) % 4], visible * r(0.206, 0.097, close), wanted)
    } else if (canyon) {
      sounds.wind = 0.147
      sounds.waterfall = 0.128 + 0.083 * near(Math.abs(avatar.z + 96), 6, 24)
      if (this.after == null) this.after = t + 2.8
      this.music(light[(this.song + 1) % 4], visible * 0.187, wanted)
    } else if (deep) {
      this.stopMusic()
      sounds.stone = waking ? 0.017 : 0.177
      sounds.fire = waking ? 0.002 : s.locks ? 0.064 : 0.138
    }
    if (inCab || waking) this.stopMusic()
    for (const key of Object.keys(ends)) this.bed(key, (sounds[key] || 0) * visible, wanted)
    // Keep the active scene plus the effects. AudioBuffers for earlier
    // chambers can be collected immediately after the fade.
    for (const file of this.cache.keys()) if (!wanted.has(file)) this.cache.delete(file)
  }
}
