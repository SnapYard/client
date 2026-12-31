import { asset } from '../asset.ts'
import { EVERY_SONG } from '../songs.ts'
import { soundPath } from './open.ts'

/** Those of an island's songs that can be played. */
export const songsOf = (ids: string[] = []) =>
  EVERY_SONG.filter(s => ids.includes(s.id) && __RECORDED__.includes(s.file))

/** How loud a song is, of what its recording has. */
const LEVEL = 0.5
// Keep the original listening masters and play them at the island's background level.
const VIGNETTE_GAIN = 10 ** (-13 / 20)

/** Plays one song after another, picking up at the one last heard. */
export class Music {
  private readonly songs: typeof EVERY_SONG
  private readonly player = new Audio()
  private begun = false
  private bed?: GainNode
  private trim?: GainNode
  private rest?: { left: number; since: number; timer?: number; advance: () => void }
  private ducked = false
  private talking = false
  private indoors = 1
  private wanted: boolean
  /** At the main menu no island is heard. That is where every page begins. */
  private gone = true
  private leaving = 0
  song: string
  /** `heard` is told each time another song starts. */
  constructor(ids: string[], song: string | undefined, wanted: boolean, heard: (id: string) => void) {
    this.songs = songsOf(ids)
    this.song = this.songs.find(s => s.id === song)?.id ?? this.songs[0].id
    this.wanted = wanted
    this.player.preload = 'none'
    this.player.volume = LEVEL
    const advance = () => {
      this.next()
      heard(this.song)
    }
    this.player.onended = () => {
      if (!this.player.ended || this.rest) return
      if (!this.playingNow.vignette) return advance()
      this.rest = { left: 20000 + Math.random() * 20000, since: 0, advance }
      this.settle()
    }
    document.addEventListener('visibilitychange', () => this.settle())
  }
  get playing() {
    return !this.player.paused
  }
  /** Browsers only allow sound after a click or a key. */
  start(ctx: AudioContext | null) {
    if (!ctx) return
    if (this.begun) {
      // A finger that touches is not yet leave to play, and a phone says no to it. The finger that lifts is, so that one asks again.
      if (this.player.paused && !this.player.ended) this.settle()
      return
    }
    this.begun = true
    // Keep the island song running underneath. Phones may ignore HTMLAudioElement.volume.
    this.bed = ctx.createGain()
    this.trim = ctx.createGain()
    ctx.createMediaElementSource(this.player).connect(this.trim).connect(this.bed).connect(ctx.destination)
    this.load()
    this.settle()
  }
  /** `room` is what is left of it indoors, 0 to 1. */
  dancing(on: boolean, talking = false, room = 1) {
    if (!this.bed || (on === this.ducked && talking === this.talking && room === this.indoors)) return
    const slow = room !== this.indoors && on === this.ducked && talking === this.talking
    this.ducked = on
    this.talking = talking
    this.indoors = room
    if (!this.gone)
      this.bed.gain.setTargetAtTime(this.heard, this.bed.context.currentTime, on ? 0.023 : slow ? 0.6 : 0.093)
  }
  /** How much of the song gets through: none while somebody dances to another, less under a voice and indoors. */
  private get heard() {
    return this.ducked ? 0 : (this.talking ? 0.24 : 1) * this.indoors
  }
  /** Leaving an island for the main menu, its song fades out. Back on the island it goes on from where it stopped. */
  away(on: boolean) {
    if (on === this.gone) return
    this.gone = on
    clearTimeout(this.leaving)
    const now = this.bed?.context.currentTime ?? 0
    if (!on) {
      this.bed?.gain.setTargetAtTime(this.heard, now, 0.15)
      return this.settle()
    }
    if (!this.bed || !this.playing) return this.settle()
    this.bed.gain.setTargetAtTime(0, now, 0.12)
    this.leaving = window.setTimeout(() => this.settle(), 600)
  }
  want(on: boolean) {
    this.wanted = on
    this.settle()
  }
  private cancelRest() {
    clearTimeout(this.rest?.timer)
    this.rest = undefined
  }
  next() {
    this.cancelRest()
    this.song = this.songs[(this.songs.findIndex(s => s.id === this.song) + 1) % this.songs.length].id
    this.load()
    this.settle()
    return this.playingNow.name
  }
  private fading = 0
  /** How loud the player was last asked to be. It is kept here: an iPhone lets no page set it, and says 1 whatever was asked. */
  private level = LEVEL
  /** Fades over to another of this island's songs, because something has changed. */
  turn(id: string) {
    if (this.song === id || !this.songs.some(s => s.id === id)) return
    this.cancelRest()
    this.song = id
    clearInterval(this.fading)
    this.fading = window.setInterval(() => {
      this.level -= 0.05
      if (this.level > 0 && this.playing) {
        this.player.volume = this.level
        return
      }
      clearInterval(this.fading)
      this.player.volume = this.level = LEVEL
      this.load()
      this.settle()
    }, 80)
  }
  private get playingNow() {
    return this.songs.find(s => s.id === this.song)!
  }
  private load() {
    const song = this.playingNow
    if (this.trim) {
      // Some phones leave media at full volume. Apply the missing attenuation to the cue in Web Audio.
      const correction = LEVEL / Math.max(LEVEL, this.player.volume)
      this.trim.gain.value = song.vignette ? VIGNETTE_GAIN * correction : 1
    }
    this.player.src = asset(soundPath(song.file))
  }
  private settle() {
    const listen = this.begun && this.wanted && !this.gone && !document.hidden
    // Only time spent listening on the island counts toward the rest.
    const rest = this.rest
    if (rest) {
      if (listen && rest.timer === undefined) {
        rest.since = performance.now()
        rest.timer = window.setTimeout(rest.advance, rest.left)
      } else if (!listen && rest.timer !== undefined) {
        clearTimeout(rest.timer)
        rest.timer = undefined
        rest.left = Math.max(0, rest.left - (performance.now() - rest.since))
      }
      return
    }
    if (listen)
      void this.player.play().catch(e => {
        if (e.name !== 'AbortError') console.warn('No music', e)
      })
    else this.player.pause()
  }
}
