import { ARENA_CUTS, type ArenaCut } from './arena-cuts.ts'
import { recording } from './recordings.ts'

/** What can be heard in Training Ground and at Beacon Keep: which recordings take turns, how loud, and how fast they play. */
const CUES = {
  step: [['step-1', 'step-2', 'step-3', 'step-4'], 0.1],
  land: [['land'], 0.3],
  tick: [['tick'], 0.2],
  deny: [['deny'], 0.3],
  cloth: [['cloth'], 0.35],
  dodge: [['dodge'], 0.4],
  dagger: [['dagger-1', 'dagger-2'], 0.3],
  axe: [['axe-1', 'axe-2'], 0.42],
  axeHeavy: [['axe-heavy'], 0.55],
  sword: [['sword'], 0.34],
  club: [['club'], 0.7],
  draw: [['draw'], 0.22],
  bow: [['bow-1', 'bow-2'], 0.42],
  dart: [['dart'], 0.45],
  bolt: [['bolt-1', 'bolt-2'], 0.34],
  hex: [['hex'], 0.45],
  hit: [['hit-1', 'hit-2', 'hit-3'], 0.55],
  heavy: [['heavy-1', 'heavy-2'], 0.72],
  critical: [['critical'], 0.55],
  hurt: [['hurt-1', 'hurt-2'], 0.6],
  block: [['block-1', 'block-2'], 0.45],
  stone: [['stone'], 0.4],
  warded: [['warded'], 0.4],
  parry: [['parry'], 0.5],
  guardBreak: [['guard-break'], 0.65],
  crack: [['crack'], 0.7],
  scatter: [['scatter-1', 'scatter-2', 'scatter-3'], 0.38],
  collapse: [['collapse'], 0.85],
  down: [['down'], 0.65],
  rise: [['rise'], 0.6],
  slam: [['slam-1', 'slam-2'], 0.85],
  bomb: [['bomb'], 0.9],
  vanish: [['vanish'], 0.5],
  grapple: [['grapple'], 0.5],
  smoke: [['smoke'], 0.55],
  taunt: [['taunt'], 0.7],
  leap: [['leap'], 0.5],
  rage: [['rage'], 0.7],
  volley: [['volley'], 0.55],
  snare: [['snare'], 0.45],
  hawkeye: [['hawkeye'], 0.45],
  wave: [['wave'], 0.65],
  dome: [['dome'], 0.45],
  shield: [['shield'], 0.42],
  meteor: [['meteor'], 0.55],
  horn: [['horn'], 0.6],
  gate: [['gate'], 0.6],
  beaten: [['beaten'], 0.55],
  won: [['won'], 0.95],
  built: [['built'], 0.5],
  ladder: [['ladder'], 0.65],
  ballista: [['ballista'], 0.5],
  pour: [['fire-pour'], 0.65],
  gateHit: [['gate-hit-1', 'gate-hit-2'], 0.5],
  gateDown: [['gate-down'], 0.95],
  beaconHit: [['beacon-hit'], 0.6],
  lost: [['lost'], 0.65],
} as const satisfies Record<string, readonly [readonly ArenaCut[], number]>
export type ArenaCue = keyof typeof CUES
export const ARENA_FILE = 'arena.mp3'
const LOOPS = ['wind', 'sea'] as const
/** Voices and signals: always at the same pitch, and never left out of a crowded fight. */
const SIGNALS: ReadonlySet<ArenaCue> = new Set([
  'taunt',
  'rage',
  'down',
  'rise',
  'beaten',
  'won',
  'lost',
  'horn',
  'gate',
  'gateDown',
])
/** How many may sound at once, before those further off are left out. */
const MOST = 22

/** The recorded sounds of a fight against the horde. Until they have come, or without them, the plain ones play instead. */
export class Arena {
  private sheet: AudioBuffer | null = null
  private ctx?: AudioContext
  private out?: AudioNode
  private readonly turns = new Map<ArenaCue, number>()
  private readonly air: Partial<Record<(typeof LOOPS)[number], GainNode>> = {}
  private busy = 0

  start(ctx: AudioContext, out: AudioNode, has: (file: string) => boolean) {
    this.ctx = ctx
    this.out = out
    const get = (file: string) => recording(ctx, file)
    // The file's published name says what is in it, so a new sheet of cuts never meets an old recording.
    get(ARENA_FILE)
      .then(b => {
        this.sheet = b
      })
      .catch(e => console.warn('No arena sounds', e))
    for (const name of LOOPS)
      if (has(`arena-${name}.mp3`))
        get(`arena-${name}.mp3`)
          .then(b => {
            // audio/arena.mjs makes 18 seconds that repeat, with a little more on the end.
            const s = ctx.createBufferSource(),
              g = ctx.createGain()
            s.buffer = b
            s.loop = true
            s.loopStart = 0.4
            s.loopEnd = 18.4
            g.gain.value = 0
            s.connect(g).connect(out)
            s.start(0, 0.4)
            this.air[name] = g
          })
          .catch(e => console.warn('No sound of the arena’s air', e))
  }
  /** Plays one of a cue's recordings, not the same one twice running. False if there is none to play. */
  play(cue: ArenaCue, gain = 1): boolean {
    const { ctx, out, sheet } = this
    if (!ctx || !out || !sheet || !Object.hasOwn(CUES, cue)) return false
    // Sounds of a hidden page, or of one that has not been touched yet, would wait and all play at once.
    if (document.hidden || ctx.state !== 'running' || gain < 0.02) return true
    if (this.busy >= MOST && gain < 0.9 && !SIGNALS.has(cue)) return true
    const [takes, level] = CUES[cue],
      turn = this.turns.get(cue) ?? 0,
      [from, length] = ARENA_CUTS[takes[turn % takes.length]],
      s = ctx.createBufferSource(),
      g = ctx.createGain()
    this.turns.set(cue, turn + 1)
    s.buffer = sheet
    s.playbackRate.value = SIGNALS.has(cue) ? 1 : 0.95 + Math.random() * 0.1
    g.gain.value = level * gain
    s.connect(g).connect(out)
    this.busy++
    s.onended = () => this.busy--
    // A little silence each side, because where an MP3 begins differs between browsers.
    s.start(0, from - 0.02, length + 0.06)
    return true
  }
  /** How loud the wind and the sea are. False while there is no recording of them. */
  breathe(wind: number, sea: number) {
    const { ctx, air } = this
    if (!ctx || !air.wind || !air.sea) return false
    air.wind.gain.setTargetAtTime(wind, ctx.currentTime, 0.4)
    air.sea.gain.setTargetAtTime(sea, ctx.currentTime, 0.4)
    return true
  }
}
